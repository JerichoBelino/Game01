/** Tiny DOM helpers: no framework, just safe element building. */
type Child = Node | string | number | false | null | undefined;
type Attrs = Record<string, string | number | boolean | EventListener | undefined | null>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else if (k === 'style' && typeof v === 'string') el.setAttribute('style', v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  append(el, kids);
  return el;
}

function append(el: Element, kids: (Child | Child[])[]) {
  for (const k of kids.flat()) {
    if (k === false || k === null || k === undefined) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}

/** Parses trusted, code-generated SVG markup (never user text) into a node. */
export function svg(markup: string): Element {
  const t = document.createElement('template');
  t.innerHTML = markup.trim();
  return t.content.firstElementChild!;
}

export function bar(kind: 'hp' | 'mp' | 'xp', cur: number, max: number) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (cur / max) * 100)) : 0;
  const i = h('i', { style: `width:${pct}%${kind === 'hp' && pct < 30 ? ';background:var(--ruby)' : ''}` });
  return h('div', { class: `bar ${kind}`, role: 'progressbar', 'aria-valuenow': Math.round(cur), 'aria-valuemax': max }, i);
}

export function chip(text: string, color: string) {
  return h('span', { class: 'chip', style: `--c:${color}` }, text);
}

export function clear(el: Element) {
  while (el.firstChild) el.firstChild.remove();
}

let toastTimer = 0;
export function toast(text: string) {
  document.querySelector('.toast')?.remove();
  const host = document.querySelector('.stage') ?? document.body;
  const t = h('div', { class: 'toast frame', role: 'status' }, text);
  host.append(t);
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.remove(), 2700);
}
