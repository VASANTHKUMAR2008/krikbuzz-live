import { generateAICommentary, generateDeterministicCommentary } from '../ai/commentary';
import { isGeminiConfigured } from '../ai/geminiClient';
import { env } from '../config/env';
import { DatabaseRepository } from '../database/repository';
import { BallRecord, ExtraType, MatchRecord, MatchSnapshot } from '../types/domain';
import {
  bucketForRuns,
  calculatePredictionPoints,
  computeMatchSnapshot,
  getInningsTeams,
} from '../utils/cricket';
import { RealtimeGateway, ballToWsEvent } from '../websocket/gateway';

interface GeneratedOutcome {
  runs: number;
  extras: number;
  extraType: ExtraType;
  isLegal: boolean;
  totalRuns: number;
  wicket: boolean;
  wicketType: string | null;
  dismissed: string | null;
}

const WICKET_TYPES = ['Caught', 'Bowled', 'LBW', 'Caught behind', 'Run out', 'Stumped'];

function rollOutcome(batter: string, nonStriker: string, rng: () => number): GeneratedOutcome {
  const r = rng();

  // ~6% wide
  if (r < 0.06) {
    const extraRuns = rng() < 0.9 ? 1 : 2;
    return {
      runs: 0,
      extras: extraRuns,
      extraType: 'WIDE',
      isLegal: false,
      totalRuns: extraRuns,
      wicket: false,
      wicketType: null,
      dismissed: null,
    };
  }
  // ~2% no-ball
  if (r < 0.08) {
    const batRuns = rng() < 0.55 ? 0 : rng() < 0.8 ? 1 : rng() < 0.95 ? 4 : 6;
    return {
      runs: batRuns,
      extras: 1,
      extraType: 'NO_BALL',
      isLegal: false,
      totalRuns: batRuns + 1,
      wicket: false,
      wicketType: null,
      dismissed: null,
    };
  }
  // ~2% bye / leg-bye
  if (r < 0.10) {
    const isLegBye = rng() < 0.65;
    const extraRuns = rng() < 0.78 ? 1 : 2;
    return {
      runs: 0,
      extras: extraRuns,
      extraType: isLegBye ? 'LEG_BYE' : 'BYE',
      isLegal: true,
      totalRuns: extraRuns,
      wicket: false,
      wicketType: null,
      dismissed: null,
    };
  }
  // ~5.5% wicket
  if (r < 0.155) {
    const wType = WICKET_TYPES[Math.floor(rng() * WICKET_TYPES.length)];
    const dismissed = wType === 'Run out' && rng() < 0.35 ? nonStriker : batter;
    return {
      runs: 0,
      extras: 0,
      extraType: null,
      isLegal: true,
      totalRuns: 0,
      wicket: true,
      wicketType: wType,
      dismissed,
    };
  }
  // Dot ball ~27.5%
  if (r < 0.43) {
    return { runs: 0, extras: 0, extraType: null, isLegal: true, totalRuns: 0, wicket: false, wicketType: null, dismissed: null };
  }
  // Single ~27%
  if (r < 0.70) {
    return { runs: 1, extras: 0, extraType: null, isLegal: true, totalRuns: 1, wicket: false, wicketType: null, dismissed: null };
  }
  // Two ~9%
  if (r < 0.79) {
    return { runs: 2, extras: 0, extraType: null, isLegal: true, totalRuns: 2, wicket: false, wicketType: null, dismissed: null };
  }
  // Three ~1.5%
  if (r < 0.805) {
    return { runs: 3, extras: 0, extraType: null, isLegal: true, totalRuns: 3, wicket: false, wicketType: null, dismissed: null };
  }
  // Four ~12%
  if (r < 0.925) {
    return { runs: 4, extras: 0, extraType: null, isLegal: true, totalRuns: 4, wicket: false, wicketType: null, dismissed: null };
  }
  // Six ~7.5%
  return { runs: 6, extras: 0, extraType: null, isLegal: true, totalRuns: 6, wicket: false, wicketType: null, dismissed: null };
}

interface SimulatorEntry {
  timer: NodeJS.Timeout | null;
  running: boolean;
  tickInProgress: boolean;
  restartCooldownTicks: number;
  lastGlobalSeq: number;
  cycleStartSeq: number;
}

export class CricketSimulator {
  private readonly entries = new Map<string, SimulatorEntry>();
  private readonly rng: () => number;
  private readonly intervalMs: number;

  constructor(
    private readonly db: DatabaseRepository,
    private readonly gateway: RealtimeGateway,
    options?: { intervalMs?: number; rng?: () => number }
  ) {
    this.intervalMs = options?.intervalMs ?? env.simulatorIntervalMs;
    this.rng = options?.rng ?? Math.random;
  }

  isRunning(matchId: string): boolean {
    return Boolean(this.entries.get(matchId)?.running);
  }

  async getSnapshot(matchId: string): Promise<MatchSnapshot | null> {
    const match = await this.db.getMatchById(matchId);
    if (!match) return null;
    const allBalls = await this.db.getAllMatchBalls(matchId);
    const entry = this.entries.get(matchId);
    const cycleBalls = entry && entry.cycleStartSeq > 0
      ? allBalls.filter((b) => b.seq >= entry.cycleStartSeq)
      : allBalls;
    return computeMatchSnapshot(match, cycleBalls, this.isRunning(matchId));
  }

  private async ensureEntry(matchId: string): Promise<SimulatorEntry> {
    let entry = this.entries.get(matchId);
    if (!entry) {
      const latestSeq = await this.db.getLatestSeq(matchId);
      entry = {
        timer: null,
        running: false,
        tickInProgress: false,
        restartCooldownTicks: 0,
        lastGlobalSeq: latestSeq,
        cycleStartSeq: 0,
      };
      this.entries.set(matchId, entry);
    }
    return entry;
  }

  async start(matchId: string): Promise<void> {
    const entry = await this.ensureEntry(matchId);
    if (entry.running) return;
    entry.running = true;

    const match = await this.db.getMatchById(matchId);
    if (match && match.status !== 'LIVE') {
      await this.db.updateMatch(matchId, { status: 'LIVE' });
    }

    // Emit an initial tick shortly after start so live screens populate immediately
    if (entry.lastGlobalSeq === 0) {
      void this.tick(matchId);
    }

    entry.timer = setInterval(() => {
      void this.tick(matchId);
    }, this.intervalMs);

    console.log(`[simulator] Started continuous match '${matchId}' (interval=${this.intervalMs}ms, latestSeq=${entry.lastGlobalSeq})`);
  }

  stop(matchId: string): void {
    const entry = this.entries.get(matchId);
    if (!entry) return;
    if (entry.timer) {
      clearInterval(entry.timer);
      entry.timer = null;
    }
    entry.running = false;
  }

  stopAll(): void {
    for (const matchId of this.entries.keys()) {
      this.stop(matchId);
    }
  }

  async reset(matchId: string): Promise<MatchSnapshot | null> {
    const wasRunning = this.isRunning(matchId);
    this.stop(matchId);
    const entry = await this.ensureEntry(matchId);
    // Keep strictly increasing seq across resets so reconnecting WS clients never miss or duplicate events
    const currentLatest = Math.max(entry.lastGlobalSeq, await this.db.getLatestSeq(matchId));
    entry.lastGlobalSeq = currentLatest;
    entry.cycleStartSeq = currentLatest + 1;
    entry.restartCooldownTicks = 0;

    await this.db.updateMatch(matchId, {
      status: 'LIVE',
      currentInnings: 1,
      targetScore: null,
      resultSummary: null,
    });

    const snapshot = await this.getSnapshot(matchId);
    await this.gateway.broadcast(matchId, {
      type: 'match_reset',
      matchId,
      cycleStartSeq: entry.cycleStartSeq,
      snapshot,
    });

    if (wasRunning) {
      await this.start(matchId);
    }
    return snapshot;
  }

  async startNewInnings(matchId: string): Promise<MatchSnapshot | null> {
    const match = await this.db.getMatchById(matchId);
    if (!match) return null;
    if (match.currentInnings === 1) {
      const snap = await this.getSnapshot(matchId);
      const target = (snap?.innings1.runs ?? 0) + 1;
      await this.db.updateMatch(matchId, {
        status: 'LIVE',
        currentInnings: 2,
        targetScore: target,
        resultSummary: null,
      });
    }
    const updated = await this.getSnapshot(matchId);
    await this.gateway.broadcast(matchId, { type: 'innings_change', matchId, snapshot: updated });
    return updated;
  }

  async tick(matchId: string): Promise<BallRecord | null> {
    const entry = await this.ensureEntry(matchId);
    if (entry.tickInProgress) return null;
    entry.tickInProgress = true;

    try {
      let match: MatchRecord | null = await this.db.getMatchById(matchId);
      if (!match) return null;

      // Cooldown between completed match loop and fresh match cycle
      if (match.status === 'COMPLETED') {
        if (entry.restartCooldownTicks > 0) {
          entry.restartCooldownTicks -= 1;
          return null;
        }
        // Start a fresh match cycle keeping seq strictly increasing!
        const currentLatest = Math.max(entry.lastGlobalSeq, await this.db.getLatestSeq(matchId));
        entry.lastGlobalSeq = currentLatest;
        entry.cycleStartSeq = currentLatest + 1;
        match = await this.db.updateMatch(matchId, {
          status: 'LIVE',
          currentInnings: 1,
          targetScore: null,
          resultSummary: null,
        });
        await this.gateway.broadcast(matchId, {
          type: 'match_cycle',
          matchId,
          cycleStartSeq: entry.cycleStartSeq,
          message: `New match underway: ${match.name}`,
        });
      }

      if (match.status === 'UPCOMING') {
        match = await this.db.updateMatch(matchId, { status: 'LIVE' });
      }

      const allBalls = await this.db.getAllMatchBalls(matchId);
      const cycleBalls = entry.cycleStartSeq > 0
        ? allBalls.filter((b) => b.seq >= entry.cycleStartSeq)
        : allBalls;

      const snapshotBefore = computeMatchSnapshot(match, cycleBalls, entry.running);
      const currentInningsSummary = snapshotBefore.current;
      const teams = getInningsTeams(match, match.currentInnings);

      const strikerName = currentInningsSummary.striker?.name || teams.battingRoster[0];
      const nonStrikerName = currentInningsSummary.nonStriker?.name || teams.battingRoster[1];

      const overNumber = Math.floor(currentInningsSummary.legalBalls / 6) + 1;
      const legalBallsInOverBefore = currentInningsSummary.legalBalls % 6;

      // Pick bowler consistently for the entire over, rotating across the bowling attack
      const bowlerName = teams.bowlingRoster[(overNumber - 1) % teams.bowlingRoster.length];

      const outcome = rollOutcome(strikerName, nonStrikerName, this.rng);
      const nextLegalBallInOver = outcome.isLegal
        ? legalBallsInOverBefore + 1
        : legalBallsInOverBefore;

      // Strictly increasing sequence number
      const dbLatest = await this.db.getLatestSeq(matchId);
      const nextSeq = Math.max(entry.lastGlobalSeq, dbLatest) + 1;

      const instantCommentary = generateDeterministicCommentary({
        seq: nextSeq,
        over: overNumber,
        ball: nextLegalBallInOver,
        batter: strikerName,
        bowler: bowlerName,
        runs: outcome.runs,
        extras: outcome.extras,
        extraType: outcome.extraType,
        totalRuns: outcome.totalRuns,
        wicket: outcome.wicket,
        wicketType: outcome.wicketType,
        dismissed: outcome.dismissed,
      });

      // 1. PERSIST BEFORE BROADCAST (critical reliability guarantee)
      const persisted = await this.db.insertBall({
        matchId,
        seq: nextSeq,
        innings: match.currentInnings,
        over: overNumber,
        ball: nextLegalBallInOver,
        isLegal: outcome.isLegal,
        batter: strikerName,
        nonStriker: nonStrikerName,
        bowler: bowlerName,
        runs: outcome.runs,
        extras: outcome.extras,
        extraType: outcome.extraType,
        totalRuns: outcome.totalRuns,
        wicket: outcome.wicket,
        wicketType: outcome.wicketType,
        dismissed: outcome.dismissed,
        commentary: instantCommentary,
      });
      entry.lastGlobalSeq = nextSeq;

      const updatedCycleBalls = [...cycleBalls, persisted];

      // 2. Check if over completed (6th legal ball) -> score predictions transactionally
      let scoredInfo: {
        innings: number;
        over: number;
        actualRuns: number;
        actualBucket: string;
        scoredCount: number;
      } | null = null;

      if (outcome.isLegal && nextLegalBallInOver === 6) {
        const overBalls = updatedCycleBalls.filter(
          (b) => b.innings === match!.currentInnings && b.over === overNumber
        );
        const actualRuns = overBalls.reduce((sum, b) => sum + b.totalRuns, 0);
        const actualBucket = bucketForRuns(actualRuns);

        const scored = await this.db.scoreOverPredictions(
          matchId,
          match.currentInnings,
          overNumber,
          actualRuns,
          actualBucket,
          calculatePredictionPoints
        );
        scoredInfo = {
          innings: match.currentInnings,
          over: overNumber,
          actualRuns,
          actualBucket,
          scoredCount: scored.scoredCount,
        };
      }

      // 3. Evaluate innings/match transitions
      const snapAfter = computeMatchSnapshot(match, updatedCycleBalls, entry.running);
      const curAfter = snapAfter.current;
      const totalBallsLimit = match.oversLimit * 6;
      const allOut = curAfter.wickets >= 10;
      const oversDone = curAfter.legalBalls >= totalBallsLimit;
      const targetReached =
        match.currentInnings === 2 &&
        match.targetScore !== null &&
        curAfter.runs >= match.targetScore;

      if (match.currentInnings === 1 && (allOut || oversDone)) {
        const target = curAfter.runs + 1;
        match = await this.db.updateMatch(matchId, {
          currentInnings: 2,
          targetScore: target,
        });
      } else if (match.currentInnings === 2 && (targetReached || allOut || oversDone)) {
        let resultSummary: string;
        const target = match.targetScore ?? snapAfter.innings1.runs + 1;
        if (curAfter.runs >= target) {
          const wkLeft = 10 - curAfter.wickets;
          resultSummary = `${curAfter.battingTeam} won by ${wkLeft} wicket${wkLeft === 1 ? '' : 's'}`;
        } else if (curAfter.runs === target - 1) {
          resultSummary = 'Match Tied!';
        } else {
          const margin = target - 1 - curAfter.runs;
          resultSummary = `${snapAfter.innings1.battingTeam} won by ${margin} run${margin === 1 ? '' : 's'}`;
        }
        match = await this.db.updateMatch(matchId, {
          status: 'COMPLETED',
          resultSummary,
        });
        // Wait ~2 ticks before seamlessly starting a fresh demo match cycle
        entry.restartCooldownTicks = 2;
      }

      const finalSnapshot = computeMatchSnapshot(match, updatedCycleBalls, entry.running);

      // 4. BROADCAST IMMEDIATELY (never blocked by async AI commentary)
      const wsEvent = ballToWsEvent(persisted);
      wsEvent.snapshot = finalSnapshot;
      await this.gateway.broadcast(matchId, wsEvent as unknown as Record<string, unknown>);

      // 5. Broadcast over prediction scoring + leaderboard updates
      if (scoredInfo) {
        const leaderboard = await this.db.getLeaderboard(matchId);
        await this.gateway.broadcast(matchId, {
          type: 'prediction_scored',
          matchId,
          ...scoredInfo,
          leaderboard,
        });
        await this.gateway.broadcast(matchId, {
          type: 'leaderboard',
          matchId,
          leaderboard,
        });
      }

      // 6. Async AI Commentary enrichment (fire-and-forget; failure never affects simulator)
      if (isGeminiConfigured()) {
        void generateAICommentary(persisted)
          .then(async (aiText) => {
            if (aiText && aiText !== persisted.commentary) {
              await this.db.updateBallCommentary(matchId, persisted.seq, aiText);
              await this.gateway.broadcast(matchId, {
                type: 'commentary_update',
                matchId,
                seq: persisted.seq,
                commentary: aiText,
              });
            }
          })
          .catch((err) => {
            console.warn('[ai-commentary] non-blocking error:', err instanceof Error ? err.message : err);
          });
      }

      return persisted;
    } catch (err) {
      console.error(`[simulator] tick error for '${matchId}':`, err);
      return null;
    } finally {
      entry.tickInProgress = false;
    }
  }
}
