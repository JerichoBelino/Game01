import type { Element } from '../elements.js';

export type BountyKind = 'element_hunt' | 'battle_wins' | 'capture' | 'expedition';

export interface BountyDef {
  index: 0 | 1 | 2;
  id: string;
  kind: BountyKind;
  title: string;
  desc: string;
  need: number;
  elements?: Element[];
  rewards: {
    xp: number;
    gold: number;
    gems: number;
    items: [string, number][];
  };
}

export const BOUNTY_COUNT = 3;

/** Current UTC calendar day string (`YYYY-MM-DD`) used to rotate daily noticeboard bounties. */
export function bountyDay(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

function dayHash(day: string): number {
  let h = 2166136261;
  for (let i = 0; i < day.length; i++) {
    h ^= day.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const ELEMENT_HUNTS: { id: string; title: string; elements: Element[]; need: number; label: string }[] = [
  { id: 'hunt_fire_earth', title: 'Cinder & Crag Cull', elements: ['fire', 'earth'], need: 4, label: 'Defeat 4 Fire or Earth creatures' },
  { id: 'hunt_water_nature', title: 'Meadow & Tide Patrol', elements: ['water', 'nature'], need: 4, label: 'Defeat 4 Water or Nature creatures' },
  { id: 'hunt_wind_lightning', title: 'Gale & Spark Sweep', elements: ['wind', 'lightning'], need: 4, label: 'Defeat 4 Wind or Lightning creatures' },
  { id: 'hunt_light_dark', title: 'Twilight Accord', elements: ['light', 'dark'], need: 3, label: 'Defeat 3 Light or Dark creatures' },
];

const BOND_BOUNTIES: { id: string; kind: 'capture' | 'battle_wins'; title: string; need: number; label: string; items: [string, number][] }[] = [
  { id: 'bond_two', kind: 'capture', title: 'New Companions', need: 2, label: 'Bond with 2 wild creatures using seals', items: [['great_seal', 2]] },
  { id: 'bond_one', kind: 'capture', title: 'Field Taming', need: 1, label: 'Bond with 1 wild creature using a seal', items: [['bond_seal', 3]] },
  { id: 'win_five', kind: 'battle_wins', title: 'Road Warden', need: 5, label: 'Win 5 wild or dungeon battles', items: [['hi_potion', 2]] },
];

const EXPEDITION_BOUNTIES: { id: string; kind: 'expedition' | 'battle_wins'; title: string; need: number; label: string }[] = [
  { id: 'exp_trial', kind: 'expedition', title: 'Delver\'s Duty', need: 1, label: 'Clear 1 dungeon stage or Tower floor' },
  { id: 'exp_patrol', kind: 'battle_wins', title: 'Regional Patrol', need: 3, label: 'Win 3 wild or dungeon battles' },
];

/** Deterministic 3-bounty board for `day`, with XP & gold scaled smoothly to the tamer's level. */
export function dailyBountiesFor(day: string, charLevel = 1): [BountyDef, BountyDef, BountyDef] {
  const h = dayHash(day);
  const lv = Math.max(1, charLevel);
  const e = ELEMENT_HUNTS[h % ELEMENT_HUNTS.length];
  const b = BOND_BOUNTIES[((h >>> 4) + 1) % BOND_BOUNTIES.length];
  const x = EXPEDITION_BOUNTIES[((h >>> 9) + 1) % EXPEDITION_BOUNTIES.length];

  return [
    {
      index: 0,
      id: e.id,
      kind: 'element_hunt',
      title: e.title,
      desc: e.label,
      need: e.need,
      elements: e.elements,
      rewards: {
        xp: 45 + lv * 12,
        gold: 160 + lv * 14,
        gems: 15,
        items: [['bond_seal', 2]],
      },
    },
    {
      index: 1,
      id: b.id,
      kind: b.kind,
      title: b.title,
      desc: b.label,
      need: b.need,
      rewards: {
        xp: 55 + lv * 14,
        gold: 200 + lv * 16,
        gems: 20,
        items: b.items,
      },
    },
    {
      index: 2,
      id: x.id,
      kind: x.kind,
      title: x.title,
      desc: x.label,
      need: x.need,
      rewards: {
        xp: 65 + lv * 16,
        gold: 240 + lv * 18,
        gems: 25,
        items: [['forge_stone', 1]],
      },
    },
  ];
}
