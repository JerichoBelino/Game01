/**
 * Grand Tavern & Guildhall Interior ('tavern_hall'):
 * A warm, enterable indoor hub accessible from any Grand Tavern ('1') in any of the 5 regions.
 * Players from across the world meet here to heal, grab tavern supplies, check Daily Bounties,
 * access their Storage Vault, form Parties, and launch Co-Op Party Raids!
 */
import type { MapDef } from './types.js';

const RAW = [
  'TTTTTTTTTTTTTTTTTTTTTTTT', // 0
  'T======================T', // 1
  'T==R================R==T', // 2
  'T====,,,,,,,,,,,,,,====T', // 3
  'T===,b====n====j===,===T', // 4  b=Innkeeper Brina, n=Bounty Master Gorr, j=Vault Keeper Talia
  'T===,==============,===T', // 5
  'T===,===,,,,,,,,===,===T', // 6
  'T===,===,==^===,===,===T', // 7  ^=Crackling Tavern Hearth
  'T===,===,======,===,===T', // 8
  'T==S,===,===v==,===,S==T', // 9  v=Raid Captain Veyra (Co-Op Party Raids)
  'T===,===,======,===,===T', // 10
  'T===,===,,,,,,,,===,===T', // 11
  'T===,==============,===T', // 12
  'T====,,,,,,==,,,,,,====T', // 13
  'T==R=======,,=======R==T', // 14
  'T==========,,==========T', // 15
  'TTTTTTTTTTT,,TTTTTTTTTTT', // 16 (11,16) & (12,16) -> Exit back outside
  'TTTTTTTTTTTTTTTTTTTTTTTT', // 17
];

const W = Math.max(...RAW.map((r) => r.length));
const tiles = RAW.map((r) => r.padEnd(W, 'T'));

export const TAVERN_HALL: MapDef = {
  id: 'tavern_hall',
  name: 'Grand Tavern & Guildhall',
  desc: 'A warm timber tavern hall where tamers from every region gather to rest, trade, form parties, and launch Co-Op Party Raids.',
  minLevel: 1,
  tiles,
  width: W,
  height: tiles.length,
  spawn: { x: 11, y: 14 },
  solid: 'TR^Sbnjv',
  zones: {},
  npcs: [
    {
      id: 'brina', char: 'b', name: 'Innkeeper Brina', role: 'quartermaster', shop: 'bram',
      lines: [
        'Innkeeper Brina: Pull up a stool by the fire! Have a warm stew and stock up on Draughts and Bond Seals.',
      ],
    },
    {
      id: 'gorr', char: 'n', name: 'Bounty Master Gorr', role: 'villager',
      lines: [
        'Bounty Master Gorr: Fresh daily tamer contracts are pinned right on the Tavern Board!',
      ],
    },
    {
      id: 'talia', char: 'j', name: 'Vault Keeper Talia', role: 'villager',
      lines: [
        'Vault Keeper Talia: Your personal Royal Storage Vault is safe under our roof. Let me open it for you.',
      ],
    },
    {
      id: 'veyra', char: 'v', name: 'Raid Captain Veyra', role: 'villager',
      lines: [
        'Raid Captain Veyra: Gather a Party of up to 3 tamers — or test your mettle solo — in our Co-Op Party Raids!',
      ],
    },
  ],
  signs: {
    '3,9': ['Grand Tavern & Guildhall: Talk to Innkeeper Brina (Shop), Bounty Master Gorr (Daily Bounties), Vault Keeper Talia (Storage Vault), or Raid Captain Veyra (Co-Op Party Raids).'],
    '20,9': ['Co-Op Tip: Invite friends to your Party (+25% bonus rewards per party ally!) and fight the same Co-Op Raid Boss together!'],
  },
  areas: [
    { name: 'Grand Tavern & Guildhall', x0: 0, y0: 0, x1: W - 1, y1: tiles.length - 1 },
  ],
  warps: {
    '11,16': { map: 'sunmeadow', x: 9, y: 3, facing: 'down', label: 'Step Outside' },
    '12,16': { map: 'sunmeadow', x: 9, y: 3, facing: 'down', label: 'Step Outside' },
  },
  theme: 'meadow',
};
