import { generateWithGemini, isGeminiConfigured } from './geminiClient';

export interface ModerationResult {
  allowed: boolean;
  reason: string | null;
  source: 'local-filter' | 'gemini' | 'clean';
}

const BLOCKED_PATTERNS: Array<{ regex: RegExp; reason: string }> = [
  {
    regex: /\b(fuck|fucker|fucking|shit|bitch|asshole|bastard|dickhead|motherfucker|cunt|slut|whore|idiot|moron|stupid\s+fool|scumbag|loser\s+trash)\b/i,
    reason: 'Abusive or offensive language is not allowed in Krikbuzz Fan Chat.',
  },
  {
    regex: /\b(kill\s+you|kill\s+yourself|kys|die\s+you|hurt\s+you|beat\s+you\s+up|bomb\s+threat|shoot\s+you|murder)\b/i,
    reason: 'Threats or violent language are strictly prohibited.',
  },
  {
    regex: /\b(hate\s+all|go\s+back\s+to|terrorist|scum|vermin|subhuman|nigger|faggot|retard)\b/i,
    reason: 'Harassment and hate speech are blocked by moderation.',
  },
  {
    regex: /(https?:\/\/\S+|www\.\S+|\bbit\.ly\/|\bt\.me\/|free\s+crypto|guaranteed\s+profit|buy\s+followers|click\s+here\s+to\s+win)/i,
    reason: 'Spam links and promotional messages are not allowed.',
  },
  {
    regex: /(.)\1{9,}/i,
    reason: 'Excessive repeated characters detected as spam.',
  },
];

function checkLocalRules(text: string): ModerationResult {
  const normalized = text.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (!normalized) {
    return { allowed: false, reason: 'Message cannot be empty.', source: 'local-filter' };
  }

  for (const rule of BLOCKED_PATTERNS) {
    if (rule.regex.test(normalized)) {
      return { allowed: false, reason: rule.reason, source: 'local-filter' };
    }
  }

  // Obfuscated profanity check (e.g. f*ck, sh!t)
  const deobfuscated = normalized
    .replace(/[@4]/g, 'a')
    .replace(/[1!]/g, 'i')
    .replace(/[0]/g, 'o')
    .replace(/[$5]/g, 's')
    .replace(/[*._-]+/g, '');
  if (/\b(fuck|shit|bitch|asshole|cunt|kys)\b/i.test(deobfuscated)) {
    return {
      allowed: false,
      reason: 'Abusive or obfuscated offensive language is not allowed.',
      source: 'local-filter',
    };
  }

  return { allowed: true, reason: null, source: 'clean' };
}

export async function moderateChatMessage(text: string): Promise<ModerationResult> {
  const local = checkLocalRules(text);
  if (!local.allowed) {
    return local;
  }

  if (!isGeminiConfigured()) {
    return local;
  }

  const prompt = [
    'You are moderating a live cricket fan chat.',
    'Classify if the following message should be BLOCKED for: abuse, profanity, harassment, hate speech, threats, violence, or spam.',
    'Normal sports banter like "Come on India!", "Great shot!", "Tough over", "What a wicket!" must be ALLOWED.',
    'Respond ONLY with either: ALLOW or BLOCK: <brief reason>.',
    `Message: ${JSON.stringify(text)}`,
  ].join('\n');

  const response = await generateWithGemini({
    systemInstruction: 'Strict chat moderation classifier. Output only ALLOW or BLOCK: <reason>.',
    prompt,
    temperature: 0,
    maxOutputTokens: 32,
    timeoutMs: 3500,
  });

  if (!response) {
    return local;
  }

  const upper = response.trim().toUpperCase();
  if (upper.startsWith('BLOCK')) {
    const reason = response.includes(':')
      ? response.split(':').slice(1).join(':').trim()
      : 'Blocked by Krikbuzz AI moderation policy.';
    return {
      allowed: false,
      reason: reason || 'Blocked by Krikbuzz AI moderation policy.',
      source: 'gemini',
    };
  }

  return { allowed: true, reason: null, source: 'gemini' };
}
