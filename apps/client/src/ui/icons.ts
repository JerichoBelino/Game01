/** Hand-drawn HUD glyphs (24×24, filled with currentColor plus a dark inner line). Original artwork. */
const P: Record<string, string> = {
  // a closed visor helm
  character: '<path d="M12 2.5c-4.6 0-7.5 3.3-7.5 8v4.2l2.3 3.3h10.4l2.3-3.3V10.5c0-4.7-2.9-8-7.5-8z"/><path fill="#1a0f08" d="M6.6 10.6h10.8v1.9H13v4.6h-2v-4.6H6.6z"/><path d="M8 19h8l-1 2.5H9z"/>',
  // a paw print
  pets: '<ellipse cx="12" cy="16" rx="5" ry="4.2"/><ellipse cx="6" cy="10.5" rx="2.1" ry="2.7"/><ellipse cx="18" cy="10.5" rx="2.1" ry="2.7"/><ellipse cx="9.3" cy="6" rx="2.1" ry="2.8"/><ellipse cx="14.7" cy="6" rx="2.1" ry="2.8"/>',
  // a battle standard over crossed lines
  formation: '<path d="M5 2.5h1.8v19H5z"/><path d="M6.8 3.5h11.7l-2.6 3.8 2.6 3.8H6.8z"/><circle cx="12" cy="17" r="1.6"/><circle cx="16.5" cy="15" r="1.6"/><circle cx="16.5" cy="19.5" r="1.6"/><circle cx="20.5" cy="17" r="1.6"/>',
  // a drawstring pouch
  bag: '<path d="M8.5 4.5h7l-1.6 3.2c3.6 1.4 6.1 4.6 6.1 8.5 0 3.4-2.6 5.3-8 5.3s-8-1.9-8-5.3c0-3.9 2.5-7.1 6.1-8.5z"/><path fill="#1a0f08" d="M8.6 8.3h6.8v1.4H8.6z"/><circle fill="#1a0f08" cx="12" cy="15" r="1.7"/>',
  // a bound tome
  dex: '<path d="M4 4c3-1 5.7-.6 8 1 2.3-1.6 5-2 8-1v15c-3-1-5.7-.6-8 1-2.3-1.6-5-2-8-1z"/><path fill="#1a0f08" d="M11.3 5.6h1.4v13.6h-1.4z"/><path fill="#1a0f08" d="M6 8h3.8v1.2H6zM6 11h3.8v1.2H6zM14.2 8H18v1.2h-3.8zM14.2 11H18v1.2h-3.8z"/>',
  // a rolled scroll
  quests: '<path d="M6 3.5h11a2.5 2.5 0 0 1 0 5h-1v10.5a2.5 2.5 0 0 1-2.5 2.5H5a2.5 2.5 0 0 1 0-5h1z"/><path fill="#1a0f08" d="M8.5 7.5h5v1.2h-5zM8.5 10.5h5v1.2h-5zM8.5 13.5h4v1.2h-4z"/>',
  // a faceted crystal with sparks
  summon: '<path d="M12 2l5 6-5 14-5-14z"/><path fill="#1a0f08" d="M12 4.5l2.6 3.5H9.4z" opacity=".55"/><path d="M3 5l1 2 2 1-2 1-1 2-1-2-2-1 2-1zM20 13l.8 1.6 1.6.8-1.6.8-.8 1.6-.8-1.6-1.6-.8 1.6-.8z"/>',
  // two hooded figures
  social: '<circle cx="8.5" cy="7.5" r="3.3"/><path d="M2.5 20c0-4 2.7-6.8 6-6.8s6 2.8 6 6.8z"/><circle cx="16.5" cy="6.5" r="2.8" opacity=".85"/><path d="M13.5 12.7c.9-.5 1.9-.8 3-.8 3 0 5.2 2.5 5.2 6.1h-5.5c0-2-.9-3.9-2.7-5.3z" opacity=".85"/>',
  // two crossed swords over a round shield
  hall: '<circle cx="12" cy="13" r="6.2"/><path fill="#1a0f08" d="M12 8.6l1.3 2.7 3 .4-2.2 2.1.5 3-2.6-1.4-2.6 1.4.5-3-2.2-2.1 3-.4z" opacity=".7"/><path d="M3.2 2.5l2.2.3 9.6 9.6-1.6 1.6L3.8 4.4zM20.8 2.5l-2.2.3L9 12.4l1.6 1.6 9.6-9.6zM2.8 18.6l2.6-2.6 1.4 1.4-2.6 2.6zM21.2 18.6 18.6 16l-1.4 1.4 2.6 2.6z"/>',
  // a laurel cup
  awards: '<path d="M7 3h10v4.5a5 5 0 0 1-10 0z"/><path d="M7 4.5H3.5c0 3.2 1.5 5 4 5.3M17 4.5h3.5c0 3.2-1.5 5-4 5.3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10.8 12.3h2.4v4.2h-2.4z"/><path d="M7.5 17h9v4h-9z"/>',
  // a folded map with a route
  map: '<path d="M3 5.5l5.5-2 7 2 5.5-2v15l-5.5 2-7-2-5.5 2z"/><path fill="#1a0f08" d="M8.5 3.5v15l-1.2.4V3.9zM15.5 5.5v15l1.2-.4V5.1z" opacity=".5"/><path fill="none" stroke="#1a0f08" stroke-width="1.3" stroke-dasharray="2 1.6" d="M5.5 15c2-3 4-1 6-4s4-2 6.5-5"/>',
  // a calendar page with a ribboned gift mark
  daily: '<path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h13A2.5 2.5 0 0 1 21 6.5v12a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18.5z"/><path d="M7 2h2v4H7zM15 2h2v4h-2z"/><path fill="#1a0f08" d="M5 9h14v1.3H5z"/><path fill="#1a0f08" d="M8.5 12.5h7v5.5h-7z"/><path d="M11.3 12.5h1.4v5.5h-1.4z"/>',
  // an unrolled notice with a wax seal
  news: '<path d="M5 3h11l3 3v15H5z"/><path fill="#1a0f08" d="M8 7h7v1.4H8zM8 10h8v1.4H8zM8 13h5v1.4H8z" opacity=".75"/><circle cx="16" cy="17.5" r="2.6" fill="#c0392b"/>',
  // a horn speaker with sound waves
  sound: '<path d="M3 9h4l5-4.5v15L7 15H3z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  // the same speaker, crossed out
  muted: '<path d="M3 9h4l5-4.5v15L7 15H3z"/><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M15.5 9.5l5 5M20.5 9.5l-5 5"/>',
  // an arched doorway with an arrow
  logout: '<path d="M4 21V8a6 6 0 0 1 12 0v2h-2V8a4 4 0 0 0-8 0v13z"/><path d="M11 13h7.5l-2.2-2.2 1.4-1.4 4.6 4.6-4.6 4.6-1.4-1.4 2.2-2.2H11z"/>',
  gold: '<circle cx="12" cy="12" r="9" fill="#e8b84a"/><circle cx="12" cy="12" r="6.6" fill="#c38a22"/><path fill="#ffe7a0" d="M10.6 7.5h2.8v9h-2.8z"/>',
  gems: '<path fill="#5ad0ff" d="M6 4h12l4 5.5L12 21 2 9.5z"/><path fill="#b8f0ff" d="M6 4h12l-6 5.5z"/><path fill="#2a90c8" d="M12 21 7 9.5h10z"/>',
  seal: '<circle cx="12" cy="12" r="9" fill="#b06ad8"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="#f0d8ff" stroke-width="1.8"/><circle cx="12" cy="12" r="1.8" fill="#f0d8ff"/>',
  potion: '<path fill="#8a6a4a" d="M9.5 2.5h5v2h-5z"/><path fill="#d84a4a" d="M10 4.5h4v3.4c3 1.1 5 3.8 5 6.9 0 4-3.2 6.7-7 6.7s-7-2.7-7-6.7c0-3.1 2-5.8 5-6.9z"/><ellipse cx="9.5" cy="13" rx="1.4" ry="2.4" fill="#ffb0a0"/>',
  team: '<g fill="#e8c878"><ellipse cx="12" cy="16" rx="5" ry="4.2"/><ellipse cx="6" cy="10.5" rx="2.1" ry="2.7"/><ellipse cx="18" cy="10.5" rx="2.1" ry="2.7"/><ellipse cx="9.3" cy="6" rx="2.1" ry="2.8"/><ellipse cx="14.7" cy="6" rx="2.1" ry="2.8"/></g>',
};

export function icon(name: string): SVGSVGElement {
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${P[name] ?? ''}</svg>`;
  return t.content.firstElementChild as SVGSVGElement;
}
