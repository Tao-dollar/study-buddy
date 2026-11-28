// A gentle tip for each day of the week (index matches Date.getDay()).
export const TIPS_OF_THE_DAY: readonly string[] = [
  "Sundays are for soft starts — glance at the week ahead, then rest.",
  "New week, fresh page. Pick just one thing to finish today.",
  "Twenty focused minutes beat two distracted hours. Set a little timer.",
  "Midweek check-in: drink some water and stretch your shoulders.",
  "Future-you says thanks for every small task you clear today.",
  "Nearly the weekend — tidy your notes so Monday feels lighter.",
  "Rest is part of the plan. A short walk counts as studying, promise.",
];

export function tipOfTheDay(date: Date = new Date()): string {
  return TIPS_OF_THE_DAY[date.getDay()] ?? "Take it one gentle step at a time.";
}
