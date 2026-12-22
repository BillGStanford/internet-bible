// Pure mirror of the voting rules enforced in SQL by evaluate_challenge().
// It exists so the rules are executable documentation and can be unit tested without a database.
export type VoteRules = { minVotes: number; minHours: number; thresholdPct: number; maxDays: number };
export const DEFAULT_RULES: VoteRules = { minVotes: 20, minHours: 72, thresholdPct: 60, maxDays: 30 };
export type Decision = "keep" | "remove" | "inconclusive" | null;

export function decide(keep: number, remove: number, hoursOpen: number, rules: VoteRules = DEFAULT_RULES): Decision {
  const total = keep + remove;
  if (total >= rules.minVotes && hoursOpen >= rules.minHours) {
    if (remove * 100 > rules.thresholdPct * total) return "remove";
    if (keep * 100 > rules.thresholdPct * total) return "keep";
  }
  if (hoursOpen >= rules.maxDays * 24) return "inconclusive";
  return null;
}
