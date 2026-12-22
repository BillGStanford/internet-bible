// A new writing prompt each UTC day. Optional: readers can always write anything the rules allow.
export const PROMPTS = [
  "Write a commandment for the group chat.", "What should people 100 years from now remember?", "Describe humanity in one sentence.",
  "Write a warning about Mondays.", "What did the first person to use the internet see?", "Give advice you learned the hard way.",
  "Write the law of the shared fridge.", "What does freedom mean to you?", "Foretell the fate of your phone battery.",
  "Write about someone who was kind for no reason.", "What plague would be sent upon slow Wi-Fi?", "Bless something small that deserves it.",
  "Write about home.", "What is the oldest lie told in an email?", "Tell of a great journey to the kitchen.",
  "What would you say to your younger self?", "Write a parable about a meeting.", "Name something worth forgiving.",
  "Describe the end of the world, calmly.", "What did your grandmother know that the internet does not?", "Write the first rule of friendship.",
];
export function promptFor(date = new Date()): string {
  return PROMPTS[Math.floor(date.getTime() / 86_400_000) % PROMPTS.length];
}
