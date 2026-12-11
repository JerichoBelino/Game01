/** Daily login rewards: a 7-day calendar that loops. One reward per UTC day; a missed day pauses the calendar, it never resets. */
export interface DailyReward { gold?: number; gems?: number; items?: [string, number][] }

export const DAILY_REWARDS: DailyReward[] = [
  { gold: 500 },
  { items: [['potion', 3]] },
  { items: [['bond_seal', 5]] },
  { gold: 1000, items: [['ether', 2]] },
  { gems: 30 },
  { items: [['great_seal', 2]] },
  { gems: 100, items: [['prime_seal', 1]] },
];

const DAY = 86_400_000;
export const dailyDay = (now = Date.now()) => Math.floor(now / DAY);
/** When today's reward window ends (next 00:00 UTC). */
export const dailyResets = (now = Date.now()) => (dailyDay(now) + 1) * DAY;

/** Calendar state from character flags: `daily_n` rewards claimed so far, `daily_last` the UTC day of the last claim. */
export function dailyState(flags: Record<string, unknown>, now = Date.now()) {
  const claimed = Number(flags.daily_n ?? 0);
  const ready = Number(flags.daily_last ?? -1) < dailyDay(now);
  // after a claim the calendar shows that day as collected until the next day starts
  const day = ready ? claimed % 7 : (claimed - 1) % 7;
  return { claimed, ready, day, week: Math.floor((ready ? claimed : claimed - 1) / 7) };
}
