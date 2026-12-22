// Plain-language explanations for every way a submission can be declined.
export type SubmitErrorCode =
  | "empty" | "too_long" | "cooldown" | "duplicate" | "previously_rejected"
  | "filtered" | "invalid_token" | "edition_full" | "edition_closed" | "rate_limited" | "busy" | "bad_request" | "server_error";

export function submitErrorMessage(code: SubmitErrorCode, extra: { term?: string; max?: number } = {}): string {
  switch (code) {
    case "empty": return "Write something first. A verse can't be blank.";
    case "too_long": return `That verse is too long. Keep it under ${extra.max ?? 500} characters.`;
    case "cooldown": return "You've already written a verse recently. Come back when the timer ends.";
    case "duplicate": return "That exact verse is already in the book. Say it differently.";
    case "previously_rejected": return "The community already voted this verse out. Change it meaningfully and try again.";
    case "filtered": return extra.term
      ? `Your verse contains a word or phrase that isn't allowed here (“${extra.term}”). Edit it and try again.`
      : "Your verse contains a word or phrase that isn't allowed here. Edit it and try again.";
    case "invalid_token": return "We couldn't recognise your browser session. Refresh the page and try again.";
    case "edition_full": return "This edition has reached its target. Moderators are settling the last challenges before it is frozen.";
    case "edition_closed": return "The first edition is complete and frozen. The next edition opens soon.";
    case "rate_limited": return "Too many requests from your connection. Wait a moment and try again.";
    case "busy": return "So many people are writing right now that the queue is full. Your text is still here. Try again in a few minutes.";
    case "bad_request": return "That request wasn't understood. Refresh the page and try again.";
    default: return "Something went wrong on our side. Your verse was not lost. Try again in a moment.";
  }
}
