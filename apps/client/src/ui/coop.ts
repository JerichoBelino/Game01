/**
 * Co-Op Multiplayer Party Raid Hall modal.
 * Accessed from Raid Captain Veyra inside the Grand Tavern & Guildhall or from the Party HUD.
 */
import { ITEMS } from '@wildbond/shared';
import { api, ApiError, type BattleView, type CoopStateView } from '../api';
import { creatureSvg } from '../art/creatureArt';
import { bar, clear, h, svg, toast } from '../dom';
import { store } from '../store';

export function coopModal(onBattle: (b: BattleView) => void) {
  document.querySelector('.coop-modal-bg')?.remove();
  const body = h('div', { class: 'modal-body' }, h('p', { class: 'muted' }, 'Loading Co-Op Party Raids…'));
  const bg = h('div', { class: 'modal-bg coop-modal-bg' },
    h('div', { class: 'modal', style: 'max-width:560px;width:94vw' },
      h('header', { class: 'modal-head' },
        h('h2', {}, 'Co-Op Party Raids'),
        h('button', { class: 'btn sm', onclick: () => bg.remove() }, '✕')),
      body));
  bg.addEventListener('click', (e) => { if (e.target === bg) bg.remove(); });
  document.body.append(bg);

  const fmtReward = (r: { gold: number; gems: number; items: [string, number][] }) => [
    `${r.gold.toLocaleString()}g`,
    `${r.gems} Gems`,
    ...r.items.map(([id, q]) => `${q}× ${ITEMS[id]?.name ?? id}`),
  ].join(' · ');

  const render = (st: CoopStateView) => {
    clear(body);
    const partyBanner = st.partySize > 1
      ? `Party of ${st.partySize} active! +${st.bonusPct}% Co-Op Bonus Gold & Gems on raid clears.`
      : 'Playing Solo (0% Party Bonus). Invite friends to a Party for +25% to +50% Co-Op rewards!';
    body.append(h('p', { class: 'note', style: 'margin-bottom:10px' }, partyBanner));

    if (st.active) {
      const a = st.active;
      const hpPct = a.maxHp ? Math.max(0, Math.min(100, Math.round((a.hp / a.maxHp) * 100))) : 0;
      const fightBtn = h('button', {
        class: 'btn primary',
        disabled: a.defeated || a.fightsLeft <= 0,
        onclick: async () => {
          fightBtn.disabled = true;
          try {
            const res = await api.coopFight();
            store.setChar(res.character);
            bg.remove();
            onBattle(res.battle);
          } catch (e) {
            toast(e instanceof ApiError ? e.message : 'Could not start raid battle');
            fightBtn.disabled = false;
          }
        },
      }, a.defeated ? 'Boss Defeated!' : `Fight Boss (${a.fightsLeft}/${a.fightsPerRun} left)`) as HTMLButtonElement;

      const claimBtn = a.canClaim ? h('button', {
        class: 'btn primary',
        onclick: async () => {
          try {
            const res = await api.coopClaim();
            store.setChar(res.character);
            toast(res.message);
            render(res.coop);
          } catch (e) {
            toast(e instanceof ApiError ? e.message : 'Could not claim reward');
          }
        },
      }, 'Claim Co-Op Rewards') : null;

      body.append(
        h('div', { class: 'card', style: 'padding:12px;margin-bottom:12px;border:1px solid var(--gold2)' },
          h('div', { style: 'display:flex;gap:12px;align-items:center' },
            h('div', { style: 'width:68px;height:68px;flex:none' }, svg(creatureSvg(a.speciesId))),
            h('div', { style: 'flex:1;min-width:0' },
              h('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:6px' },
                h('strong', {}, `${a.name} — ${a.bossName}`),
                h('small', { class: 'muted' }, `Started by ${a.startedBy}`)),
              bar('hp', a.hp, a.maxHp),
              h('small', { class: 'muted', style: 'display:block;margin-top:2px' }, `${a.hp.toLocaleString()} / ${a.maxHp.toLocaleString()} HP (${hpPct}%)`),
              h('small', { class: 'muted', style: 'display:block;margin-top:4px' }, `Clear Loot: ${fmtReward(a.reward)}`))),
          h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px' }, fightBtn, claimBtn),
          a.board.length ? h('div', { style: 'margin-top:10px;border-top:1px solid rgba(255,255,255,.1);padding-top:8px' },
            h('small', { class: 'muted' }, 'Party Damage Board'),
            h('ul', { style: 'list-style:none;padding:0;margin:4px 0 0;display:grid;gap:3px' },
              ...a.board.map((row, idx) =>
                h('li', { style: 'display:flex;justify-content:space-between;font-size:12px' },
                  h('span', {}, `#${idx + 1} ${row.name}`),
                  h('strong', {}, `${row.damage.toLocaleString()} dmg (${row.fights} fight${row.fights === 1 ? '' : 's'})`))))) : null));
    }

    body.append(h('h3', { style: 'margin:8px 0 6px;font-size:14px' }, 'Available Co-Op Party Raids'));
    const list = h('div', { style: 'display:grid;gap:8px' });
    for (const r of st.raids) {
      const canLaunch = !r.locked && (!st.active || st.active.defeated);
      const btn = h('button', {
        class: 'btn sm primary',
        disabled: !canLaunch,
        onclick: async () => {
          try {
            const res = await api.coopStart(r.id);
            toast(res.message);
            render(res.coop);
          } catch (e) {
            toast(e instanceof ApiError ? e.message : 'Could not launch raid');
          }
        },
      }, r.locked ? `Lv ${r.minLevel}+` : 'Launch Party Raid');
      list.append(
        h('div', { class: 'card', style: 'padding:10px;display:flex;gap:10px;align-items:center' },
          h('div', { style: 'width:52px;height:52px;flex:none' }, svg(creatureSvg(r.speciesId))),
          h('div', { style: 'flex:1;min-width:0' },
            h('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:6px' },
              h('strong', {}, `${r.name} (Lv ${r.minLevel}+)`),
              h('small', { class: 'muted' }, `${r.maxHp.toLocaleString()} HP`)),
            h('p', { class: 'muted', style: 'margin:2px 0;font-size:12px' }, r.blurb),
            h('small', { style: 'color:var(--gold2)' }, fmtReward(r.reward))),
          btn));
    }
    body.append(list);
  };

  void api.coop().then(({ coop }) => render(coop)).catch((e) => {
    clear(body);
    body.append(h('p', { class: 'muted' }, e instanceof ApiError ? e.message : 'Could not load Co-Op Raids.'));
  });
}
