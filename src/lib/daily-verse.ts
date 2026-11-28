export type DailyVerse = {
  reference: string;
  text: string;
};

const VERSES: readonly DailyVerse[] = [
  {
    reference: "Isaiah 41:10",
    text: "Don’t you be afraid, for I am with you. Don’t be dismayed, for I am your God. I will strengthen you. Yes, I will help you. Yes, I will uphold you with the right hand of my righteousness.",
  },
  {
    reference: "Philippians 4:6–7",
    text: "In nothing be anxious, but in everything, by prayer and petition with thanksgiving, let your requests be made known to God. And the peace of God, which surpasses all understanding, will guard your hearts and your thoughts in Christ Jesus.",
  },
  {
    reference: "Matthew 11:28",
    text: "Come to me, all you who labor and are heavily burdened, and I will give you rest.",
  },
  {
    reference: "Psalm 23:1",
    text: "Yahweh is my shepherd: I shall lack nothing.",
  },
  {
    reference: "Proverbs 3:5–6",
    text: "Trust in Yahweh with all your heart, and don’t lean on your own understanding. In all your ways acknowledge him, and he will make your paths straight.",
  },
  {
    reference: "Joshua 1:9",
    text: "Be strong and courageous. Don’t be afraid. Don’t be dismayed, for Yahweh your God is with you wherever you go.",
  },
  {
    reference: "Romans 8:28",
    text: "We know that all things work together for good for those who love God, to those who are called according to his purpose.",
  },
];

export function dailyVerseFor(date: Date): DailyVerse {
  const dayOfYear = Math.floor(
    (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) -
      Date.UTC(date.getFullYear(), 0, 0)) /
      86_400_000,
  );
  return VERSES[(dayOfYear - 1) % VERSES.length]!;
}
