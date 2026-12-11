/**
 * Patch notes, newest first. Add an entry at the top with every update that players can see:
 * a new `id` makes the pop-up show again for players who hid it.
 */
export interface PatchNote { id: string; date: string; title: string; items: string[] }

export const PATCH_NOTES: PatchNote[] = [
  {
    id: '2026-12-12', date: 'December 12, 2026', title: 'Heroes in the round',
    items: [
      'Patch notes: this window now greets you when you log in. Open it again any time with the News button.',
      'Sound and Log out moved to two small icons at the right end of the gold and gems bar. Log out now asks first.',
      'Character panel: your hero stands on a lit pedestal. Hold and drag to turn them all the way round, double-click to face front.',
      'All eight heroes have a painted back view, shown when you turn them and when you walk up the map.',
      'New look: leather-textured panels with gold corners, glossier buttons, and the painted village behind the title screen.',
      'Battle: a new compact command bar with Skills, Items and Seals tabs. The battle log hides behind the Log button.',
      'Feed duplicates: feed a creature of the same species and the same or lower level to a stronger one for XP (green Feed button in Creatures).',
      'Daily rewards: collect a reward every day from a 7-day calendar. A missed day pauses it instead of resetting.',
    ],
  },
  {
    id: '2026-12-11', date: 'December 11, 2026', title: 'Guild raids and the southern areas',
    items: [
      'Guild raids: each week your guild fights two powerful bosses with unique powers. Three fights a day; everyone shares the reward.',
      'Painted art for 14 new creatures and the 6 raid bosses.',
      'A new southern area in every region, with 10 new characters and 15 new quests.',
      'Duels: challenge another tamer at the Sunmeadow Duel Grounds.',
      'World: drag the screen to look around; click your hero to bring the camera back.',
    ],
  },
];
