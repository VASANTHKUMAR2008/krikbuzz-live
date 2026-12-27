import { BallRecord } from '../types/domain';
import { generateWithGemini, isGeminiConfigured } from './geminiClient';

function pick<T>(arr: T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
}

export function generateDeterministicCommentary(ball: Pick<
  BallRecord,
  'seq' | 'over' | 'ball' | 'batter' | 'bowler' | 'runs' | 'extras' | 'extraType' | 'totalRuns' | 'wicket' | 'wicketType' | 'dismissed'
>): string {
  const { seq, batter, bowler, runs, extras, extraType, wicket, wicketType, dismissed } = ball;

  if (wicket) {
    const outName = dismissed || batter;
    const type = wicketType || 'Out';
    return pick(
      [
        `WICKET! ${bowler} strikes — ${outName} is dismissed (${type})! Huge moment in the match.`,
        `OUT! Massive breakthrough for ${bowler} as ${outName} departs (${type}).`,
        `GONE! ${bowler} celebrates a big wicket — ${outName} falls (${type}).`,
      ],
      seq
    );
  }

  if (extraType === 'WIDE') {
    return pick(
      [
        `Wide ball from ${bowler}, drifting outside the tramline. ${extras} extra added.`,
        `Too wide from ${bowler} and the umpire stretches the arms. ${extras} extra run${extras > 1 ? 's' : ''}.`,
      ],
      seq
    );
  }

  if (extraType === 'NO_BALL') {
    return pick(
      [
        `No-ball! ${bowler} oversteps — ${ball.totalRuns} run${ball.totalRuns === 1 ? '' : 's'} added to the total.`,
        `Siren sounds! Overstepping no-ball from ${bowler}. Free hit momentum with ${batter}.`,
      ],
      seq
    );
  }

  if (extraType === 'BYE') {
    return `${extras} bye${extras > 1 ? 's' : ''} sneak past the keeper off ${bowler}'s delivery.`;
  }

  if (extraType === 'LEG_BYE') {
    return `Off the pads of ${batter}, they pinch ${extras} leg bye${extras > 1 ? 's' : ''} against ${bowler}.`;
  }

  if (runs === 6) {
    return pick(
      [
        `MAXIMUM! ${batter} launches ${bowler} deep into the stands for six!`,
        `SIX! Clean strike from ${batter}, sending ${bowler} way over the boundary rope!`,
        `HUGE SIX! ${batter} picks the length early and dispatches ${bowler} into the crowd.`,
      ],
      seq
    );
  }

  if (runs === 4) {
    return pick(
      [
        `FOUR! Excellent shot by ${batter}, finding the gap off ${bowler} for a boundary.`,
        `CRUNCHED! ${batter} drives ${bowler} sweetly through the covers for four runs.`,
        `FOUR RUNS! Crisp timing from ${batter} beats the chasing fielder comfortably.`,
      ],
      seq
    );
  }

  if (runs === 3) {
    return `Superb placement by ${batter} off ${bowler}, hustling hard for three runs.`;
  }

  if (runs === 2) {
    return pick(
      [
        `Worked neatly into the gap by ${batter} off ${bowler} for a couple.`,
        `Good running between the wickets — ${batter} takes two off ${bowler}.`,
      ],
      seq
    );
  }

  if (runs === 1) {
    return pick(
      [
        `${batter} rotates the strike with a neat single off ${bowler}.`,
        `Soft hands from ${batter}, dabbing ${bowler} into the outfield for one.`,
        `Tapped calmly into the gap for a single to keep the board ticking.`,
      ],
      seq
    );
  }

  return pick(
    [
      `Dot ball! Tight line from ${bowler}, ${batter} defends solidly.`,
      `No run. ${bowler} keeps it disciplined and ${batter} respects the delivery.`,
      `Good length from ${bowler}, pushed straight to the fielder for a dot.`,
    ],
    seq
  );
}

export async function generateAICommentary(ball: BallRecord): Promise<string> {
  const fallback = generateDeterministicCommentary(ball);
  if (!isGeminiConfigured()) {
    return fallback;
  }

  const prompt = [
    'Write exactly ONE crisp, exciting TV-broadcast cricket commentary sentence (max 22 words) for this delivery.',
    'Use ONLY the supplied facts. Do NOT invent scores, totals, wickets fallen, speeds, stadiums, or player records.',
    `Ball: over ${ball.over}.${ball.ball} (legal: ${ball.isLegal})`,
    `Batter: ${ball.batter}`,
    `Bowler: ${ball.bowler}`,
    `Runs off bat: ${ball.runs}`,
    `Extras: ${ball.extras} (${ball.extraType || 'none'})`,
    `Wicket: ${ball.wicket}${ball.wicketType ? ` (${ball.wicketType})` : ''}${ball.dismissed ? ` - ${ball.dismissed}` : ''}`,
  ].join('\n');

  const generated = await generateWithGemini({
    systemInstruction:
      'You are Krikbuzz Live cricket commentary AI. Only narrate the exact delivery provided. Return one short sentence only, no quotes or markdown.',
    prompt,
    temperature: 0.45,
    maxOutputTokens: 60,
    timeoutMs: 4500,
  });

  if (!generated) return fallback;
  const cleaned = generated.replace(/^["'`]+|["'`]+$/g, '').split('\n')[0].trim();
  if (cleaned.length < 10 || cleaned.length > 240) {
    return fallback;
  }
  return cleaned;
}
