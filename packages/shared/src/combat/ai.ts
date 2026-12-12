import { elementMultiplier } from '../elements.js';
import { SKILLS, type Skill } from '../data/skills.js';
import type { Rng } from '../rng.js';
import type { Action, BattleState, Fighter } from './types.js';

const alive = (f: Fighter) => f.hp > 0;
const has = (f: Fighter, s: string) => f.statuses.some((x) => x.id === s);

/** Pick an action for an enemy fighter. Pure apart from the RNG. */
export function chooseEnemyAction(me: Fighter, state: BattleState, rng: Rng): Action {
  const foes = state.allies.filter(alive);
  const friends = state.enemies.filter(alive);
  if (!foes.length) return { actor: me.id, kind: 'defend' };
  // a tamer needs the MP for a skill (raid and story bosses have no MP pool and cast freely)
  const affordable = (s: Skill) => me.kind !== 'character' || me.maxMp === 0 || me.mp >= s.mp;
  const usable: Skill[] = me.skills.map((s) => SKILLS[s]).filter((s) => s && (me.cooldowns[s.id] ?? 0) <= 0 && affordable(s));

  // 1. Heal a hurt friend
  const hurt = [...friends].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
  const heals = usable.filter((s) => s.kind === 'heal');
  if (hurt && hurt.hp / hurt.maxHp < 0.45 && heals.length && rng.chance(0.8)) {
    const s = heals[0];
    if (s.target === 'self' && hurt.id !== me.id) {
      // can only heal itself; fall through unless it is the one hurt
    } else return { actor: me.id, kind: 'skill', skillId: s.id, target: hurt.id };
  }

  // 2. Occasionally buff / debuff
  const taunter = foes.find((f) => has(f, 'taunt'));
  const supports = usable.filter((s) => s.kind === 'support');
  if (supports.length && rng.chance(0.25)) {
    const s = rng.pick(supports);
    const first = s.effects?.[0]?.status;
    if (s.target === 'enemy') {
      const t = taunter ?? foes.find((f) => !first || !has(f, first)) ?? rng.pick(foes);
      return { actor: me.id, kind: 'skill', skillId: s.id, target: t.id };
    }
    if (!first || !has(me, first)) return { actor: me.id, kind: 'skill', skillId: s.id, target: me.id };
  }

  // 3. Best damage option
  const damaging = [...usable.filter((s) => s.kind === 'damage'), SKILLS.strike];
  const targets = taunter ? [taunter] : foes;
  const options: { s: Skill; t: Fighter; score: number }[] = [];
  for (const s of damaging) {
    for (const t of targets) {
      let score = s.power * (s.accuracy / 100) * elementMultiplier(s.element, t.element) * (s.hits ?? 1);
      if (s.element !== 'neutral' && s.element === me.element) score *= 1.2;
      if (s.target === 'all_enemies') score *= Math.max(1, foes.length * 0.7);
      score *= 1 + (1 - t.hp / t.maxHp) * 0.5;
      if (t.kind === 'character') score *= 0.9;
      options.push({ s, t, score });
    }
  }
  options.sort((a, b) => b.score - a.score);
  const choice = rng.chance(0.75) ? options[0] : rng.pick(options.slice(0, 3));
  if (choice.s.id === 'strike') return { actor: me.id, kind: 'attack', target: choice.t.id };
  return { actor: me.id, kind: 'skill', skillId: choice.s.id, target: choice.t.id };
}
