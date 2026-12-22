// Server-rendered POST form for one moderation action. No client JavaScript required.
export function ActionForm({
  action, target, label, back, note, danger,
}: { action: string; target: string; label: string; back: string; note?: boolean; danger?: boolean }) {
  return (
    <form method="post" action="/api/moderation/action" className="act">
      <input type="hidden" name="action" value={action} />
      <input type="hidden" name="target" value={target} />
      <input type="hidden" name="back" value={back} />
      {note && <input type="text" name="note" placeholder="note (optional)" maxLength={500} aria-label={`Note for ${label}`} />}
      <button type="submit" className={`btn small${danger ? " danger" : ""}`}>{label}</button>
    </form>
  );
}
