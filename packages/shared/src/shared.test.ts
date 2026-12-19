import { describe, expect, it } from 'vitest';
import {
  elementMultiplier, ELEMENTS, SPECIES, SPECIES_IDS, SKILLS, getSpecies, skillsAtLevel,
  creatureStats, characterStats, xpToNext, applyXp, captureChance, canEvolve,
  Rng, createBattle, characterFighter, petFighter, wildFighter, bossFighters, resolveRound, validateActions, computeRewards,
  SUNMEADOW, MAPS, isSolid, tileAt, BOSSES, ITEMS, CLASSES,
  QUESTS, BOSS_CORE, applyQuestEvents, questReady, questAvailable, initialProgress, npcQuestMark, objectiveNeed,
  rollSummons, SUMMON, RECIPES, SHOPS, enhanceChance, enhanceCost, sellPrice,
  DUNGEONS, dungeonFighters, scheduledEvents, eventMods, ACHIEVEMENTS, parseRun,
  FORMATION_IDS, formationCells, formationBonus, arrangeFormation, applyFormation,
  canStepGrid, findPathAStar, mapTileCost,
  MOUNT_LIST, activeMountFromFlags, mountFlag,
  COSMETIC_LIST, COSMETIC_SLOTS, cosmeticFlag, cosmeticSlotKey,
  ownedCosmeticsFromFlags, activeCosmeticsFromFlags, activeCosmeticIdsFromFlags,
  type Action, type BattleState, type Fighter,
} from './index.js';

const ivs = { hp: 8, atk: 8, def: 8, spd: 8 };

function setup(opts: { enemies?: Fighter[]; pets?: string[]; level?: number; seed?: number } = {}): BattleState {
  const level = opts.level ?? 10;
  const ch = characterFighter({ name: 'Ash', classId: 'striker', level, stats: characterStats('striker', level), hp: 999_999, mp: 999 });
  const pets = (opts.pets ?? ['cindrel', 'brookit']).map((s, i) =>
    petFighter({ instanceId: `inst${i}`, speciesId: s, level, ivs, hp: 999_999 }, 'ally', `p${i}`));
  const rng = new Rng(1);
  return createBattle({ kind: 'wild', character: ch, pets, enemies: opts.enemies ?? [wildFighter('mossbun', 5, rng, 'e0')], seed: opts.seed ?? 42 });
}
const attackAll = (s: BattleState, target = s.enemies.find((e) => e.hp > 0)!.id): Action[] =>
  s.allies.filter((f) => f.hp > 0).map((f) => ({ actor: f.id, kind: 'attack', target }));

describe('data integrity', () => {
  it('every species references real skills, passives and evolutions', () => {
    for (const sp of Object.values(SPECIES)) {
      for (const [sk] of sp.learnset) expect(SKILLS[sk], `${sp.id} -> ${sk}`).toBeDefined();
      if (sp.evolvesTo) expect(SPECIES[sp.evolvesTo.species], sp.id).toBeDefined();
    }
    for (const c of Object.values(CLASSES)) for (const [sk] of c.skills) expect(SKILLS[sk]).toBeDefined();
    for (const b of Object.values(BOSSES)) {
      for (const m of b.team) {
        if (m.speciesId) expect(SPECIES[m.speciesId]).toBeDefined();
        for (const sk of m.skills ?? []) expect(SKILLS[sk]).toBeDefined();
      }
      for (const [it] of b.rewards.items) expect(ITEMS[it]).toBeDefined();
    }
  });
  it('has about 40 species covering all 8 elements', () => {
    expect(SPECIES_IDS.length).toBeGreaterThanOrEqual(40);
    for (const el of ELEMENTS) expect(Object.values(SPECIES).some((s) => s.element === el), el).toBe(true);
  });
  it('encounter tables only use catchable species', () => {
    for (const m of Object.values(MAPS)) for (const z of Object.values(m.zones)) for (const [id] of z.table) expect(getSpecies(id).catchable, `${m.id}:${id}`).toBe(true);
  });
});

describe('elements', () => {
  it('applies the strength cycle', () => {
    expect(elementMultiplier('fire', 'nature')).toBe(1.5);
    expect(elementMultiplier('nature', 'fire')).toBe(0.67);
    expect(elementMultiplier('water', 'fire')).toBe(1.5);
    expect(elementMultiplier('light', 'dark')).toBe(1.5);
    expect(elementMultiplier('dark', 'light')).toBe(1.5);
    expect(elementMultiplier('fire', 'wind')).toBe(1);
    expect(elementMultiplier('neutral', 'fire')).toBe(1);
  });
});

describe('formulas', () => {
  it('stats grow with level and rarity, with 1000+ HP from level 1', () => {
    const lv1Pet = creatureStats('cindrel', 1, ivs);
    const lv1Hero = characterStats('mystic', 1);
    expect(lv1Pet.hp).toBeGreaterThanOrEqual(1000);
    expect(lv1Hero.hp).toBeGreaterThanOrEqual(1000);
    expect(lv1Hero.mp).toBe(40);
    const a = creatureStats('cindrel', 5, ivs);
    const b = creatureStats('cindrel', 20, ivs);
    expect(b.hp).toBeGreaterThan(a.hp);
    expect(b.atk).toBeGreaterThan(a.atk);
    expect(creatureStats('pyrrowl', 20, ivs).atk).toBeGreaterThan(b.atk);
  });
  it('xp curve rises and applyXp levels correctly', () => {
    expect(xpToNext(10)).toBeGreaterThan(xpToNext(5));
    const r = applyXp(5, 0, xpToNext(5) + xpToNext(6) + 3, 40);
    expect(r).toEqual({ level: 7, xp: 3, gained: 2 });
    expect(applyXp(40, 0, 1e9, 40).level).toBe(40);
  });
  it('capture chance is bounded and favours weak, disabled targets', () => {
    const base = { speciesId: 'mossbun', level: 5, maxHp: 30, disabled: false, sealMult: 1, classBonus: 1 };
    const full = captureChance({ ...base, hp: 30 });
    const low = captureChance({ ...base, hp: 2 });
    const asleep = captureChance({ ...base, hp: 2, disabled: true });
    expect(low).toBeGreaterThan(full);
    expect(asleep).toBeGreaterThanOrEqual(low);
    expect(asleep).toBeLessThanOrEqual(0.95);
    expect(captureChance({ ...base, speciesId: 'pyrrowl', hp: 1 })).toBe(0);
    expect(captureChance({ ...base, speciesId: 'aurelion', hp: 1, level: 18 })).toBeLessThan(low);
  });
  it('evolution needs the level', () => {
    expect(canEvolve('cindrel', 13)).toBeNull();
    expect(canEvolve('cindrel', 14)).toBe('pyrrowl');
    expect(canEvolve('emberat', 40)).toBeNull();
  });
  it('skills are capped by slots and learned by level', () => {
    expect(skillsAtLevel('cindrel', 1)).toEqual(['tackle', 'cinder_flick']);
    expect(skillsAtLevel('cindrel', 30, 4).length).toBe(4);
  });
});

describe('combat engine', () => {
  it('is deterministic for the same seed', () => {
    const s = setup();
    const a = resolveRound(s, attackAll(s), {});
    const b = resolveRound(s, attackAll(s), {});
    expect(a.events).toEqual(b.events);
    expect(a.state).toEqual(b.state);
  });
  it('does not mutate the input state', () => {
    const s = setup();
    const copy = structuredClone(s);
    resolveRound(s, attackAll(s), {});
    expect(s).toEqual(copy);
  });
  it('wins a lopsided fight and pays rewards', () => {
    let s = setup({ level: 20 });
    for (let i = 0; i < 10 && s.status === 'active'; i++) s = resolveRound(s, attackAll(s), {}).state;
    expect(s.status).toBe('won');
    const r = computeRewards(s, 7);
    expect(r.charXp).toBeGreaterThan(0);
    expect(r.gold).toBeGreaterThan(0);
    expect(Object.keys(r.petXp)).toEqual(['inst0', 'inst1']);
  });
  it('rejects illegal actions', () => {
    const s = setup();
    const ok = attackAll(s);
    expect(validateActions(s, ok, {})).toBeNull();
    expect(validateActions(s, ok.slice(1), {})).toMatch(/Choose an action/);
    expect(validateActions(s, [...ok, ok[0]], {})).toMatch(/two actions|Choose/);
    expect(validateActions(s, ok.map((a) => ({ ...a, target: 'nope' })), {})).toMatch(/living enemy/);
    const badSkill = ok.map((a, i) => (i === 1 ? { ...a, kind: 'skill' as const, skillId: 'blaze_rush' } : a));
    expect(validateActions(s, badSkill, {})).toMatch(/does not know/);
    const noSeal = ok.map((a, i) => (i === 0 ? { ...a, kind: 'capture' as const, itemId: 'bond_seal' } : a));
    expect(validateActions(s, noSeal, {})).toMatch(/No Bond Seal/);
    expect(validateActions(s, noSeal, { bond_seal: 1 })).toBeNull();
    expect(() => resolveRound(s, ok.slice(1), {})).toThrow();
  });
  it('cooldowns block reuse and MP is spent', () => {
    const s = setup({ level: 12 });
    s.enemies[0].maxHp = s.enemies[0].hp = 999_999;
    s.enemies[0].statuses = [{ id: 'sleep', turns: 3 }];
    const acts: Action[] = attackAll(s).map((a) =>
      a.actor === 'p0' ? { ...a, kind: 'skill', skillId: 'ember_spin' } : a.actor === 'c' ? { ...a, kind: 'skill', skillId: 'twin_slash' } : a);
    const r = resolveRound(s, acts, {});
    const pet = r.state.allies.find((f) => f.id === 'p0')!;
    expect(pet.cooldowns.ember_spin).toBeGreaterThan(0);
    expect(r.state.allies[0].mp).toBe(s.allies[0].mp - SKILLS.twin_slash.mp);
    if (r.state.status === 'active') expect(validateActions(r.state, acts, {})).toMatch(/cooling down/);
  });
  it('capture succeeds eventually on a weak target and ends the battle', () => {
    let captured = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s = setup({ seed });
      s.enemies[0].hp = 1;
      const acts: Action[] = s.allies.map((f) =>
        f.kind === 'character' ? { actor: f.id, kind: 'capture', itemId: 'great_seal', target: 'e0' } : { actor: f.id, kind: 'defend' });
      const r = resolveRound(s, acts, { great_seal: 1 });
      expect(r.used.great_seal).toBe(1);
      if (r.state.status === 'captured') {
        captured++;
        expect(r.state.captured![0].speciesId).toBe('mossbun');
        expect(r.state.captured![0].ivs).toBeDefined();
      }
    }
    expect(captured).toBeGreaterThan(15);
  });
  it('statuses tick and expire; sleep skips turns', () => {
    const s = setup();
    s.enemies[0].hp = s.enemies[0].maxHp;
    s.enemies[0].statuses = [{ id: 'poison', turns: 1 }, { id: 'sleep', turns: 1 }];
    const acts: Action[] = s.allies.map((f) => ({ actor: f.id, kind: 'defend' }));
    const r = resolveRound(s, acts, {});
    expect(r.events.some((e) => e.t === 'tick' && e.status === 'poison')).toBe(true);
    expect(r.events.some((e) => e.t === 'skip' && e.actor === 'e0')).toBe(true);
    const e0 = r.state.enemies[0];
    expect(e0.statuses.find((x) => x.id === 'poison')).toBeUndefined();
    expect(e0.statuses.find((x) => x.id === 'sleep')).toBeUndefined();
  });
  it('shields absorb damage and healing cannot overheal', () => {
    const s = setup();
    const pet = s.allies[1];
    pet.shield = 9999;
    pet.statuses = [{ id: 'taunt', turns: 5 }];
    const acts: Action[] = s.allies.map((f) => ({ actor: f.id, kind: 'defend' }));
    const r = resolveRound(s, acts, {});
    const after = r.state.allies[1];
    expect(after.hp).toBe(pet.maxHp);
    expect(after.shield).toBeLessThan(9999);
  });
  it('four pets fight and a fainted pet is not replaced', () => {
    const s = setup({ pets: ['cindrel', 'brookit', 'sproutle', 'zapkin'] });
    expect(s.allies.filter((f) => f.kind === 'creature')).toHaveLength(4);
    expect(s.bench).toEqual([]);
    const down = s.allies[1].id;
    s.allies[1].hp = 1;
    s.allies[1].statuses = [{ id: 'poison', turns: 3 }];
    const acts: Action[] = s.allies.map((f) => ({ actor: f.id, kind: 'defend' }));
    const r = resolveRound(s, acts, {});
    const fainted = r.state.allies.find((f) => f.id === down)!;
    expect(fainted.hp).toBe(0); // still in its place, still down
    expect(r.events.some((e) => e.t === 'swap')).toBe(false);
    expect(r.state.status).toBe('active'); // the battle goes on with the rest
  });
  it('boss fights cannot be fled and Ilex enters phase 2', () => {
    const rng = new Rng(5);
    const ch = characterFighter({ name: 'Ash', classId: 'vanguard', level: 12, stats: characterStats('vanguard', 12), hp: 999_999, mp: 999 });
    const s = createBattle({ kind: 'boss', bossId: 'ilex', character: ch, pets: [], enemies: bossFighters('ilex', rng), seed: 3 });
    expect(validateActions(s, [{ actor: 'c', kind: 'flee' }], {})).toMatch(/cannot run/);
    s.enemies[0].hp = Math.floor(s.enemies[0].maxHp * 0.1);
    const r = resolveRound(s, [{ actor: 'c', kind: 'defend' }], {});
    expect(r.state.phase).toBe(2);
    expect(s.capturable).toBe(false);
  });
  it('a lost fight ends as lost', () => {
    let s = setup({ pets: [], level: 1, enemies: [wildFighter('infernox', 40, new Rng(2), 'e0')] });
    for (let i = 0; i < 20 && s.status === 'active'; i++) s = resolveRound(s, [{ actor: 'c', kind: 'defend' }], {}).state;
    expect(s.status).toBe('lost');
  });
});

describe('tidewyrm boss', () => {
  const start = () => {
    const ch = characterFighter({ name: 'Ash', classId: 'striker', level: 20, stats: characterStats('striker', 20), hp: 999_999, mp: 999 });
    const pets: Fighter[] = [];
    return createBattle({ kind: 'boss', bossId: 'tidewyrm', character: ch, pets, enemies: bossFighters('tidewyrm', new Rng(5)), seed: 9 });
  };
  it('is the only bondable enemy, and only in phase 2', () => {
    const s = start();
    const wyrm = s.enemies.find((e) => e.speciesId === BOSS_CORE.tidewyrm)!;
    const escort = s.enemies.find((e) => e.speciesId !== 'tidewyrm')!;
    const seal = (target: string): Action[] => [{ actor: 'c', kind: 'capture', target, itemId: 'great_seal' }];
    expect(validateActions(s, seal(wyrm.id), { great_seal: 5 })).toMatch(/too strong/);
    s.phase = 2;
    expect(validateActions(s, seal(escort.id), { great_seal: 5 })).toMatch(/Only the boss/);
    expect(validateActions(s, seal(wyrm.id), { great_seal: 5 })).toBeNull();
  });
  it('enters phase 2 below half HP', () => {
    const s = start();
    const wyrm = s.enemies.find((e) => e.speciesId === 'tidewyrm')!;
    wyrm.hp = Math.floor(wyrm.maxHp * 0.45);
    const r = resolveRound(s, [{ actor: 'c', kind: 'defend' }], {});
    expect(r.state.phase).toBe(2);
    expect(r.events.some((e) => e.t === 'text' && /Tidewyrm/.test(e.text))).toBe(true);
  });
});

describe('maps', () => {
  for (const m of Object.values(MAPS)) {
    it(`${m.id}: every walkable tile, NPC, waystone and warp is reachable from spawn`, () => {
      const seen = new Set<string>();
      const q = [m.spawn];
      seen.add(`${m.spawn.x},${m.spawn.y}`);
      while (q.length) {
        const { x, y } = q.shift()!;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy, k = `${nx},${ny}`;
          if (seen.has(k) || nx < 0 || ny < 0 || nx >= m.width || ny >= m.height || isSolid(m, nx, ny)) continue;
          seen.add(k);
          q.push({ x: nx, y: ny });
        }
      }
      for (const r of m.tiles) expect(r.length).toBe(m.width);
      const talkable = 'SO' + m.npcs.map((n) => n.char).join('');
      for (let y = 0; y < m.height; y++)
        for (let x = 0; x < m.width; x++) {
          const t = tileAt(m, x, y);
          if (!isSolid(m, x, y)) expect(seen.has(`${x},${y}`), `walkable ${x},${y}`).toBe(true);
          if (talkable.includes(t)) {
            const adj = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => seen.has(`${x + dx},${y + dy}`));
            expect(adj, `${t} at ${x},${y}`).toBe(true);
          }
        }
      for (const n of m.npcs) expect(m.tiles.some((r) => r.includes(n.char)), n.id).toBe(true);
      for (const k of Object.keys(m.signs)) expect(tileAt(m, +k.split(',')[0], +k.split(',')[1])).toBe('S');
      if (m.waystone) expect(tileAt(m, m.waystone.x, m.waystone.y)).toBe('O');
      expect(isSolid(m, m.spawn.x, m.spawn.y)).toBe(false);
      for (const [k, w] of Object.entries(m.warps)) {
        expect(seen.has(k), `warp ${k}`).toBe(true);
        expect(isSolid(MAPS[w.map], w.x, w.y), `warp target ${k}`).toBe(false);
        expect(Object.keys(MAPS[w.map].warps).includes(`${w.x},${w.y}`), 'landing on a warp would bounce').toBe(false);
      }
      for (const z of Object.values(m.zones)) for (const [id] of z.table) expect(getSpecies(id).catchable).toBe(true);
    });
  }
});

describe('quests', () => {
  const npcIds = new Set(Object.values(MAPS).flatMap((m) => m.npcs.map((n) => n.id)));
  it('quest data is consistent', () => {
    for (const d of Object.values(QUESTS)) {
      expect(npcIds.has(d.giver), d.id).toBe(true);
      expect(npcIds.has(d.turnIn), d.id).toBe(true);
      for (const r of d.requires ?? []) expect(QUESTS[r], `${d.id} requires ${r}`).toBeTruthy();
      for (const [it] of d.rewards.items ?? []) expect(ITEMS[it], it).toBeTruthy();
      for (const o of d.objectives) {
        if (o.kind === 'boss') expect(BOSSES[o.boss]).toBeTruthy();
        if (o.kind === 'reach') expect(MAPS[o.map]).toBeTruthy();
        if (o.kind === 'talk') expect(npcIds.has(o.npc)).toBe(true);
        if ((o.kind === 'defeat' || o.kind === 'catch') && o.species) for (const s of o.species) expect(SPECIES[s], s).toBeTruthy();
      }
    }
  });
  it('counts matching events, caps at the target and ignores the rest', () => {
    const d = QUESTS.side_pest_patrol;
    let have = [0];
    have = applyQuestEvents(d, have, [{ kind: 'defeat', speciesId: 'emberat', element: 'fire', map: 'sunmeadow' }, { kind: 'defeat', speciesId: 'mossbun', element: 'nature', map: 'sunmeadow' }])!;
    expect(have).toEqual([1]);
    expect(applyQuestEvents(d, have, [{ kind: 'catch', speciesId: 'emberat', element: 'fire', map: 'sunmeadow' }])).toBeNull();
    const ev = { kind: 'defeat', speciesId: 'emberat', element: 'fire', map: 'sunmeadow' } as const;
    have = applyQuestEvents(d, have, [ev, ev, ev, ev])!;
    expect(have).toEqual([objectiveNeed(d.objectives[0])]);
    expect(questReady(d, have)).toBe(true);
  });
  it('element and map filters apply; talk only counts after earlier objectives', () => {
    const storm = QUESTS.main_storm_tides;
    expect(applyQuestEvents(storm, [0, 0], [{ kind: 'defeat', speciesId: 'puddlop', element: 'water', map: 'sunmeadow' }])).toBeNull();
    expect(applyQuestEvents(storm, [0, 0], [{ kind: 'defeat', speciesId: 'puddlop', element: 'water', map: 'saltwind' }])).toEqual([1, 0]);
    const road = QUESTS.main_coast_road;
    expect(applyQuestEvents(road, [0, 0], [{ kind: 'talk', npc: 'coral' }])).toBeNull();
    expect(applyQuestEvents(road, [0, 0], [{ kind: 'reach', map: 'saltwind' }, { kind: 'talk', npc: 'coral' }])).toEqual([1, 1]);
  });
  it('availability follows level, prerequisites and the daily reset', () => {
    expect(questAvailable(QUESTS.main_first_steps, 1, {})).toBe(true);
    expect(questAvailable(QUESTS.main_a_bond, 5, {})).toBe(false);
    expect(questAvailable(QUESTS.main_a_bond, 5, { main_first_steps: { status: 'completed', have: [3] } })).toBe(true);
    expect(questAvailable(QUESTS.main_warden, 3, { main_a_bond: { status: 'completed', have: [1] } })).toBe(false);
    const done = { daily_patrol: { status: 'completed' as const, have: [6], day: '2026-12-09' } };
    expect(questAvailable(QUESTS.daily_patrol, 10, done, '2026-12-09')).toBe(false);
    expect(questAvailable(QUESTS.daily_patrol, 10, done, '2026-12-10')).toBe(true);
    expect(questAvailable(QUESTS.side_pest_patrol, 10, { side_pest_patrol: { status: 'completed', have: [3] } })).toBe(false);
  });
  it('a boss already beaten counts on accept, and NPC marks show ! then ?', () => {
    expect(initialProgress(QUESTS.main_warden, { beat_ilex: true })).toEqual([1]);
    expect(initialProgress(QUESTS.main_warden, {})).toEqual([0]);
    expect(npcQuestMark('maple', 1, {})).toBe('!');
    expect(npcQuestMark('maple', 1, { main_first_steps: { status: 'active', have: [1] } })).toBe(null);
    expect(npcQuestMark('maple', 1, { main_first_steps: { status: 'active', have: [3] } })).toBe('?');
  });
});

describe('economy rules', () => {
  it('summon pity guarantees an epic by the 50th pull and resets', () => {
    const rng = new Rng(7);
    const r = rollSummons(rng, 1, SUMMON.pity - 1);
    expect(r.results[0].tier).toBe('epic');
    expect(r.pity).toBe(0);
    const ten = rollSummons(new Rng(1), 10, 0);
    expect(ten.results.some((x) => x.tier === 'rare' || x.tier === 'epic')).toBe(true);
  });
  it('summon pools only hold catchable base species; rates add to 1', () => {
    expect(SUMMON.tiers.reduce((s, t) => s + t.rate, 0)).toBeCloseTo(1);
    for (const t of SUMMON.tiers) for (const id of t.pool) expect(SPECIES[id], id).toBeTruthy();
  });
  it('recipes and shops reference real items', () => {
    for (const r of Object.values(RECIPES)) for (const [id] of [r.out, ...r.inputs]) expect(ITEMS[id], id).toBeTruthy();
    for (const s of Object.values(SHOPS)) for (const id of s.stock) expect(ITEMS[id], id).toBeTruthy();
  });
  it('enhancing is safe early and harder later, and never below 30%', () => {
    expect(enhanceChance(0)).toBe(1);
    expect(enhanceChance(5)).toBeLessThan(enhanceChance(3));
    expect(enhanceChance(9)).toBeGreaterThanOrEqual(0.3);
    expect(enhanceCost(4).gold).toBeGreaterThan(enhanceCost(1).gold);
    expect(sellPrice('ilex_badge')).toBe(0);
  });
});

describe('dungeons, events and achievements', () => {
  it('dungeon data points at real species, items and maps; gates exist', () => {
    for (const d of Object.values(DUNGEONS)) {
      expect(MAPS[d.mapId].npcs.find((n) => n.id === d.npc)?.dungeonId).toBe(d.id);
      for (const s of d.stages) for (const [sp] of s.enemies) expect(SPECIES[sp], sp).toBeTruthy();
      for (const [id] of [...d.clear.items, ...d.firstClear.items, ...d.stages.flatMap((s) => s.rewards.items ?? [])]) expect(ITEMS[id], id).toBeTruthy();
    }
    expect(parseRun('hollow:2')).toEqual({ id: 'hollow', stage: 2 });
    expect(parseRun('nowhere:1')).toBeNull();
  });
  it('dungeon battles can neither be fled nor bound', () => {
    const ch = characterFighter({ name: 'T', classId: 'striker', level: 20, stats: characterStats('striker', 20), hp: 200, mp: 50 });
    const st = createBattle({ kind: 'dungeon', dungeon: { id: 'hollow', stage: 0 }, character: ch, pets: [], enemies: dungeonFighters('hollow', 0, new Rng(1)), seed: 3 });
    expect(st.capturable).toBe(false);
    expect(validateActions(st, [{ actor: ch.id, kind: 'flee' }], {})).toBeTruthy();
    expect(validateActions(st, [{ actor: ch.id, kind: 'capture', target: st.enemies[0].id, itemId: 'bond_seal' }], { bond_seal: 1 })).toBeTruthy();
  });
  it('the event rotation covers every weekday and multipliers apply to rewards', () => {
    const days = new Set<string>();
    for (let i = 0; i < 7; i++) days.add(scheduledEvents(new Date(Date.UTC(2026, 11, 7 + i, 12)))[0].kind);
    expect([...days].sort()).toEqual(['drops', 'gold', 'rare', 'xp']);
    const ev = scheduledEvents(new Date(Date.UTC(2026, 11, 7, 12)))[0]; // a Monday
    expect(eventMods([ev])).toMatchObject({ xp: ev.kind === 'xp' ? ev.mult : 1 });
    const ch = characterFighter({ name: 'T', classId: 'striker', level: 20, stats: characterStats('striker', 20), hp: 200, mp: 50 });
    const st = createBattle({ kind: 'wild', character: ch, pets: [], enemies: [wildFighter('mossbun', 5, new Rng(2), 'e0')], seed: 9 });
    st.enemies[0].hp = 0;
    const base = computeRewards(st, 5), boosted = computeRewards(st, 5, { xp: 2, gold: 2, drops: 1 });
    expect(boosted.charXp).toBeGreaterThanOrEqual(base.charXp * 2 - 1);
    expect(boosted.gold).toBeGreaterThanOrEqual(base.gold * 2 - 1);
  });
  it('achievement ids are unique and targets positive', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    for (const a of ACHIEVEMENTS) expect(a.target).toBeGreaterThan(0);
  });
});

describe('formations', () => {
  const team = [
    { id: 'a', level: 10, hp: 50 }, { id: 'b', level: 12, hp: 0 }, { id: 'c', level: 30, hp: 40 },
    { id: 'd', level: 9, hp: 20 }, { id: 'e', level: 8, hp: 20 }, { id: 'f', level: 8, hp: 20 },
  ];
  it('every formation has five open cells', () => {
    for (const id of FORMATION_IDS) expect(formationCells(id)).toHaveLength(5);
  });
  it('bonuses grow with level and follow the grades', () => {
    const l1 = formationBonus('triangle', 1);
    const l10 = formationBonus('triangle', 10);
    expect(l10.crit).toBeGreaterThan(l1.crit);
    expect(formationBonus('assault', 1).offense).toBeGreaterThan(formationBonus('wall', 1).offense);
  });
  it('places saved pets, skips fainted and too-strong ones, and fills the rest', () => {
    const save = { active: 'cross', levels: { cross: 5 }, place: { cross: { 1: 'c', 4: 'd', 5: 'b', 7: 'c2' } } };
    const r = arrangeFormation(save, 20, team);
    expect(r.charCell).toBe(1);
    expect(r.pets.map((p) => p.id)).toEqual(['d', 'a', 'e', 'f']); // b fainted, c is Lv 30 (> 20 + 5)
    expect(r.tooStrong).toEqual(['c']);
    expect(r.bench).toEqual([]);
    expect(new Set([r.charCell, ...r.pets.map((p) => p.cell)]).size).toBe(5);
  });
  it('opens pet spots by formation level: 1, 2, 3, then 4 from level 4', () => {
    const n = (lv: number) => arrangeFormation({ active: 'cross', levels: { cross: lv }, place: {} }, 20, team).pets.length;
    expect([1, 2, 3, 4, 5, 10].map(n)).toEqual([1, 2, 3, 4, 4, 4]);
  });
  it('applies bonuses and position to a fighter', () => {
    const ch = characterFighter({ name: 'T', classId: 'striker', level: 10, stats: { hp: 100, mp: 20, atk: 100, def: 100, spd: 100, crit: 5, res: 0 }, hp: 100, mp: 20 });
    applyFormation(ch, formationBonus('crescent', 1), 3); // back line
    expect(ch.pos).toBe(3);
    expect(ch.atk).toBeGreaterThan(100);
    expect(ch.shield).toBeGreaterThan(0);
    expect(ch.hp).toBe(100);
  });
  it('createBattle respects the formation pet count', () => {
    const rng = new Rng(1);
    const ch = characterFighter({ name: 'T', classId: 'striker', level: 10, stats: { hp: 100, mp: 20, atk: 10, def: 10, spd: 10, crit: 5, res: 0 }, hp: 100, mp: 20 });
    const pets = ['mossbun', 'cindrel', 'brookit', 'zapkin'].map((s, i) => wildFighter(s, 5, rng, `p${i}`));
    const s = createBattle({ kind: 'wild', character: ch, pets, active: 4, enemies: [wildFighter('mossbun', 5, rng, 'e0')], seed: 1 });
    expect(s.allies).toHaveLength(5);
    expect(s.bench).toHaveLength(0);
  });
});

describe('8-directional movement and A* pathfinding', () => {
  it('routes straight diagonally across open ground instead of staircase zig-zags', () => {
    const path = findPathAStar({
      width: 6,
      height: 6,
      start: { x: 1, y: 1 },
      goals: [{ x: 4, y: 4 }],
      solidAt: () => false,
    });
    expect(path).toEqual(['down_right', 'down_right', 'down_right']);
  });
  it('forbids cutting diagonally across solid wall corners', () => {
    // Solid pillar at (2, 1) blocks cutting from (1, 1) -> (2, 2)
    const solid = (x: number, y: number) => x === 2 && y === 1;
    expect(canStepGrid(5, 5, solid, 1, 1, 'down_right')).toBe(false);
    const path = findPathAStar({
      width: 5,
      height: 5,
      start: { x: 1, y: 1 },
      goals: [{ x: 2, y: 2 }],
      solidAt: solid,
    });
    expect(path).toEqual(['down', 'right']);
  });
  it('prefers cobblestone roads over wild encounter grass when costs are close', () => {
    const tiles = [
      ',,,,',
      '.gg,',
      '...,',
    ];
    const path = findPathAStar({
      width: 4,
      height: 3,
      start: { x: 0, y: 0 },
      goals: [{ x: 3, y: 2 }],
      solidAt: () => false,
      tileCost: (x, y) => mapTileCost(tiles, { g: true }, x, y),
    });
    // Staying on the ',' road avoids stepping through 'g' tall grass
    expect(path).not.toBeNull();
    let cx = 0, cy = 0;
    const deltas: Record<string, [number, number]> = {
      up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0],
      up_left: [-1, -1], up_right: [1, -1], down_left: [-1, 1], down_right: [1, 1],
    };
    for (const d of path!) {
      cx += deltas[d][0];
      cy += deltas[d][1];
      expect(tiles[cy][cx]).not.toBe('g');
    }
    expect({ x: cx, y: cy }).toEqual({ x: 3, y: 2 });
  });
});

describe('mounts', () => {
  it('references real species and dismounts automatically indoors', () => {
    for (const m of MOUNT_LIST) {
      expect(SPECIES[m.speciesId], `mount species ${m.speciesId}`).toBeTruthy();
      expect(m.speedMult).toBeGreaterThan(1);
    }
    const stag = MOUNT_LIST[0];
    const flags = { [mountFlag(stag.id)]: true, mount_on: stag.index };
    expect(activeMountFromFlags(flags, 'sunmeadow')?.id).toBe(stag.id);
    expect(activeMountFromFlags(flags, 'tavern_hall')).toBeNull();
    expect(activeMountFromFlags({ mount_on: stag.index }, 'sunmeadow')).toBeNull();
  });
});

describe('cosmetics', () => {
  it('has unique ids, unique per-slot indices, and valid prices', () => {
    const ids = new Set<string>();
    const slotIndices = new Set<string>();
    for (const c of COSMETIC_LIST) {
      expect(ids.has(c.id), `duplicate cosmetic id ${c.id}`).toBe(false);
      ids.add(c.id);
      expect(COSMETIC_SLOTS).toContain(c.slot);
      const sk = `${c.slot}:${c.index}`;
      expect(slotIndices.has(sk), `duplicate slot index ${sk}`).toBe(false);
      slotIndices.add(sk);
      expect(Boolean(c.costGold) || Boolean(c.costGems), `missing price for ${c.id}`).toBe(true);
    }
  });

  it('tracks owned and active cosmetics from flags safely', () => {
    const cloak = COSMETIC_LIST.find((c) => c.slot === 'cloak')!;
    const aura = COSMETIC_LIST.find((c) => c.slot === 'aura')!;
    const dye = COSMETIC_LIST.find((c) => c.slot === 'dye')!;
    const flags = {
      [cosmeticFlag(cloak.id)]: true,
      [cosmeticFlag(aura.id)]: true,
      [cosmeticSlotKey('cloak')]: cloak.index,
      [cosmeticSlotKey('aura')]: aura.index,
      // unowned dye must NOT resolve as active
      [cosmeticSlotKey('dye')]: dye.index,
    };
    expect(ownedCosmeticsFromFlags(flags).map((c) => c.id)).toEqual([cloak.id, aura.id]);
    expect(activeCosmeticIdsFromFlags(flags)).toEqual({
      cloak: cloak.id,
      aura: aura.id,
      dye: null,
    });
    expect(activeCosmeticsFromFlags(flags).cloak?.name).toBe(cloak.name);
    expect(activeCosmeticsFromFlags(flags).dye).toBeNull();
  });
});
