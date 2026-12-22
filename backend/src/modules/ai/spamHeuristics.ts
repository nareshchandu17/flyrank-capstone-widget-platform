import type { SpamCategory } from "./spamSchemas";

export interface HeuristicEvaluation {
  score: number;
  shouldShortCircuit: boolean;
  category: SpamCategory;
  reason: string;
}

const SHORT_CIRCUIT_THRESHOLD = 0.9;

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  "mailinator.com",
  "guerrillamail.com",
  "tempmail.com",
  "10minutemail.com",
  "yopmail.com",
  "trashmail.com",
  "sharklasers.com",
  "throwawaymail.com",
]);

const HIGH_RISK_SPAM_PATTERNS: Array<{
  regex: RegExp;
  weight: number;
  label: string;
  category: SpamCategory;
}> = [
  {
    regex: /\b(buy\s+crypto|guaranteed\s+roi|forex\s+signals|whatsapp\s+investment|free\s+bitcoin|usdt\s+mining)\b/i,
    weight: 0.65,
    label: "Crypto/investment spam keywords",
    category: "promotional",
  },
  {
    regex: /\b(seo\s+backlinks|rank\s+#1\s+on\s+google|guest\s+post\s+services|casino\s+bonus|online\s+gambling|viagra|cialis)\b/i,
    weight: 0.65,
    label: "SEO/gambling/pharma spam keywords",
    category: "promotional",
  },
  {
    regex: /\b(verify\s+your\s+wallet|seed\s+phrase|claim\s+your\s+airdrop|urgent\s+account\s+suspended)\b/i,
    weight: 0.7,
    label: "Phishing lure keywords",
    category: "phishing",
  },
];

function flattenValues(data: Record<string, unknown>): Array<{ key: string; value: string }> {
  const entries: Array<{ key: string; value: string }> = [];
  for (const [key, raw] of Object.entries(data)) {
    if (typeof raw === "string") {
      const trimmed = raw.trim();
      if (trimmed.length > 0) entries.push({ key, value: trimmed });
    } else if (typeof raw === "number" || typeof raw === "boolean") {
      entries.push({ key, value: String(raw) });
    }
  }
  return entries;
}

function looksLikeGibberishText(text: string): boolean {
  const cleaned = text
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\S+@\S+\.\S+/g, " ")
    .replace(/[^a-zA-Z\s]/g, " ")
    .trim();

  if (cleaned.length < 10) return false;

  if (/(.)\1{5,}/i.test(cleaned)) {
    return true;
  }

  const mashMatches = cleaned.match(/(asdf|qwer|zxcv|hjkl|fghj|dfgh|lkjh|poiu){2,}/gi);
  if (mashMatches && mashMatches.length > 0) {
    return true;
  }

  const tokens = cleaned.split(/\s+/).filter((t) => t.length >= 8);
  if (tokens.length === 0) return false;

  const gibberishTokens = tokens.filter((token) => {
    const hasLongConsonantRun = /[bcdfghjklmnpqrstvwxz]{7,}/i.test(token);
    const vowelCount = (token.match(/[aeiouy]/gi) ?? []).length;
    const vowelRatio = vowelCount / token.length;
    return hasLongConsonantRun || (token.length >= 12 && vowelRatio < 0.12);
  });

  return gibberishTokens.length >= 1 && gibberishTokens.length / tokens.length >= 0.5;
}

function hasDisposableEmail(entries: Array<{ key: string; value: string }>): boolean {
  for (const { value } of entries) {
    const emailMatch = value.match(/[a-zA-Z0-9._%+-]+@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
    const domain = emailMatch?.[1]?.toLowerCase();
    if (domain && DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
      return true;
    }
  }
  return false;
}

export function evaluateSpamHeuristics(data: Record<string, unknown>): HeuristicEvaluation {
  const entries = flattenValues(data);
  if (entries.length === 0) {
    return { score: 0, shouldShortCircuit: false, category: "clean", reason: "No text signals" };
  }

  let score = 0;
  let primaryCategory: SpamCategory = "clean";
  const reasons: string[] = [];

  const combinedText = entries.map((e) => e.value).join("\n");

  const urlMatches = combinedText.match(/(?:https?:\/\/|www\.|t\.me\/|wa\.me\/|bit\.ly\/)/gi) ?? [];
  if (urlMatches.length >= 3) {
    score += 0.6;
    primaryCategory = "promotional";
    reasons.push(`Excessive links (${urlMatches.length})`);
  } else if (urlMatches.length >= 1) {
    score += 0.2;
  }

  for (const rule of HIGH_RISK_SPAM_PATTERNS) {
    if (rule.regex.test(combinedText)) {
      score += rule.weight;
      primaryCategory = rule.category;
      reasons.push(rule.label);
    }
  }

  const nonEmailText = entries
    .filter((e) => !e.key.toLowerCase().includes("email") && !e.value.includes("@"))
    .map((e) => e.value)
    .join(" ");

  if (looksLikeGibberishText(nonEmailText)) {
    score += 0.92;
    primaryCategory = "gibberish";
    reasons.push("Keyboard-mash or nonsensical text detected");
  }

  if (hasDisposableEmail(entries)) {
    score += 0.45;
    if (primaryCategory === "clean") primaryCategory = "bot_abuse";
    reasons.push("Disposable email domain");
  }

  const clampedScore = Math.min(0.99, Number(score.toFixed(2)));
  const shouldShortCircuit = clampedScore >= SHORT_CIRCUIT_THRESHOLD;

  return {
    score: clampedScore,
    shouldShortCircuit,
    category: shouldShortCircuit ? primaryCategory : "clean",
    reason:
      reasons.length > 0
        ? `Heuristic: ${reasons.slice(0, 2).join("; ")}`.slice(0, 160)
        : "Passed deterministic checks",
  };
}
