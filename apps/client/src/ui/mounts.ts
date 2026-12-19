/**
 * Mounts Stable modal: unlock and ride swift creatures across Wildbond's 3x expanded regions.
 */
import { api, ApiError, type MountsStateView } from '../api';
import { creatureSvg } from '../art/creatureArt';
import { sfx } from '../audio/sfx';
import { clear, h, svg, toast } from '../dom';
import { store } from '../store';

export function mountsModal() {
  document.querySelector('.mounts-modal-bg')?.remove();
  const body = h('div', { class: 'modal-body' }, h('p', { class: 'muted' }, 'Opening the Stable…'));
  const bg = h('div', { class: 'modal-bg mounts-modal-bg' },
    h('div', { class: 'modal frame', style: 'max-width:560px;width:94vw' },
      h('header', { class: 'modal-head', style: 'display:flex;justify-content:space-between;align-items:center' },
        h('h2', {}, 'Mounts Stable'),
        h('button', { class: 'btn small dark', onclick: () => bg.remove() }, '✕')),
      body));
  bg.addEventListener('click', (e) => { if (e.target === bg) bg.remove(); });
  document.body.append(bg);

  const render = (st: MountsStateView) => {
    clear(body);
    const active = st.mounts.find((m) => m.active);
    const indoors = store.char?.mapId === 'tavern_hall';
    body.append(h('p', { class: 'muted', style: 'margin:0 0 8px;font-size:14px' },
      indoors
        ? 'You are inside the Grand Tavern. Mounts automatically dismount indoors — step outside to ride!'
        : active
          ? `Currently riding ${active.name} (+${Math.round((active.speedMult - 1) * 100)}% movement speed). Press V anytime to mount or dismount.`
          : 'Unlock a companion mount to travel 35%–50% faster across the 3× bigger regions. Press V anytime to toggle riding!'));

    const list = h('div', { style: 'display:grid;gap:8px' });
    for (const m of st.mounts) {
      const speedPct = Math.round((m.speedMult - 1) * 100);
      const costText = m.costGold ? `🪙 ${m.costGold.toLocaleString()} Gold` : m.costGems ? `💎 ${m.costGems} Gems` : '';
      let actionBtn: HTMLButtonElement;
      if (m.owned) {
        actionBtn = h('button', {
          class: `btn small${m.active ? ' dark' : ''}`,
          disabled: !m.active && indoors,
          onclick: async () => {
            actionBtn.disabled = true;
            try {
              const r = await api.mountToggle(m.id);
              store.setChar(r.character);
              sfx.click();
              toast(r.message);
              render(r.mounts);
            } catch (e) {
              toast(e instanceof ApiError ? e.message : 'Could not switch mount');
              actionBtn.disabled = false;
            }
          },
        }, m.active ? 'Dismount' : indoors ? 'Outside Only' : 'Ride') as HTMLButtonElement;
      } else {
        const gold = store.char?.wallet.gold ?? 0;
        const gems = store.char?.wallet.gems ?? 0;
        const canAfford = m.costGold ? gold >= m.costGold : m.costGems ? gems >= m.costGems : true;
        actionBtn = h('button', {
          class: 'btn small',
          disabled: m.locked || !canAfford,
          onclick: async () => {
            actionBtn.disabled = true;
            try {
              const r = await api.mountUnlock(m.id);
              store.setChar(r.character);
              sfx.coin();
              toast(r.message);
              render(r.mounts);
            } catch (e) {
              toast(e instanceof ApiError ? e.message : 'Could not unlock mount');
              actionBtn.disabled = false;
            }
          },
        }, m.locked ? `Lv ${m.minLevel}+` : `Unlock · ${costText}`) as HTMLButtonElement;
      }

      list.append(
        h('div', {
          class: 'mount-row',
          style: `display:flex;gap:12px;align-items:center;padding:10px;border-radius:10px;background:#24170e;border:1.5px solid ${m.active ? 'var(--gold2)' : 'var(--edge)'}`,
        },
        h('div', { style: 'width:58px;height:58px;flex:none;display:grid;place-items:center;border-radius:10px;background:radial-gradient(circle at 50% 60%, #4b3421, #160d07)' },
          svg(creatureSvg(m.speciesId, { size: 54 }))),
        h('div', { style: 'flex:1;min-width:0' },
          h('div', { style: 'display:flex;align-items:center;gap:6px;flex-wrap:wrap' },
            h('b', { style: 'font-family:Cinzel,serif;font-size:15px;color:var(--gold2)' }, m.name),
            h('span', { class: 'chip', style: '--c:#2c7a4b;font-size:11px' }, `+${speedPct}% Speed`),
            m.owned ? h('span', { class: 'chip', style: '--c:#5c4524;font-size:11px' }, m.active ? 'Riding' : 'Owned') : null),
          h('p', { class: 'muted', style: 'margin:2px 0 0;font-size:12.5px;line-height:1.3' }, m.blurb),
          !m.owned && m.minLevel > 1 ? h('small', { class: 'muted' }, `Requires Lv ${m.minLevel}`) : null),
        actionBtn));
    }
    body.append(list);
  };

  void api.mounts().then(({ mounts }) => render(mounts)).catch((e) => {
    clear(body);
    body.append(h('p', { class: 'muted' }, e instanceof ApiError ? e.message : 'Could not load mounts.'));
  });
}
