import { eq, sql } from 'drizzle-orm';
import { applyXp, areaName, BOSSES, BOSS_CORE, canStepGrid, creatureStats, DIR_DELTA, DUNGEONS, findChar, getMap, isSolid, MAPS, maxLevelFor, parseRun, randomSeed, Rng, tileAt, getSpecies, type Dir, type MapDef } from '@wildbond/shared';
import type { Db, Tx } from '../../db/client.js';
import { characterStats as statsT, characters, creatureInstances } from '../../db/schema.js';
import { HttpError } from '../../middleware/errors.js';
import { addItem, changeCurrency, inventoryCounts } from '../economy/service.js';
import { healAllCreatures, teamOf } from '../creatures/service.js';
import { healCharacter, lockCharacter, type CharacterRow } from '../characters/service.js';
import { battleView, startBossBattle, startWildBattle } from '../battles/service.js';
import { npcQuestTalk, questEvents, type QuestOffer, type QuestUpdate } from '../quests/service.js';
import { activeBattleGuard } from './guards.js';

export type { Dir };

/** Minimum time between steps, per character (server-side speed check, accommodates up to 1.5x mount speed). */
const MIN_STEP_MS = 55;
const lastStep = new Map<string, number>();
/** Remembers which outdoor region & doorstep a tamer stepped into the Grand Tavern from. */
const tavernReturn = new Map<string, { mapId: string; x: number; y: number }>();

/** Static view of one map for the client. */
export function mapView(m: MapDef) {
  return {
    id: m.id, name: m.name, desc: m.desc ?? '', minLevel: m.minLevel ?? 1, width: m.width, height: m.height, tiles: m.tiles, spawn: m.spawn, solid: m.solid, theme: m.theme,
    npcs: m.npcs.map((n) => ({ id: n.id, char: n.char, name: n.name, role: n.role, bossId: n.bossId, dungeonId: n.dungeonId, ...(findChar(m, n.char) ?? { x: -1, y: -1 }) })),
    zones: Object.fromEntries(Object.entries(m.zones).map(([k, z]) => [k, { name: z.name, minLevel: z.minLevel, maxLevel: z.maxLevel, species: [...new Set(z.table.map(([id]) => id))] }])),
    areas: m.areas,
    duel: m.duel,
    warps: m.warps,
    waystone: m.waystone,
  };
}
export const allMapViews = () => Object.fromEntries(Object.values(MAPS).map((m) => [m.id, mapView(m)]));

const waystoneFlag = (mapId: string) => `ws_${mapId}`;

export async function step(db: Db, characterId: string, dir: Dir, testing = false) {
  const now = Date.now();
  if (!testing && now - (lastStep.get(characterId) ?? 0) < MIN_STEP_MS) throw new HttpError(429, 'Slow down', 'too_fast');
  lastStep.set(characterId, now);
  return db.transaction(async (tx) => {
    const c = await lockCharacter(tx, characterId);
    await activeBattleGuard(tx, characterId);
    const map = getMap(c.mapId);
    const run = parseRun(c.flags.dun);
    if (run) return { x: c.x, y: c.y, facing: c.facing as typeof dir, moved: false, area: areaName(map, c.x, c.y), lines: [`You are still inside ${DUNGEONS[run.id].name}. Go on to the next stage or leave the dungeon first.`], dungeon: run.id };
    const [dx, dy] = DIR_DELTA[dir];
    const nx = c.x + dx, ny = c.y + dy;
    if (!canStepGrid(map.width, map.height, (x, y) => isSolid(map, x, y), c.x, c.y, dir)) {
      await tx.update(characters).set({ facing: dir }).where(eq(characters.id, c.id));
      return { x: c.x, y: c.y, facing: dir, moved: false, area: areaName(map, c.x, c.y) };
    }

    // roads to other maps
    const warp = map.warps[`${nx},${ny}`];
    if (warp) {
      if (warp.minLevel && c.level < warp.minLevel) {
        await tx.update(characters).set({ facing: dir }).where(eq(characters.id, c.id));
        return { x: c.x, y: c.y, facing: dir, moved: false, area: areaName(map, c.x, c.y), lines: [`The road ahead is rough. Tamers below level ${warp.minLevel} are turned back.`] };
      }
      let destMapId = warp.map;
      let destX = warp.x;
      let destY = warp.y;
      if (map.id === 'tavern_hall') {
        const ret = tavernReturn.get(c.id);
        if (ret && MAPS[ret.mapId]) {
          destMapId = ret.mapId;
          destX = ret.x;
          destY = ret.y;
        }
      }
      const to = getMap(destMapId);
      await tx.update(characters).set({ mapId: to.id, x: destX, y: destY, facing: warp.facing, stepsSinceEncounter: 0 }).where(eq(characters.id, c.id));
      const quests = await questEvents(tx, c.id, [{ kind: 'reach', map: to.id }]);
      return { x: destX, y: destY, facing: warp.facing, moved: true, area: areaName(to, destX, destY), warp: to.id, quests };
    }

    const tile = tileAt(map, nx, ny);
    const steps = c.stepsSinceEncounter + 1;
    await tx.update(characters).set({ x: nx, y: ny, facing: dir, stepsSinceEncounter: steps }).where(eq(characters.id, c.id));
    await tx.update(statsT).set({ stepsTaken: sql`${statsT.stepsTaken} + 1` }).where(eq(statsT.characterId, c.id));
    const base = { x: nx, y: ny, facing: dir, moved: true, area: areaName(map, nx, ny) };

    if (tile === 'H') {
      await healAllCreatures(tx, c.id);
      await healCharacter(tx, c);
      return { ...base, lines: ['The spring\'s cool water restores you and your whole team.'], refresh: true };
    }
    const zone = map.zones[tile];
    if (zone && steps >= 3) {
      const rng = new Rng(randomSeed());
      if (rng.chance(zone.rate * 0.55)) {
        const b = await startWildBattle(tx, { ...c, x: nx, y: ny }, zone, rng);
        if (b) {
          await tx.update(characters).set({ stepsSinceEncounter: 0 }).where(eq(characters.id, c.id));
          return { ...base, battle: battleView(b) };
        }
      }
    }
    return base;
  });
}

/**
 * Starts a wild battle with a visible roaming wild creature near `(x, y)`.
 * Server validates the tamer is within 2 tiles of `(x, y)`, that `(x, y)` (or an adjacent tile) is an encounter
 * zone on their current map, and that `speciesId` (if supplied) actually belongs to that zone's table.
 */
export async function roamingEncounter(db: Db, characterId: string, x: number, y: number, speciesId?: string) {
  return db.transaction(async (tx) => {
    const c = await lockCharacter(tx, characterId);
    await activeBattleGuard(tx, characterId);
    const run = parseRun(c.flags.dun);
    if (run) throw new HttpError(409, `You are still inside ${DUNGEONS[run.id].name}.`);
    if (Math.max(Math.abs(c.x - x), Math.abs(c.y - y)) > 2) throw new HttpError(400, 'Move closer to engage that creature');
    const map = getMap(c.mapId);
    let zone = map.zones[tileAt(map, x, y)];
    if (!zone) {
      // allow a roaming sprite that stepped 1 tile across the edge of its habitat
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const z = map.zones[tileAt(map, x + dx, y + dy)];
        if (z) { zone = z; break; }
      }
    }
    if (!zone) throw new HttpError(400, 'No wild creatures roam there');
    const rng = new Rng(randomSeed());
    const b = await startWildBattle(tx, c, zone, rng, speciesId);
    if (!b) throw new HttpError(409, 'Your team is too tired to fight. Rest at the spring first.');
    await tx.update(characters).set({ stepsSinceEncounter: 0 }).where(eq(characters.id, c.id));
    return battleView(b);
  });
}

/** Moves between activated waystones. The character must be standing next to one. */
export async function travel(db: Db, characterId: string, to: string) {
  return db.transaction(async (tx) => {
    const c = await lockCharacter(tx, characterId);
    await activeBattleGuard(tx, characterId);
    const here = getMap(c.mapId).waystone;
    if (!here || Math.abs(here.x - c.x) + Math.abs(here.y - c.y) !== 1) throw new HttpError(409, 'Stand next to a waystone to travel');
    const dest = MAPS[to];
    if (!dest?.waystone) throw new HttpError(404, 'Unknown waystone');
    if (!c.flags[waystoneFlag(to)]) throw new HttpError(409, 'You haven\'t attuned to that waystone yet');
    const { x, y } = landingNear(dest, dest.waystone.x, dest.waystone.y);
    await tx.update(characters).set({ mapId: dest.id, x, y, facing: 'up', stepsSinceEncounter: 0 }).where(eq(characters.id, c.id));
    const quests = await questEvents(tx, c.id, [{ kind: 'reach', map: dest.id }]);
    return { mapId: dest.id, x, y, quests };
  });
}

function landingNear(m: MapDef, x: number, y: number) {
  for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) if (!isSolid(m, x + dx, y + dy) && !m.warps[`${x + dx},${y + dy}`]) return { x: x + dx, y: y + dy };
  return m.spawn;
}

/** Warps a tamer inside the shared Grand Tavern & Guildhall interior, saving their outdoor return spot. */
export async function enterTavern(db: Db, characterId: string) {
  return db.transaction(async (tx) => {
    const c = await lockCharacter(tx, characterId);
    await activeBattleGuard(tx, characterId);
    const dest = getMap('tavern_hall');
    if (c.mapId !== 'tavern_hall') tavernReturn.set(c.id, { mapId: c.mapId, x: c.x, y: c.y });
    const flags = c.flags.mount_on ? { ...c.flags, mount_on: 0 } : c.flags;
    await tx.update(characters).set({ mapId: dest.id, x: dest.spawn.x, y: dest.spawn.y, facing: 'up', stepsSinceEncounter: 0, flags }).where(eq(characters.id, c.id));
    return { mapId: dest.id, x: dest.spawn.x, y: dest.spawn.y };
  });
}

export interface InteractResult {
  npc?: string;
  lines: string[];
  open?: 'evolution' | 'travel' | 'shop' | 'forge' | 'dungeon' | 'bank' | 'formation' | 'tavern' | 'coop' | 'bounties';
  shopId?: string;
  dungeonId?: string;
  refresh?: boolean;
  battle?: ReturnType<typeof battleView>;
  offer?: QuestOffer;
  quests?: QuestUpdate[];
  waystones?: { map: string; name: string; here: boolean }[];
}

const todayKey = () => new Date().toISOString().slice(0, 10);

async function grantTeamXp(tx: Tx, ownerId: string, xp: number) {
  const team = await teamOf(tx, ownerId, true);
  let leveled = 0;
  for (const p of team) {
    const r = applyXp(p.level, p.xp, xp, maxLevelFor(p.speciesId));
    if (r.gained) leveled += r.gained;
    const maxHp = creatureStats(p.speciesId, r.level, p.ivs, p.awakening).hp;
    await tx.update(creatureInstances).set({ level: r.level, xp: r.xp, hp: maxHp, updatedAt: sql`now()` }).where(eq(creatureInstances.id, p.id));
  }
  return { count: team.length, leveled };
}

async function grantHeroXp(tx: Tx, c: CharacterRow, xp: number) {
  const r = applyXp(c.level, c.xp, xp, 60);
  await tx.update(characters).set({ level: r.level, xp: r.xp }).where(eq(characters.id, c.id));
  return r;
}

export async function interact(db: Db, characterId: string, x: number, y: number): Promise<InteractResult> {
  return db.transaction(async (tx) => {
    const c = await lockCharacter(tx, characterId);
    await activeBattleGuard(tx, characterId);
    if (Math.max(Math.abs(c.x - x), Math.abs(c.y - y)) !== 1) throw new HttpError(400, 'Too far away');
    const map = getMap(c.mapId);
    const t = tileAt(map, x, y);
    const npc = map.npcs.find((n) => n.char === t);
    if (t === 'S') return { lines: map.signs[`${x},${y}`] ?? ['The sign is too weathered to read.'] };
    if (t === 'w') return { lines: [map.theme === 'coast' ? 'Waves roll in and out. Salt spray stings your eyes.' : map.theme === 'sanctum' ? 'Starlight shimmers across the dark astral pool.' : 'The water is clear and cold. Something small darts away.'] };
    if (t === 'm') return { lines: ['Heat shimmers above the magma fissure. Better not step too close.'] };
    if (t === 'R') return { lines: ['Ancient carved stone, worn smooth by centuries of wind.'] };
    if (t === 'B') return { lines: [map.theme === 'coast' ? 'A fisher\'s cottage. Nets hang drying by the door.' : map.theme === 'volcanic' ? 'A stout basalt outpost lodge.' : map.theme === 'sanctum' ? 'A quiet starlit sanctum hall.' : 'A cosy cottage. Smells like fresh bread.'] };
    if (t === '1') {
      await healAllCreatures(tx, c.id);
      await healCharacter(tx, c);
      const fk = `bld_tavern_${todayKey()}`;
      if (!c.flags[fk]) {
        const goldAmt = 200 + c.level * 25;
        const teamXp = 150 + c.level * 25;
        const ref = { kind: 'building_daily', refType: 'tavern', refId: fk };
        await tx.update(characters).set({ flags: { ...c.flags, [fk]: true } }).where(eq(characters.id, c.id));
        await changeCurrency(tx, c.id, 'gold', goldAmt, ref);
        await addItem(tx, c.id, 'potion', 2, ref);
        const tr = await grantTeamXp(tx, c.id, teamXp);
        return {
          npc: 'Grand Tavern & Guildhall',
          lines: [
            'Welcome to the Grand Tavern! Your hero and creature team are fully restored.',
            `Daily Tavern Feast claimed: +${goldAmt} Gold, 2 Healing Draughts, and +${teamXp} XP for your team${tr.leveled ? ` (${tr.leveled} level up!)` : ''}!`,
          ],
          open: 'tavern',
          refresh: true,
        };
      }
      return {
        npc: 'Grand Tavern & Guildhall',
        lines: ['You rest by the warm hearth. Your hero and creature team are fully restored! Stepping inside the Grand Tavern Hall...'],
        open: 'tavern',
        refresh: true,
      };
    }
    if (t === '2') {
      const fk = `bld_forge_${todayKey()}`;
      if (!c.flags[fk]) {
        const stones = c.level >= 20 ? 2 : 1;
        const ref = { kind: 'building_daily', refType: 'forge_hall', refId: fk };
        await tx.update(characters).set({ flags: { ...c.flags, [fk]: true } }).where(eq(characters.id, c.id));
        await addItem(tx, c.id, 'forge_stone', stones, ref);
        await addItem(tx, c.id, 'stone_chip', 2, ref);
        return {
          npc: 'Blacksmith Forge Hall',
          lines: [`The master smith hands you daily supplies: ${stones} Forge Stone${stones > 1 ? 's' : ''} and 2 Stone Chips! Opening the Forge.`],
          open: 'forge', shopId: 'hale', refresh: true,
        };
      }
      return {
        npc: 'Blacksmith Forge Hall',
        lines: ['The anvil rings hot and ready. Craft new gear or enhance your equipment here!'],
        open: 'forge', shopId: 'hale',
      };
    }
    if (t === '3') {
      await healAllCreatures(tx, c.id);
      await healCharacter(tx, c);
      const fk = `bld_observatory_${todayKey()}`;
      if (!c.flags[fk]) {
        const xpAmt = 200 + c.level * 40;
        const gemsAmt = 8;
        const ref = { kind: 'building_daily', refType: 'observatory', refId: fk };
        await tx.update(characters).set({ flags: { ...c.flags, [fk]: true } }).where(eq(characters.id, c.id));
        const hr = await grantHeroXp(tx, c, xpAmt);
        await changeCurrency(tx, c.id, 'gems', gemsAmt, ref);
        await addItem(tx, c.id, 'ether', 1, ref);
        return {
          npc: 'Wizard Observatory',
          lines: [
            'Starlight fills the observatory dome, restoring your team\'s HP and MP.',
            `Daily Arcane Insight claimed: +${xpAmt} Hero XP${hr.gained ? ` (Level ${hr.level}!)` : ''}, +${gemsAmt} Gems, and 1 Mana Tonic!`,
          ],
          refresh: true,
        };
      }
      return {
        npc: 'Wizard Observatory',
        lines: ['The brass astrolabes hum softly, restoring your HP and MP. Return tomorrow for another Arcane Insight blessing!'],
        refresh: true,
      };
    }
    if (t === '4') {
      const ws = waystoneFlag(map.id);
      const newlyAttuned = !!map.waystone && !c.flags[ws];
      const fk = `bld_watchtower_${todayKey()}`;
      const claimedNow = !c.flags[fk];
      const nextFlags = { ...c.flags, ...(newlyAttuned ? { [ws]: true } : {}), ...(claimedNow ? { [fk]: true } : {}) };
      if (newlyAttuned || claimedNow) await tx.update(characters).set({ flags: nextFlags }).where(eq(characters.id, c.id));
      const lines: string[] = [];
      if (newlyAttuned) lines.push(`From the lookout spire, you attune to ${map.name}'s Waystone for fast travel!`);
      if (claimedNow) {
        const goldAmt = 150 + c.level * 20;
        const sealId = c.level >= 15 ? 'great_seal' : 'bond_seal';
        const sealQty = c.level >= 15 ? 1 : 2;
        const ref = { kind: 'building_daily', refType: 'watchtower', refId: fk };
        await changeCurrency(tx, c.id, 'gold', goldAmt, ref);
        await addItem(tx, c.id, sealId, sealQty, ref);
        lines.push(`Daily Scout Stipend claimed: +${goldAmt} Gold and ${sealQty} ${sealId === 'great_seal' ? 'Great Seal' : 'Bond Seals'}!`);
      } else if (!newlyAttuned) {
        lines.push(map.theme === 'coast'
          ? 'The Grand Harbor Lighthouse shines over Wreckers\' Reef. Return tomorrow for your next Scout Stipend.'
          : 'The Watchtower scouts salute you. Return tomorrow for your next Scout Stipend.');
      }
      return { npc: map.theme === 'coast' ? 'Grand Harbor Lighthouse' : 'Stone Watchtower', lines, refresh: newlyAttuned || claimedNow };
    }
    if (t === '5') {
      const fk = `bld_market_${todayKey()}`;
      if (!c.flags[fk]) {
        const ref = { kind: 'building_daily', refType: 'market_pavilion', refId: fk };
        await tx.update(characters).set({ flags: { ...c.flags, [fk]: true } }).where(eq(characters.id, c.id));
        await addItem(tx, c.id, 'potion', 2, ref);
        await addItem(tx, c.id, 'ether', 1, ref);
        await addItem(tx, c.id, 'bond_seal', 1, ref);
        return {
          npc: 'Market Pavilion',
          lines: ['Daily Merchant Sample claimed: 2 Healing Draughts, 1 Mana Tonic, and 1 Bond Seal! Browse our frontier stalls below.'],
          open: 'shop', shopId: 'bram', refresh: true,
        };
      }
      return {
        npc: 'Market Pavilion',
        lines: ['Welcome to the Market Pavilion! Stock up on seals and potions or sell spare loot right here.'],
        open: 'shop', shopId: 'bram',
      };
    }
    if (t === '6') {
      const fk = `bld_bank_${todayKey()}`;
      if (!c.flags[fk]) {
        const dividend = 180 + c.level * 20;
        const ref = { kind: 'building_daily', refType: 'royal_bank', refId: fk };
        await tx.update(characters).set({ flags: { ...c.flags, [fk]: true } }).where(eq(characters.id, c.id));
        await changeCurrency(tx, c.id, 'gold', dividend, ref);
        return {
          npc: 'Royal Tamer Bank & Vault',
          lines: [`Daily Vault Dividend paid: +${dividend} Gold! Opening your personal Storage Vault.`],
          open: 'bank', refresh: true,
        };
      }
      return {
        npc: 'Royal Tamer Bank & Vault',
        lines: ['Opening your personal Storage Vault. Safely store items and gear across all regions!'],
        open: 'bank',
      };
    }
    if (t === '7') {
      const fk = `bld_dojo_${todayKey()}`;
      if (!c.flags[fk]) {
        const xpAmt = 350 + c.level * 55;
        await tx.update(characters).set({ flags: { ...c.flags, [fk]: true } }).where(eq(characters.id, c.id));
        const tr = await grantTeamXp(tx, c.id, xpAmt);
        return {
          npc: 'Tamer Training Dojo',
          lines: [`Daily Sparring Session complete! All ${tr.count} team creatures gained +${xpAmt} XP${tr.leveled ? ` (${tr.leveled} level up!)` : ''} and recovered full HP!`],
          open: 'formation', refresh: true,
        };
      }
      return {
        npc: 'Tamer Training Dojo',
        lines: ['The sparring mats are open. Adjust your battle formation or come back tomorrow for another daily XP training session!'],
        open: 'formation',
      };
    }
    if (t === '^') {
      await healAllCreatures(tx, c.id);
      await healCharacter(tx, c);
      return { lines: ['You rest beside the crackling frontier campfire. Your hero and creature team are fully restored!'], refresh: true };
    }
    if (t === '*') {
      await healAllCreatures(tx, c.id);
      await healCharacter(tx, c);
      const lore: Record<string, string> = {
        meadow: 'The Emerald Blessing Shrine hums with warm sunlight. Your team\'s HP and MP are fully restored!',
        coast: 'The Tide-Caller Shrine shimmers with cool sea mist. Your team\'s HP and MP are fully restored!',
        volcanic: 'The Ember Blessing Shrine radiates steady warmth. Your team\'s HP and MP are fully restored!',
        highland: 'The Sky-Crest Shrine sings in the alpine wind. Your team\'s HP and MP are fully restored!',
        sanctum: 'The Starlight Blessing Shrine bathes your team in silver light. HP and MP are fully restored!',
      };
      return { lines: [lore[map.theme] ?? 'The ancient Blessing Shrine restores your entire team to full health!'], refresh: true };
    }
    if (t === '$') {
      const flagKey = `chest_${map.id}_${x}_${y}`;
      if (c.flags[flagKey]) return { lines: ['The treasure chest is empty. You already claimed its hoard.'] };
      const tier = Math.max(1, Math.floor((map.minLevel ?? 1) / 8) + 1);
      const goldAmt = 180 * tier;
      const gemAmt = 15 + tier * 10;
      const bonusItem = tier >= 4 ? 'prime_seal' : tier >= 2 ? 'great_seal' : 'bond_seal';
      const ref = { kind: 'treasure_chest', refType: 'chest', refId: flagKey };
      const flags = { ...c.flags, [flagKey]: true };
      await tx.update(characters).set({ flags }).where(eq(characters.id, c.id));
      await changeCurrency(tx, c.id, 'gold', goldAmt, ref);
      await changeCurrency(tx, c.id, 'gems', gemAmt, ref);
      await addItem(tx, c.id, bonusItem, 2, ref);
      await addItem(tx, c.id, 'forge_stone', 1, ref);
      const itemLabel = bonusItem === 'prime_seal' ? '2 Prime Seals' : bonusItem === 'great_seal' ? '2 Great Seals' : '2 Bond Seals';
      return { lines: [`Treasure discovered! You found ${goldAmt} gold, ${gemAmt} gems, ${itemLabel}, and 1 Forge Stone!`], refresh: true };
    }
    if (t === 'P') return { lines: ['A tall palm sways in the sea breeze.'] };
    if (t === 'O' && map.waystone) return waystone(tx, c, map);
    if (!npc) return { lines: [] };

    // quest business first: talking can finish objectives, then hand-ins and offers
    const quests = await questEvents(tx, c.id, [{ kind: 'talk', npc: npc.id }]);
    const fresh = quests.length ? await lockCharacter(tx, characterId) : c;
    const q = await npcQuestTalk(tx, fresh, npc.id);
    if (q && (q.turnedIn || (q.offer && (npc.role === 'elder' || npc.role === 'villager')))) {
      return { npc: npc.name, lines: q.lines, offer: q.offer, refresh: q.refresh, quests };
    }
    const role = await npcRole(tx, fresh, npc, q?.reminder);
    return { ...role, offer: q?.offer, lines: [...(q?.offer ? q.lines : []), ...role.lines], quests };
  });
}

async function waystone(tx: Tx, c: CharacterRow, map: MapDef): Promise<InteractResult> {
  const flag = waystoneFlag(map.id);
  const first = !c.flags[flag];
  const flags = { ...c.flags, [flag]: true };
  if (first) await tx.update(characters).set({ flags }).where(eq(characters.id, c.id));
  const waystones = Object.values(MAPS).filter((m) => m.waystone && flags[waystoneFlag(m.id)]).map((m) => ({ map: m.id, name: m.waystone!.name, here: m.id === map.id }));
  return {
    lines: first ? ['The waystone hums as you touch it. You are now attuned to it.', 'Touch any attuned waystone to travel between them.'] : [],
    open: 'travel', waystones, refresh: first,
  };
}

async function npcRole(tx: Tx, c: CharacterRow, npc: MapDef['npcs'][number], reminder?: string[]): Promise<InteractResult> {
  if (npc.id === 'veyra') return { npc: npc.name, lines: npc.lines ?? [], open: 'coop' };
  if (npc.id === 'gorr') return { npc: npc.name, lines: npc.lines ?? [], open: 'bounties' };
  if (npc.id === 'talia') return { npc: npc.name, lines: npc.lines ?? [], open: 'bank' };
  if (npc.role === 'villager') return { npc: npc.name, lines: reminder?.length ? reminder : npc.lines ?? [], ...(npc.shop ? { open: 'shop' as const, shopId: npc.shop } : {}) };
  if (npc.role === 'dungeon' && npc.dungeonId) {
    const d = DUNGEONS[npc.dungeonId];
    return { npc: npc.name, lines: [d.desc], open: 'dungeon', dungeonId: d.id };
  }
  if (npc.role === 'smith') {
    return {
      npc: npc.name, open: 'forge', shopId: npc.shop,
      lines: reminder?.length ? reminder : [`${npc.name}: Bring me shards, pearls and plumes from the creatures you beat, and I'll forge them into something useful.`, `${npc.name}: Forge Stones will hone your gear. The first few hits never fail.`],
    };
  }
  if (npc.role === 'evolution') {
    const team = await teamOf(tx, c.id);
    const ready = team.filter((p) => {
      const e = getSpecies(p.speciesId).evolvesTo;
      return e && p.level >= e.level;
    });
    return {
      npc: npc.name,
      lines: ready.length
        ? [`${npc.name}: I sense change in ${ready.map((r) => r.nickname || getSpecies(r.speciesId).name).join(' and ')}. Shall we evolve or awaken your companions?`]
        : [`${npc.name}: Creatures evolve when they reach the right level, or awaken through Ember Cores and kindred bonds.`],
      open: 'evolution',
    };
  }
  if (npc.role === 'quartermaster') {
    const inv = await inventoryCounts(tx, c.id, true);
    const seals = Math.max(0, 5 - (inv.bond_seal ?? 0));
    const potions = Math.max(0, 3 - (inv.potion ?? 0));
    const ref = { kind: 'npc_grant', refType: 'npc', refId: npc.id };
    if (seals) await addItem(tx, c.id, 'bond_seal', seals, ref);
    if (potions) await addItem(tx, c.id, 'potion', potions, ref);
    return {
      npc: npc.name,
      lines: seals || potions
        ? [`Quartermaster Bram: Running low? Here${seals ? `, ${seals} Bond Seal${seals > 1 ? 's' : ''}` : ''}${potions ? `${seals ? ' and' : ','} ${potions} Healing Draught${potions > 1 ? 's' : ''}` : ''}.`, 'Quartermaster Bram: Village supplies keep you at 5 seals and 3 draughts. Need more? Have a look at my shelves.']
        : [...(reminder ?? []), 'Quartermaster Bram: You\'re well stocked. Care to browse?'],
      refresh: !!(seals || potions), open: 'shop', shopId: npc.shop,
    };
  }
  if (npc.role === 'elder') {
    if (reminder?.length) return { npc: npc.name, lines: reminder };
    const f = c.flags;
    const lines = f.caught_aurelion
      ? ['Elder Maple: Aurelion walks beside you… I never thought I\'d see the day.', 'Elder Maple: The coast road to Saltwind is open. The sea air will do you good.']
      : f.beat_ilex
        ? ['Elder Maple: Ilex\'s badge! Then the heart of the Dusk Thicket is open to you.', 'Elder Maple: A lion of light sleeps there. Weaken it, then try to bind it.']
        : c.level < 6
          ? ['Elder Maple: Welcome to Sunmeadow, young tamer.', 'Elder Maple: Train in the meadows first. The tall grass to the west is gentle; the east is wilder.', 'Elder Maple: Your character fights beside your pets. Pick an action for each of them every turn.']
          : ['Elder Maple: You\'ve grown strong. Warden Ilex waits in the Dusk Thicket to the north-east.', 'Elder Maple: Bring a mix of elements. Ilex\'s grove is full of Earth and Lightning.'];
    return { npc: npc.name, lines };
  }
  // bosses
  const boss = BOSSES[npc.bossId!];
  if (boss.requiresFlag && !c.flags[boss.requiresFlag]) {
    const lockedMsg: Record<string, string> = {
      tidewyrm: 'Something huge shifts beneath the reef, then sinks out of sight. The harbor folk may know more.',
      tempestral_boss: 'Fierce crosswinds push you back. Defeat Terraclast Alpha in the Cinder Crags first.',
      umbraxis: 'Shadowy wards bar your way. Defeat Tempestral Sovereign on Stormspire Plateau first.',
      eonwhale: 'The starlight ripples afar, waiting for one who has faced Umbraxis in the Twilight Ruins.',
    };
    return { npc: npc.name, lines: [lockedMsg[boss.id] ?? 'A wall of blinding light blocks the way. Perhaps the Warden knows how to pass.'] };
  }
  if (BOSS_CORE[boss.id] && c.flags[`caught_${boss.id}`]) {
    const doneMsg: Record<string, string> = {
      tidewyrm: 'The tidepool lies still and clear.',
      umbraxis: 'Quiet starlight pools over the ruined dais.',
      eonwhale: 'Silver ripples shimmer gently across the astral water.',
    };
    return { npc: npc.name, lines: [doneMsg[boss.id] ?? 'Only warm sunlight remains here now.'] };
  }
  const team = await teamOf(tx, c.id);
  if (!team.some((p) => p.hp > 0)) return { npc: npc.name, lines: ['Your team is too tired to fight. Rest at the spring first.'] };
  const b = await startBossBattle(tx, c, boss.id);
  return { npc: npc.name, lines: c.flags[boss.flag] && boss.id === 'ilex' ? ['Warden Ilex: A rematch? Gladly.'] : boss.intro, battle: battleView(b) };
}
