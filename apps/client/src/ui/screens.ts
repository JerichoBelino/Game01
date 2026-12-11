import { CLASSES, ELEMENT_INFO, HEROES, SPECIES, STARTERS, PASSIVES, type Appearance, type ClassId, type HeroDef } from '@wildbond/shared';
import { api, ApiError } from '../api';
import { creatureSvg } from '../art/creatureArt';
import { chibiSvg, playerChibi } from '../art/chibi';
import { heroCard } from '../art/heroArt';
import { chip, clear, h, svg } from '../dom';
import meadowBackdrop from '../art/backdrops/meadow.webp';

// the painted meadow behind the title and creation screens
document.documentElement.style.setProperty('--backdrop', `url(${meadowBackdrop})`);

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

/** Full-body art for a hero: their painting, or a drawn figure in their colours until it exists. */
function heroFigure(hd: HeroDef): Element {
  const url = heroCard(hd.id);
  if (url) return h('img', { src: url, alt: '', draggable: 'false' });
  return svg(chibiSvg(playerChibi(hd.look, hd.classId), 'down', 0, 2));
}

/** Character creation: pick a hero (which sets the class), name them, pick a first companion. */
export function createScreen(root: HTMLElement): Promise<void> {
  return new Promise((done) => {
    clear(root);
    const heroes = Object.values(HEROES);
    let hero: HeroDef = heroes[0];
    let starter: string = STARTERS[0];
    const showcase = h('div', { class: 'hero-show', 'aria-live': 'polite' });
    const drawShowcase = () => {
      const c = CLASSES[hero.classId];
      clear(showcase);
      showcase.style.setProperty('--c', c.color);
      showcase.append(h('div', { class: 'hero-art' }, heroFigure(hero)),
        h('div', { class: 'hero-info' }, h('b', {}, hero.name), chip(c.name, c.color), h('p', {}, hero.blurb), h('small', { class: 'muted' }, `${c.role}. ${c.desc}`)));
    };

    const name = h('input', { id: 'cname', maxlength: 16, required: true, autocomplete: 'off', placeholder: '3–16 letters' });
    const err = h('p', { class: 'err', role: 'alert' });

    const pressGroup = <T>(items: T[], current: () => T, set: (v: T) => void, render: (v: T) => HTMLElement) => {
      const btns = items.map((v) => {
        const b = render(v);
        b.setAttribute('aria-pressed', String(v === current()));
        b.addEventListener('click', () => { set(v); btns.forEach((x, i) => x.setAttribute('aria-pressed', String(items[i] === current()))); drawShowcase(); });
        return b;
      });
      return btns;
    };

    const heroBtns = pressGroup(heroes, () => hero, (v) => (hero = v), (hd) => {
      const c = CLASSES[hd.classId];
      return h('button', { type: 'button', class: 'hero-card', style: `--c:${c.color}`, 'aria-label': `${hd.name}, ${c.name}` },
        h('span', { class: 'hc-art' }, heroFigure(hd)), h('b', {}, hd.name), h('small', {}, c.name));
    });
    const starterBtns = pressGroup([...STARTERS] as string[], () => starter, (v) => (starter = v), (id) => {
      const s = SPECIES[id];
      return h('button', { type: 'button', class: 'opt starter' }, svg(creatureSvg(id)), h('b', {}, s.name),
        chip(ELEMENT_INFO[s.element].name, ELEMENT_INFO[s.element].color), h('small', {}, PASSIVES[s.passive].name + ': ' + PASSIVES[s.passive].desc));
    });
    const lookOf = (): Appearance => ({ ...hero.look, hero: hero.id });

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
          await api.createCharacter({ name: n, classId: hero.classId as ClassId, starter, appearance: lookOf() });
          done();
        } catch (x) {
          err.textContent = x instanceof ApiError ? (x.status === 409 ? 'That name is taken. Try another.' : x.message) : 'Something went wrong.';
        } finally {
          go.toggleAttribute('disabled', false);
        }
      },
    },
    h('h2', {}, 'Choose your hero'),
    h('div', { class: 'create-grid' },
      h('div', { style: 'display:grid;gap:12px;align-content:start' }, showcase, h('label', { for: 'cname' }, 'Name', name)),
      h('div', { class: 'choices' },
        h('section', {}, h('h3', {}, 'Hero'), h('div', { class: 'hero-grid', role: 'group', 'aria-label': 'Heroes' }, ...heroBtns)),
        h('section', {}, h('h3', {}, 'First companion'), h('div', { class: 'starters' }, ...starterBtns)))),
    h('div', { style: 'display:flex;gap:12px;align-items:center;justify-content:flex-end;flex-wrap:wrap' }, err, go));
    drawShowcase();
    root.append(h('main', { class: 'screen' }, form));
    name.focus();
  });
}
