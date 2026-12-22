export type Role = "moderator" | "admin";

export const MOD_ACTIONS = [
  "approve_pending", "reject_pending", "hide", "restore", "remove", "refer_to_vote",
  "dismiss_reports", "uphold_appeal", "deny_appeal", "reverse_decision",
  "filter_save", "filter_delete", "setting_set", "feature", "unfeature", "hide_reaction", "unhide_reaction", "import_verses", "freeze_edition", "start_edition",
] as const;
export type ModAction = (typeof MOD_ACTIONS)[number];

const ADMIN_ONLY = new Set<string>(["reverse_decision", "setting_set", "freeze_edition", "start_edition", "import_verses"]);

export function isModAction(a: unknown): a is ModAction {
  return typeof a === "string" && (MOD_ACTIONS as readonly string[]).includes(a);
}
/** The database re-checks every one of these; this gives the UI and route a fast, consistent answer. */
export function canPerform(role: Role | null | undefined, action: string): boolean {
  if (!role) return false;
  if (!isModAction(action)) return false;
  return ADMIN_ONLY.has(action) ? role === "admin" : true;
}

export const REASON_LABELS: Record<string, string> = {
  spam: "Spam or repetition",
  offensive: "Offensive or abusive content",
  off_topic: "Doesn't fit the project",
  other: "Other",
};
