/** The patch notes window: pops up on login (unless hidden until the next update) and opens from the News button. */
import { PATCH_NOTES } from '../data/patchNotes';
import { h } from '../dom';
import { closeModal, modal } from './panels';

const HIDE_KEY = 'wb_patch_hidden';   // the update id the player chose to hide until something newer
const SEEN_KEY = 'wb_patch_session';  // shown once per login, not again on a page reload

export const latestPatch = () => PATCH_NOTES[0];

export function openPatchNotes(onClose?: () => void) {
  const latest = latestPatch();
  if (!latest) return;
  let showAll = false;
  const hide = h('input', { type: 'checkbox', checked: localStorage.getItem(HIDE_KEY) === latest.id }) as HTMLInputElement;
  const list = h('div', { class: 'pn-list' });
  const draw = () => {
    list.replaceChildren(...(showAll ? PATCH_NOTES : [latest]).map((n, i) => h('article', { class: `pn-entry${i === 0 ? ' new' : ''}` },
      h('header', {}, h('b', {}, n.title), h('small', {}, n.date), i === 0 ? h('span', { class: 'pn-tag' }, 'New') : null),
      h('ul', {}, ...n.items.map((t) => h('li', {}, t))))));
  };
  draw();
  const older = PATCH_NOTES.length > 1 ? h('button', { class: 'btn small ghost', type: 'button', onclick: () => { showAll = !showAll; older!.textContent = showAll ? 'Latest only' : 'Earlier updates'; draw(); } }, 'Earlier updates') : null;
  const done = () => {
    if (hide.checked) localStorage.setItem(HIDE_KEY, latest.id); else localStorage.removeItem(HIDE_KEY);
    closeModal();
    onClose?.();
  };
  modal('Patch Notes', [list, h('div', { class: 'pn-foot' }, h('label', { class: 'pn-hide' }, hide, 'Don\'t show again until the next update'), older)],
    [['Got it', 'primary', done]]);
}

/** On login: show the latest notes once per visit, unless the player hid this update. Calls `then` afterwards either way. */
export function patchNotesOnLogin(then: () => void) {
  const latest = latestPatch();
  if (!latest || localStorage.getItem(HIDE_KEY) === latest.id || sessionStorage.getItem(SEEN_KEY) === latest.id) { then(); return; }
  sessionStorage.setItem(SEEN_KEY, latest.id);
  openPatchNotes(then);
}

/** A fresh login (or log out): the next arrival in the game shows the notes again. */
export function forgetPatchSeen() { sessionStorage.removeItem(SEEN_KEY); }
