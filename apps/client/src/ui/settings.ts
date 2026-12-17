/**
 * Classic MMORPG Settings window: separate Master, Music, and SFX volume sliders,
 * mute switch, and Weather Particles toggle (persisted on this device).
 */
import { sfx } from '../audio/sfx';
import { h } from '../dom';
import { closeModal, modal } from './panels';

export function openSettingsModal() {
  sfx.open();
  const p = sfx.prefs;

  const sliderRow = (label: string, value: number, onInput: (v: number) => void) => {
    const pct = h('b', { class: 'num' }, `${Math.round(value * 100)}%`);
    const range = h('input', {
      type: 'range', min: '0', max: '100', value: String(Math.round(value * 100)),
      'aria-label': label,
      oninput: (e: Event) => {
        const v = Number((e.target as HTMLInputElement).value) / 100;
        pct.textContent = `${Math.round(v * 100)}%`;
        onInput(v);
      },
    });
    return h('label', { class: 'set-row' }, h('span', {}, label), range, pct);
  };

  const muteToggle = h('input', {
    type: 'checkbox',
    checked: sfx.muted ? 'checked' : undefined,
    onchange: (e: Event) => {
      sfx.setMuted((e.target as HTMLInputElement).checked);
      if (!sfx.muted) sfx.click();
    },
  }) as HTMLInputElement;
  muteToggle.checked = sfx.muted;

  const weatherToggle = h('input', {
    type: 'checkbox',
    onchange: (e: Event) => {
      sfx.setPrefs({ weather: (e.target as HTMLInputElement).checked });
      sfx.click();
    },
  }) as HTMLInputElement;
  weatherToggle.checked = p.weather;

  modal('Settings', [
    h('div', { class: 'set-box' },
      sliderRow('Master Volume', p.master, (v) => sfx.setPrefs({ master: v })),
      sliderRow('Music Volume', p.music, (v) => sfx.setPrefs({ music: v })),
      sliderRow('Sound Effects', p.sfx, (v) => { sfx.setPrefs({ sfx: v }); }),
      h('label', { class: 'set-check' }, muteToggle, h('span', {}, 'Mute all audio')),
      h('label', { class: 'set-check' }, weatherToggle, h('span', {}, 'Show biome weather particles (petals, snow, embers, mist)')),
      h('div', { class: 'row', style: 'margin-top:4px' },
        h('button', { class: 'btn small dark', type: 'button', onclick: () => sfx.fanfare() }, '🔊 Test Sound'))),
  ], [['Done', 'primary', closeModal]]);
}
