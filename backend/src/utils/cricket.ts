import {
  BallRecord,
  BatterStats,
  BowlerStats,
  ExtrasBreakdown,
  InningsSummary,
  MatchRecord,
  MatchSnapshot,
  PartnershipStats,
  PredictionBucket,
  getRosterForMatch,
} from '../types/domain';

export function formatOvers(legalBalls: number): string {
  const overs = Math.floor(legalBalls / 6);
  const rem = legalBalls % 6;
  return `${overs}.${rem}`;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function bucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

const BUCKET_INDEX: Record<PredictionBucket, number> = {
  '0-5': 0,
  '6-10': 1,
  '11+': 2,
};

export function calculatePredictionPoints(
  predicted: PredictionBucket,
  actual: PredictionBucket
): number {
  const diff = Math.abs(BUCKET_INDEX[predicted] - BUCKET_INDEX[actual]);
  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
}

export function getInningsTeams(match: MatchRecord, innings: number): {
  battingTeam: string;
  battingShort: string;
  bowlingTeam: string;
  bowlingShort: string;
  battingRoster: string[];
  bowlingRoster: string[];
} {
  const roster = getRosterForMatch(match);
  const teamABatsFirst = match.battingFirst === 'A';
  const teamABatting = (innings === 1 && teamABatsFirst) || (innings === 2 && !teamABatsFirst);

  if (teamABatting) {
    return {
      battingTeam: match.teamA,
      battingShort: match.teamAShort,
      bowlingTeam: match.teamB,
      bowlingShort: match.teamBShort,
      battingRoster: roster.teamA,
      bowlingRoster: roster.bowlersB,
    };
  }
  return {
    battingTeam: match.teamB,
    battingShort: match.teamBShort,
    bowlingTeam: match.teamA,
    bowlingShort: match.teamAShort,
    battingRoster: roster.teamB,
    bowlingRoster: roster.bowlersA,
  };
}

export function computeInningsSummary(
  match: MatchRecord,
  innings: number,
  balls: BallRecord[]
): InningsSummary {
  const teams = getInningsTeams(match, innings);
  const extras: ExtrasBreakdown = {
    total: 0,
    wides: 0,
    noBalls: 0,
    byes: 0,
    legByes: 0,
  };

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  const batterMap = new Map<string, BatterStats>();
  const bowlerMap = new Map<
    string,
    BowlerStats & { runsByOver: Map<number, { runs: number; legal: number }> }
  >();
  const fallOfWickets: InningsSummary['fallOfWickets'] = [];

  const ensureBatter = (name: string): BatterStats => {
    let b = batterMap.get(name);
    if (!b) {
      b = { name, runs: 0, balls: 0, fours: 0, sixes: 0, strikeRate: 0, out: false, dismissal: null };
      batterMap.set(name, b);
    }
    return b;
  };

  const ensureBowler = (name: string) => {
    let bw = bowlerMap.get(name);
    if (!bw) {
      bw = {
        name,
        legalBalls: 0,
        overs: '0.0',
        maidens: 0,
        runs: 0,
        wickets: 0,
        economy: 0,
        wides: 0,
        noBalls: 0,
        runsByOver: new Map(),
      };
      bowlerMap.set(name, bw);
    }
    return bw;
  };

  let partnershipRuns = 0;
  let partnershipBalls = 0;
  let activeStriker = teams.battingRoster[0] || 'Batter 1';
  let activeNonStriker = teams.battingRoster[1] || 'Batter 2';
  let nextBatterIdx = 2;
  let lastBowler = teams.bowlingRoster[0] || 'Bowler 1';

  for (const ball of balls) {
    runs += ball.totalRuns;
    extras.total += ball.extras;
    if (ball.extraType === 'WIDE') extras.wides += ball.extras;
    if (ball.extraType === 'NO_BALL') extras.noBalls += ball.extras;
    if (ball.extraType === 'BYE') extras.byes += ball.extras;
    if (ball.extraType === 'LEG_BYE') extras.legByes += ball.extras;

    const batter = ensureBatter(ball.batter);
    if (ball.nonStriker) {
      ensureBatter(ball.nonStriker);
    }
    const bowler = ensureBowler(ball.bowler);

    // Batter faced a ball for every delivery except wides
    if (ball.extraType !== 'WIDE') {
      batter.balls += 1;
      batter.runs += ball.runs;
      if (ball.runs === 4) batter.fours += 1;
      if (ball.runs === 6) batter.sixes += 1;
    }

    // Bowler stats
    let overEntry = bowler.runsByOver.get(ball.over);
    if (!overEntry) {
      overEntry = { runs: 0, legal: 0 };
      bowler.runsByOver.set(ball.over, overEntry);
    }

    // Byes & leg-byes are not charged against the bowler
    const bowlerRuns = ball.extraType === 'BYE' || ball.extraType === 'LEG_BYE' ? 0 : ball.totalRuns;
    bowler.runs += bowlerRuns;
    overEntry.runs += bowlerRuns;

    if (ball.extraType === 'WIDE') bowler.wides += 1;
    if (ball.extraType === 'NO_BALL') bowler.noBalls += 1;

    if (ball.isLegal) {
      legalBalls += 1;
      bowler.legalBalls += 1;
      overEntry.legal += 1;
      partnershipBalls += 1;
    }

    partnershipRuns += ball.totalRuns;

    activeStriker = ball.batter;
    if (ball.nonStriker) activeNonStriker = ball.nonStriker;
    lastBowler = ball.bowler;

    if (ball.wicket) {
      wickets += 1;
      const dismissedName = ball.dismissed || ball.batter;
      const dBatter = ensureBatter(dismissedName);
      dBatter.out = true;
      dBatter.dismissal = ball.wicketType
        ? `${ball.wicketType} b ${ball.bowler}`
        : `out b ${ball.bowler}`;
      if (ball.wicketType !== 'Run out') {
        bowler.wickets += 1;
      }
      fallOfWickets.push({
        wicket: wickets,
        score: runs,
        over: formatOvers(legalBalls),
        batter: dismissedName,
      });

      partnershipRuns = 0;
      partnershipBalls = 0;

      const replacement = teams.battingRoster[nextBatterIdx++];
      if (replacement) {
        if (dismissedName === activeStriker) {
          activeStriker = replacement;
        } else {
          activeNonStriker = replacement;
        }
        ensureBatter(replacement);
      }
    } else {
      // Strike rotation on odd runs (bat runs or bye/leg-bye runs)
      const rotateRuns = ball.extraType === 'WIDE' || ball.extraType === 'NO_BALL' ? Math.max(0, ball.extras - 1) + ball.runs : ball.totalRuns;
      if (rotateRuns % 2 === 1) {
        const tmp = activeStriker;
        activeStriker = activeNonStriker;
        activeNonStriker = tmp;
      }
    }

    // End of over strike swap
    if (ball.isLegal && ball.ball === 6) {
      const tmp = activeStriker;
      activeStriker = activeNonStriker;
      activeNonStriker = tmp;
    }
  }

  const batters = Array.from(batterMap.values()).map((b) => ({
    ...b,
    strikeRate: b.balls > 0 ? round2((b.runs / b.balls) * 100) : 0,
  }));

  const bowlers: BowlerStats[] = Array.from(bowlerMap.values()).map((bw) => {
    let maidens = 0;
    for (const o of bw.runsByOver.values()) {
      if (o.legal === 6 && o.runs === 0) maidens += 1;
    }
    return {
      name: bw.name,
      legalBalls: bw.legalBalls,
      overs: formatOvers(bw.legalBalls),
      maidens,
      runs: bw.runs,
      wickets: bw.wickets,
      economy: bw.legalBalls > 0 ? round2(bw.runs / (bw.legalBalls / 6)) : 0,
      wides: bw.wides,
      noBalls: bw.noBalls,
    };
  });

  const lastBall = balls[balls.length - 1];
  const currentOver = Math.floor(legalBalls / 6) + 1;
  const activeOverStarted = Boolean(
    lastBall && lastBall.over === currentOver && !(lastBall.isLegal && lastBall.ball === 6)
  );

  const runRate = legalBalls > 0 ? round2(runs / (legalBalls / 6)) : 0;

  const strikerStats = batterMap.get(activeStriker)
    ? { ...batterMap.get(activeStriker)!, strikeRate: batterMap.get(activeStriker)!.balls > 0 ? round2((batterMap.get(activeStriker)!.runs / batterMap.get(activeStriker)!.balls) * 100) : 0 }
    : wickets < 10
      ? ensureBatter(activeStriker)
      : null;

  const nonStrikerStats = batterMap.get(activeNonStriker)
    ? { ...batterMap.get(activeNonStriker)!, strikeRate: batterMap.get(activeNonStriker)!.balls > 0 ? round2((batterMap.get(activeNonStriker)!.runs / batterMap.get(activeNonStriker)!.balls) * 100) : 0 }
    : wickets < 10
      ? ensureBatter(activeNonStriker)
      : null;

  const currentBowler = bowlers.find((b) => b.name === lastBowler) || null;

  const partnership: PartnershipStats | null =
    strikerStats && nonStrikerStats
      ? {
          batter1: strikerStats.name,
          batter2: nonStrikerStats.name,
          runs: partnershipRuns,
          balls: partnershipBalls,
        }
      : null;

  return {
    innings,
    battingTeam: teams.battingTeam,
    battingShort: teams.battingShort,
    bowlingTeam: teams.bowlingTeam,
    bowlingShort: teams.bowlingShort,
    runs,
    wickets,
    legalBalls,
    oversDisplay: formatOvers(legalBalls),
    currentOver,
    activeOverStarted,
    runRate,
    extras,
    batters,
    bowlers,
    fallOfWickets,
    recentBalls: balls.slice(-12),
    striker: strikerStats,
    nonStriker: nonStrikerStats,
    currentBowler,
    partnership,
  };
}

export function computeMatchSnapshot(
  match: MatchRecord,
  allBalls: BallRecord[],
  simulatorRunning: boolean
): MatchSnapshot {
  const inn1Balls = allBalls.filter((b) => b.innings === 1);
  const inn2Balls = allBalls.filter((b) => b.innings === 2);

  const innings1 = computeInningsSummary(match, 1, inn1Balls);
  const innings2 = inn2Balls.length > 0 || match.currentInnings === 2
    ? computeInningsSummary(match, 2, inn2Balls)
    : null;

  const current = match.currentInnings === 2 && innings2 ? innings2 : innings1;
  const target = match.targetScore ?? (match.currentInnings === 2 ? innings1.runs + 1 : null);
  const totalBallsLimit = match.oversLimit * 6;

  let runsNeeded: number | null = null;
  let ballsRemaining: number | null = null;
  let requiredRunRate: number | null = null;

  if (match.currentInnings === 2 && target !== null) {
    runsNeeded = Math.max(0, target - current.runs);
    ballsRemaining = Math.max(0, totalBallsLimit - current.legalBalls);
    if (ballsRemaining > 0 && runsNeeded > 0) {
      requiredRunRate = round2(runsNeeded / (ballsRemaining / 6));
    } else if (runsNeeded === 0) {
      requiredRunRate = 0;
    }
  } else {
    ballsRemaining = Math.max(0, totalBallsLimit - current.legalBalls);
  }

  const latestSeq = allBalls.length > 0 ? allBalls[allBalls.length - 1].seq : 0;

  return {
    match,
    latestSeq,
    innings1,
    innings2,
    current,
    target,
    runsNeeded,
    ballsRemaining,
    requiredRunRate,
    resultSummary: match.resultSummary,
    simulatorRunning,
  };
}
