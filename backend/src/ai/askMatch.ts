import { MatchSnapshot } from '../types/domain';
import { generateWithGemini, isGeminiConfigured } from './geminiClient';

export const REFUSAL_MESSAGE = "I don't have enough verified match data to answer that question.";

export interface AskMatchResult {
  answer: string;
  grounded: boolean;
  refusal: boolean;
  intent: string;
  poweredBy: 'gemini-grounded' | 'krikbuzz-grounded-engine';
  sources: string[];
}

function getAllBatters(snapshot: MatchSnapshot) {
  const list = [...snapshot.innings1.batters];
  if (snapshot.innings2) list.push(...snapshot.innings2.batters);
  return list;
}

function getAllBowlers(snapshot: MatchSnapshot) {
  const list = [...snapshot.innings1.bowlers];
  if (snapshot.innings2) list.push(...snapshot.innings2.bowlers);
  return list;
}

function classifyQuestion(question: string): string {
  const q = question.toLowerCase();
  if (/(top\s*scorer|highest\s*scorer|most\s*runs|leading\s*run|best\s*batter|who\s+scored\s+the\s+most)/.test(q)) {
    return 'top_scorer';
  }
  if (/(top\s*wicket|most\s*wickets|best\s*bowler|leading\s*wicket|who\s+took\s+the\s+most)/.test(q)) {
    return 'top_bowler';
  }
  if (/(how\s*many\s*wickets|wickets?\s*fallen|wickets?\s*lost|wickets?\s*down|wicket\s*count)/.test(q)) {
    return 'wickets';
  }
  if (/(required\s*run\s*rate|rrr|needed|chase|target)/.test(q)) {
    return 'chase_target';
  }
  if (/(run\s*rate|crr|scoring\s*rate)/.test(q)) {
    return 'run_rate';
  }
  if (/(partnership|stand)/.test(q)) {
    return 'partnership';
  }
  if (/(overs?\s*remaining|overs?\s*left|balls?\s*remaining|balls?\s*left|how\s*many\s*overs)/.test(q)) {
    return 'overs_remaining';
  }
  if (/(extras?|wides?|no\s*ball|byes?)/.test(q)) {
    return 'extras';
  }
  if (/(current\s*batter|striker|batting\s*now|on\s*strike|current\s*batsman)/.test(q)) {
    return 'current_batter';
  }
  if (/(current\s*bowler|bowling\s*now|who\s+is\s+bowling)/.test(q)) {
    return 'current_bowler';
  }
  if (/(score|total|innings|summary|status|who\s+is\s+winning|what\s+is\s+the\s+score)/.test(q)) {
    return 'score_summary';
  }
  if (/(last\s*ball|recent\s*ball|previous\s*ball|latest\s*ball)/.test(q)) {
    return 'last_ball';
  }
  return 'lookup_or_unknown';
}

function answerDeterministically(question: string, snapshot: MatchSnapshot): AskMatchResult {
  const q = question.toLowerCase().trim();
  const intent = classifyQuestion(q);
  const cur = snapshot.current;
  const totalBalls = snapshot.innings1.legalBalls + (snapshot.innings2?.legalBalls ?? 0);

  if (totalBalls === 0 && !snapshot.innings1.recentBalls.length) {
    if (/(score|top\s*scorer|wicket|run\s*rate|partnership|current)/.test(q)) {
      return {
        answer: `No deliveries have been bowled yet in ${snapshot.match.name}.`,
        grounded: true,
        refusal: false,
        intent,
        poweredBy: 'krikbuzz-grounded-engine',
        sources: ['match_metadata'],
      };
    }
    return {
      answer: REFUSAL_MESSAGE,
      grounded: false,
      refusal: true,
      intent,
      poweredBy: 'krikbuzz-grounded-engine',
      sources: [],
    };
  }

  // Check if question clearly asks about outside/unverified topics (weather, toss, pitch, player age, future winner, etc.)
  if (/(weather|rain|pitch\s*report|toss|umpire|salary|age|wife|born|career|history|world\s*cup\s*winner|who\s+will\s+win|predict\s+winner|stock|capital|president|recipe)/.test(q)) {
    return {
      answer: REFUSAL_MESSAGE,
      grounded: false,
      refusal: true,
      intent: 'out_of_scope',
      poweredBy: 'krikbuzz-grounded-engine',
      sources: [],
    };
  }

  const allBatters = getAllBatters(snapshot);
  const allBowlers = getAllBowlers(snapshot);

  // Player-specific lookup by name
  const matchedBatter = allBatters.find(
    (b) => q.includes(b.name.toLowerCase()) || q.includes(b.name.split(' ').slice(-1)[0].toLowerCase())
  );
  if (matchedBatter && /(how\s*many|runs|score|strike\s*rate|fours|sixes|out|did)/.test(q)) {
    const status = matchedBatter.out ? `out (${matchedBatter.dismissal})` : 'not out';
    return {
      answer: `${matchedBatter.name} has scored ${matchedBatter.runs} runs off ${matchedBatter.balls} balls (${matchedBatter.fours} fours, ${matchedBatter.sixes} sixes, SR ${matchedBatter.strikeRate}) and is ${status}.`,
      grounded: true,
      refusal: false,
      intent: 'player_batting',
      poweredBy: 'krikbuzz-grounded-engine',
      sources: ['batting_scorecard'],
    };
  }

  const matchedBowler = allBowlers.find(
    (b) => q.includes(b.name.toLowerCase()) || q.includes(b.name.split(' ').slice(-1)[0].toLowerCase())
  );
  if (matchedBowler && /(wickets?|bowl|economy|conceded|overs?|figures)/.test(q)) {
    return {
      answer: `${matchedBowler.name} has bowled ${matchedBowler.overs} overs, conceding ${matchedBowler.runs} runs and taking ${matchedBowler.wickets} wicket${matchedBowler.wickets === 1 ? '' : 's'} (economy ${matchedBowler.economy}).`,
      grounded: true,
      refusal: false,
      intent: 'player_bowling',
      poweredBy: 'krikbuzz-grounded-engine',
      sources: ['bowling_scorecard'],
    };
  }

  switch (intent) {
    case 'top_scorer': {
      const sorted = [...allBatters].sort((a, b) => b.runs - a.runs || a.balls - b.balls);
      const top = sorted[0];
      if (!top) {
        return { answer: REFUSAL_MESSAGE, grounded: false, refusal: true, intent, poweredBy: 'krikbuzz-grounded-engine', sources: [] };
      }
      return {
        answer: `The top scorer so far is ${top.name} with ${top.runs} runs off ${top.balls} balls (${top.fours}x4, ${top.sixes}x6, SR ${top.strikeRate}).`,
        grounded: true,
        refusal: false,
        intent,
        poweredBy: 'krikbuzz-grounded-engine',
        sources: ['batting_scorecard'],
      };
    }

    case 'top_bowler': {
      const sorted = [...allBowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs);
      const top = sorted[0];
      if (!top) {
        return { answer: REFUSAL_MESSAGE, grounded: false, refusal: true, intent, poweredBy: 'krikbuzz-grounded-engine', sources: [] };
      }
      return {
        answer: `The leading wicket-taker is ${top.name} with ${top.wickets} wicket${top.wickets === 1 ? '' : 's'} for ${top.runs} runs in ${top.overs} overs (economy ${top.economy}).`,
        grounded: true,
        refusal: false,
        intent,
        poweredBy: 'krikbuzz-grounded-engine',
        sources: ['bowling_scorecard'],
      };
    }

    case 'wickets': {
      const inn2Text = snapshot.innings2
        ? ` Innings 1 had ${snapshot.innings1.wickets} wicket${snapshot.innings1.wickets === 1 ? '' : 's'}, and ${cur.battingTeam} have lost ${cur.wickets} in innings ${cur.innings}.`
        : '';
      return {
        answer: `${cur.battingTeam} have lost ${cur.wickets} wicket${cur.wickets === 1 ? '' : 's'} in innings ${cur.innings} (${cur.runs}/${cur.wickets} in ${cur.oversDisplay} overs).${inn2Text}`,
        grounded: true,
        refusal: false,
        intent,
        poweredBy: 'krikbuzz-grounded-engine',
        sources: ['innings_summary'],
      };
    }

    case 'run_rate': {
      const rrrText =
        snapshot.requiredRunRate !== null
          ? ` Required run rate is ${snapshot.requiredRunRate.toFixed(2)}.`
          : '';
      return {
        answer: `The current run rate for ${cur.battingTeam} is ${cur.runRate.toFixed(2)} (${cur.runs}/${cur.wickets} in ${cur.oversDisplay} overs).${rrrText}`,
        grounded: true,
        refusal: false,
        intent,
        poweredBy: 'krikbuzz-grounded-engine',
        sources: ['innings_summary'],
      };
    }

    case 'chase_target': {
      if (snapshot.target === null) {
        return {
          answer: `${snapshot.innings1.battingTeam} are still batting first (${snapshot.innings1.runs}/${snapshot.innings1.wickets} in ${snapshot.innings1.oversDisplay} overs), so no target has been set yet.`,
          grounded: true,
          refusal: false,
          intent,
          poweredBy: 'krikbuzz-grounded-engine',
          sources: ['match_state'],
        };
      }
      return {
        answer: `The target is ${snapshot.target}. ${cur.battingTeam} need ${snapshot.runsNeeded} runs from ${snapshot.ballsRemaining} balls (RRR ${snapshot.requiredRunRate?.toFixed(2) ?? '0.00'}).`,
        grounded: true,
        refusal: false,
        intent,
        poweredBy: 'krikbuzz-grounded-engine',
        sources: ['match_state'],
      };
    }

    case 'partnership': {
      if (!cur.partnership) {
        return { answer: REFUSAL_MESSAGE, grounded: false, refusal: true, intent, poweredBy: 'krikbuzz-grounded-engine', sources: [] };
      }
      return {
        answer: `The current partnership between ${cur.partnership.batter1} and ${cur.partnership.batter2} is ${cur.partnership.runs} runs off ${cur.partnership.balls} balls.`,
        grounded: true,
        refusal: false,
        intent,
        poweredBy: 'krikbuzz-grounded-engine',
        sources: ['partnership'],
      };
    }

    case 'overs_remaining': {
      const ballsLeft = snapshot.ballsRemaining ?? 0;
      const fullOvers = Math.floor(ballsLeft / 6);
      const remBalls = ballsLeft % 6;
      return {
        answer: `There are ${fullOvers}.${remBalls} overs (${ballsLeft} legal balls) remaining in innings ${cur.innings} of the ${snapshot.match.oversLimit}-over match.`,
        grounded: true,
        refusal: false,
        intent,
        poweredBy: 'krikbuzz-grounded-engine',
        sources: ['match_state'],
      };
    }

    case 'current_batter': {
      if (!cur.striker) {
        return { answer: REFUSAL_MESSAGE, grounded: false, refusal: true, intent, poweredBy: 'krikbuzz-grounded-engine', sources: [] };
      }
      const ns = cur.nonStriker
        ? ` Non-striker: ${cur.nonStriker.name} (${cur.nonStriker.runs} off ${cur.nonStriker.balls}).`
        : '';
      return {
        answer: `Current striker ${cur.striker.name} has scored ${cur.striker.runs} runs off ${cur.striker.balls} balls (${cur.striker.fours}x4, ${cur.striker.sixes}x6, SR ${cur.striker.strikeRate}).${ns}`,
        grounded: true,
        refusal: false,
        intent,
        poweredBy: 'krikbuzz-grounded-engine',
        sources: ['batting_scorecard'],
      };
    }

    case 'current_bowler': {
      if (!cur.currentBowler) {
        return { answer: REFUSAL_MESSAGE, grounded: false, refusal: true, intent, poweredBy: 'krikbuzz-grounded-engine', sources: [] };
      }
      const bw = cur.currentBowler;
      return {
        answer: `The current bowler is ${bw.name}: ${bw.overs} overs, ${bw.runs} runs, ${bw.wickets} wicket${bw.wickets === 1 ? '' : 's'} (economy ${bw.economy}).`,
        grounded: true,
        refusal: false,
        intent,
        poweredBy: 'krikbuzz-grounded-engine',
        sources: ['bowling_scorecard'],
      };
    }

    case 'extras': {
      const ex = cur.extras;
      return {
        answer: `Total extras in innings ${cur.innings}: ${ex.total} (wides: ${ex.wides}, no-balls: ${ex.noBalls}, byes: ${ex.byes}, leg-byes: ${ex.legByes}).`,
        grounded: true,
        refusal: false,
        intent,
        poweredBy: 'krikbuzz-grounded-engine',
        sources: ['extras'],
      };
    }

    case 'last_ball': {
      const last = cur.recentBalls[cur.recentBalls.length - 1];
      if (!last) {
        return { answer: REFUSAL_MESSAGE, grounded: false, refusal: true, intent, poweredBy: 'krikbuzz-grounded-engine', sources: [] };
      }
      return {
        answer: `Last delivery (seq #${last.seq}, over ${last.over}.${last.ball}): ${last.bowler} to ${last.batter} — ${last.totalRuns} run${last.totalRuns === 1 ? '' : 's'}${last.wicket ? `, WICKET (${last.wicketType})` : ''}. ${last.commentary}`,
        grounded: true,
        refusal: false,
        intent,
        poweredBy: 'krikbuzz-grounded-engine',
        sources: ['balls_feed'],
      };
    }

    case 'score_summary': {
      const result = snapshot.resultSummary ? ` Result: ${snapshot.resultSummary}.` : '';
      const targetInfo =
        snapshot.target !== null && snapshot.runsNeeded !== null
          ? ` Target ${snapshot.target} (need ${snapshot.runsNeeded} off ${snapshot.ballsRemaining} balls).`
          : '';
      return {
        answer: `${cur.battingTeam} are ${cur.runs}/${cur.wickets} in ${cur.oversDisplay} overs (CRR ${cur.runRate.toFixed(2)}) in innings ${cur.innings}.${targetInfo}${result}`,
        grounded: true,
        refusal: false,
        intent,
        poweredBy: 'krikbuzz-grounded-engine',
        sources: ['innings_summary'],
      };
    }

    default:
      return {
        answer: REFUSAL_MESSAGE,
        grounded: false,
        refusal: true,
        intent: 'unknown',
        poweredBy: 'krikbuzz-grounded-engine',
        sources: [],
      };
  }
}

function buildTrustedContext(snapshot: MatchSnapshot): string {
  const cur = snapshot.current;
  return JSON.stringify(
    {
      match: {
        id: snapshot.match.id,
        name: snapshot.match.name,
        venue: snapshot.match.venue,
        status: snapshot.match.status,
        oversLimit: snapshot.match.oversLimit,
        currentInnings: snapshot.match.currentInnings,
        target: snapshot.target,
        runsNeeded: snapshot.runsNeeded,
        ballsRemaining: snapshot.ballsRemaining,
        requiredRunRate: snapshot.requiredRunRate,
        resultSummary: snapshot.resultSummary,
      },
      currentInnings: {
        innings: cur.innings,
        battingTeam: cur.battingTeam,
        bowlingTeam: cur.bowlingTeam,
        score: `${cur.runs}/${cur.wickets}`,
        runs: cur.runs,
        wickets: cur.wickets,
        overs: cur.oversDisplay,
        legalBalls: cur.legalBalls,
        runRate: cur.runRate,
        extras: cur.extras,
        striker: cur.striker,
        nonStriker: cur.nonStriker,
        currentBowler: cur.currentBowler,
        partnership: cur.partnership,
        batters: cur.batters,
        bowlers: cur.bowlers,
      },
      innings1Summary: {
        battingTeam: snapshot.innings1.battingTeam,
        score: `${snapshot.innings1.runs}/${snapshot.innings1.wickets}`,
        overs: snapshot.innings1.oversDisplay,
        runRate: snapshot.innings1.runRate,
        batters: snapshot.innings1.batters,
        bowlers: snapshot.innings1.bowlers,
      },
      recentBalls: cur.recentBalls.slice(-6).map((b) => ({
        seq: b.seq,
        over: b.over,
        ball: b.ball,
        batter: b.batter,
        bowler: b.bowler,
        totalRuns: b.totalRuns,
        wicket: b.wicket,
        extraType: b.extraType,
      })),
    },
    null,
    2
  );
}

function validateGroundedNumbers(answer: string, contextText: string): boolean {
  // Ensure every multi-digit number in the LLM output actually exists in the verified match context
  const numbers = answer.match(/\b\d+(\.\d+)?\b/g) || [];
  for (const num of numbers) {
    if (['0', '1', '2', '3', '4', '6'].includes(num)) continue;
    if (!contextText.includes(num)) {
      return false;
    }
  }
  return true;
}

export async function answerMatchQuestion(
  question: string,
  snapshot: MatchSnapshot
): Promise<AskMatchResult> {
  const deterministic = answerDeterministically(question, snapshot);

  // Immediately refuse clearly out-of-scope or unanswerable questions without letting an LLM hallucinate
  if (deterministic.refusal && deterministic.intent === 'out_of_scope') {
    return deterministic;
  }

  if (!isGeminiConfigured()) {
    return deterministic;
  }

  const contextJson = buildTrustedContext(snapshot);
  const prompt = [
    'VERIFIED MATCH DATA (ONLY SOURCE OF TRUTH):',
    contextJson,
    '',
    `USER QUESTION: ${question}`,
    '',
    `STRICT RULES:
1. Answer concisely using ONLY facts and numbers from VERIFIED MATCH DATA above.
2. NEVER invent statistics, player names, venues, toss results, weather, or predictions.
3. If the answer cannot be directly verified from the JSON above, respond with EXACTLY:
${REFUSAL_MESSAGE}`,
  ].join('\n');

  const llmAnswer = await generateWithGemini({
    systemInstruction:
      'You are Krikbuzz AI, a strict database-grounded cricket match analyst. Never fabricate numbers or facts.',
    prompt,
    temperature: 0.1,
    maxOutputTokens: 160,
    timeoutMs: 6000,
  });

  if (!llmAnswer) {
    return deterministic;
  }

  const cleaned = llmAnswer.trim();
  if (cleaned.includes("don't have enough verified match data")) {
    return {
      answer: REFUSAL_MESSAGE,
      grounded: false,
      refusal: true,
      intent: deterministic.intent,
      poweredBy: 'gemini-grounded',
      sources: [],
    };
  }

  // Verify LLM did not hallucinate unsupported numbers
  if (!validateGroundedNumbers(cleaned, contextJson)) {
    return deterministic;
  }

  return {
    answer: cleaned,
    grounded: true,
    refusal: false,
    intent: deterministic.intent,
    poweredBy: 'gemini-grounded',
    sources: deterministic.sources.length ? deterministic.sources : ['match_snapshot'],
  };
}

export function buildInningsHighlights(snapshot: MatchSnapshot): {
  title: string;
  highlights: string[];
  generatedAt: string;
} {
  const cur = snapshot.current;
  const highlights: string[] = [];

  const topBatter = [...cur.batters].sort((a, b) => b.runs - a.runs)[0];
  if (topBatter) {
    highlights.push(
      `Leading batter: ${topBatter.name} with ${topBatter.runs} runs off ${topBatter.balls} balls (${topBatter.fours} fours, ${topBatter.sixes} sixes).`
    );
  } else {
    highlights.push(`Match ${snapshot.match.name} is ready for action at ${snapshot.match.venue}.`);
  }

  const topBowler = [...cur.bowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
  if (topBowler) {
    highlights.push(
      `Key bowler: ${topBowler.name} has figures of ${topBowler.wickets}/${topBowler.runs} in ${topBowler.overs} overs (Econ ${topBowler.economy}).`
    );
  } else {
    highlights.push(`Run rate currently stands at ${cur.runRate.toFixed(2)} across ${cur.oversDisplay} overs.`);
  }

  if (snapshot.target !== null && snapshot.runsNeeded !== null) {
    highlights.push(
      `Chase equation: ${cur.battingTeam} need ${snapshot.runsNeeded} runs off ${snapshot.ballsRemaining} balls (Target ${snapshot.target}).`
    );
  } else if (cur.partnership) {
    highlights.push(
      `Active stand: ${cur.partnership.batter1} & ${cur.partnership.batter2} have added ${cur.partnership.runs} runs off ${cur.partnership.balls} balls.`
    );
  } else {
    highlights.push(`Score stands at ${cur.runs}/${cur.wickets} after ${cur.oversDisplay} overs.`);
  }

  return {
    title: `${cur.battingTeam} — Innings ${cur.innings} Snapshot`,
    highlights: highlights.slice(0, 3),
    generatedAt: new Date().toISOString(),
  };
}
