import { CLASSES, ELEMENT_INFO, SPECIES, STARTERS, PASSIVES, type Appearance, type ClassId } from '@wildbond/shared';
import { api, ApiError } from '../api';
import { creatureSvg } from '../art/creatureArt';
import { portraitSvg } from '../art/portrait';
import { chip, clear, h, svg } from '../dom';

function titleArt() {
  return h('div', { class: 'title-art' },
    h('div', { class: 'crew', 'aria-hidden': 'true' }, ...['brookit', 'cindrel', 'sproutle'].map((s, i) => svg(creatureSvg(s, { flip: i === 2 })))),
    h('h1', {}, 'Wildbond'),
    h('p', { class: 'muted' }, 'Tame, train and bond with the creatures of Sunmeadow.'));
}

/** Login / register. Resolves once a session exists. */
export function authScreen(root: HTMLElement): Promise<void> {
  return new Promise((done) => {
    clear(root);
    let mode: 'login' | 'register' = 'login';
    const email = h('input', { type: 'email', autocomplete: 'email', required: true, placeholder: 'you@example.com', id: 'email' });
    const pass = h('input', { type: 'password', autocomplete: 'current-password', required: true, minlength: 8, id: 'password' });
    const err = h('p', { class: 'err', role: 'alert' });
    const submit = h('button', { class: 'btn', type: 'submit' }, 'Enter Sunmeadow');
    const tabs = (['login', 'register'] as const).map((m) => h('button', {
      type: 'button', role: 'tab', 'aria-selected': String(m === mode),
      onclick: () => {
        mode = m;
        tabs.forEach((t, i) => t.setAttribute('aria-selected', String(['login', 'register'][i] === m)));
        pass.setAttribute('autocomplete', m === 'login' ? 'current-password' : 'new-password');
        submit.textContent = m === 'login' ? 'Enter Sunmeadow' : 'Create account';
        err.textContent = '';
      },
    }, m === 'login' ? 'Log in' : 'New tamer'));
    const form = h('form', {
      class: 'auth frame', novalidate: true,
      onsubmit: async (e: Event) => {
        e.preventDefault();
        err.textContent = '';
        if (mode === 'register' && pass.value.length < 8) { err.textContent = 'Password needs at least 8 characters.'; pass.focus(); return; }
        submit.toggleAttribute('disabled', true);
        try {
          if (mode === 'login') await api.login(email.value, pass.value);
          else await api.register(email.value, pass.value);
          done();
        } catch (x) {
          err.textContent = x instanceof ApiError ? x.message : 'Something went wrong.';
        } finally {
          submit.toggleAttribute('disabled', false);
        }
      },
    },
    h('div', { class: 'tabs', role: 'tablist' }, ...tabs),
    h('label', { for: 'email' }, 'Email', email),
    h('label', { for: 'password' }, 'Password', pass),
    err, submit);
    root.append(h('main', { class: 'screen' }, h('div', {}, titleArt(), form)));
    email.focus();
  });
}

const SKINS = ['#f6d3b3', '#f1c39a', '#d9a06e', '#b07a4f', '#8a5a3a', '#5e3b26'];
const HAIRS = ['#2b1d14', '#5a3a1a', '#a0642e', '#e0b050', '#d8d0c8', '#b8402e', '#3a4a8a', '#2f7a4a'];
const OUTFITS = ['#3a7bd5', '#b8452e', '#2f8a4a', '#6a4aa0', '#c9923a', '#2b3045', '#1b6f73', '#a0306a'];
const STYLES: Appearance['hairStyle'][] = ['short', 'long', 'spiky', 'cap'];

/** Character creation: name, class, starter, look. Resolves when the server has created it. */
export function createScreen(root: HTMLElement): Promise<void> {
  return new Promise((done) => {
    clear(root);
    const look: Appearance = { skin: SKINS[1], hair: HAIRS[1], outfit: OUTFITS[0], hairStyle: 'short' };
    let classId: ClassId = 'vanguard';
    let starter: string = STARTERS[0];
    const portrait = h('div', { class: 'portrait', 'aria-label': 'Portrait preview' });
    const drawPortrait = () => { clear(portrait); portrait.append(svg(portraitSvg(look, classId))); };

    const name = h('input', { id: 'cname', maxlength: 16, required: true, autocomplete: 'off', placeholder: '3–16 letters' });
    const err = h('p', { class: 'err', role: 'alert' });

    const pressGroup = <T>(items: T[], current: () => T, set: (v: T) => void, render: (v: T) => HTMLElement) => {
      const btns = items.map((v) => {
        const b = render(v);
        b.setAttribute('aria-pressed', String(v === current()));
        b.addEventListener('click', () => { set(v); btns.forEach((x, i) => x.setAttribute('aria-pressed', String(items[i] === current()))); drawPortrait(); });
        return b;
      });
      return btns;
    };

    const classBtns = pressGroup(Object.keys(CLASSES) as ClassId[], () => classId, (v) => (classId = v), (id) => {
      const c = CLASSES[id];
      return h('button', { type: 'button', class: 'opt', style: `--c:${c.color}` }, h('b', {}, c.name), h('small', {}, `${c.role}. ${c.desc}`));
    });
    const starterBtns = pressGroup([...STARTERS] as string[], () => starter, (v) => (starter = v), (id) => {
      const s = SPECIES[id];
      return h('button', { type: 'button', class: 'opt starter' }, svg(creatureSvg(id)), h('b', {}, s.name),
        chip(ELEMENT_INFO[s.element].name, ELEMENT_INFO[s.element].color), h('small', {}, PASSIVES[s.passive].name + ': ' + PASSIVES[s.passive].desc));
    });
    const swatches = (label: string, list: string[], key: 'skin' | 'hair' | 'outfit') => h('div', {},
      h('h3', {}, label),
      h('div', { class: 'swatches', role: 'group', 'aria-label': label },
        ...pressGroup(list, () => look[key], (v) => (look[key] = v), (c) => h('button', { type: 'button', class: 'sw', style: `--c:${c}`, 'aria-label': `${label} ${c}` }))));
    const styleBtns = pressGroup(STYLES, () => look.hairStyle, (v) => (look.hairStyle = v), (s) => h('button', { type: 'button', class: 'btn small dark' }, s[0].toUpperCase() + s.slice(1)));

    const go = h('button', { class: 'btn', type: 'submit' }, 'Begin your journey');
    const form = h('form', {
      class: 'create frame', novalidate: true,
      onsubmit: async (e: Event) => {
        e.preventDefault();
        err.textContent = '';
        const n = name.value.trim();
        if (!/^[A-Za-z][A-Za-z0-9 _-]{2,15}$/.test(n)) { err.textContent = 'Name: 3–16 characters, start with a letter.'; name.focus(); return; }
        go.toggleAttribute('disabled', true);
        try {
          await api.createCharacter({ name: n, classId, starter, appearance: look });
          done();
        } catch (x) {
          err.textContent = x instanceof ApiError ? (x.status === 409 ? 'That name is taken. Try another.' : x.message) : 'Something went wrong.';
        } finally {
          go.toggleAttribute('disabled', false);
        }
      },
    },
    h('h2', {}, 'Create your tamer'),
    h('div', { class: 'create-grid' },
      h('div', { style: 'display:grid;gap:12px;align-content:start' }, portrait, h('label', { for: 'cname' }, 'Name', name)),
      h('div', { class: 'choices' },
        h('section', {}, h('h3', {}, 'Class'), h('div', { class: 'opt-row' }, ...classBtns)),
        h('section', {}, h('h3', {}, 'First companion'), h('div', { class: 'starters' }, ...starterBtns)),
        h('section', { class: 'look-grid' },
          swatches('Skin', SKINS, 'skin'), swatches('Hair', HAIRS, 'hair'), swatches('Outfit', OUTFITS, 'outfit'),
          h('div', {}, h('h3', {}, 'Hair style'), h('div', { class: 'swatches' }, ...styleBtns))))),
    h('div', { style: 'display:flex;gap:12px;align-items:center;justify-content:flex-end;flex-wrap:wrap' }, err, go));
    drawPortrait();
    root.append(h('main', { class: 'screen' }, form));
    name.focus();
  });
}
