/**
 * Painted-style item icons drawn as SVG (48×48): gradients, rim light, gloss and a soft drop shadow.
 * Original artwork; each item maps to a shape and a palette.
 */
let uid = 0;

type Shape = 'seal' | 'flask' | 'tonic' | 'shard' | 'pearl' | 'fiber' | 'coil' | 'chip' | 'plume' | 'mote' | 'dust' | 'core' | 'forge'
  | 'blade' | 'sword' | 'staff' | 'spear' | 'coat' | 'vest' | 'mail' | 'anklet' | 'charm' | 'pendant' | 'badge';

const ITEM_ART: Record<string, [Shape, string, string, string?]> = {
  // [shape, main colour, dark colour, accent]
  bond_seal: ['seal', '#c8924a', '#6a3e16', '#7fe08a'],
  great_seal: ['seal', '#7aa6d8', '#24406e', '#b8e8ff'],
  prime_seal: ['seal', '#e8c45a', '#7a5410', '#ff7ad8'],
  potion: ['flask', '#e2443a', '#6e0e0a'],
  hi_potion: ['flask', '#ff6a8a', '#7a0a30', '#ffd0dc'],
  mega_potion: ['flask', '#ffb83a', '#8a3208', '#fff4b0'],
  ether: ['tonic', '#4a8af0', '#122e7a'],
  ember_core: ['core', '#ff8a2a', '#7a1a04', '#ffe08a'],
  ember_shard: ['shard', '#ff7a3a', '#8a1a06', '#ffd27a'],
  tide_pearl: ['pearl', '#bfe8ff', '#3a7aa8', '#ffffff'],
  leaf_fiber: ['fiber', '#7ac04a', '#285a16'],
  spark_coil: ['coil', '#ffd84a', '#7a5a06', '#9af0ff'],
  stone_chip: ['chip', '#a8a090', '#4a4438'],
  wind_plume: ['plume', '#c8ecff', '#4a86b0'],
  sun_mote: ['mote', '#ffe27a', '#c87a10', '#fffbe0'],
  shade_dust: ['dust', '#9a6ae0', '#2a1050', '#e0c8ff'],
  forge_stone: ['forge', '#7a7f88', '#2e3238', '#ff9a3a'],
  wooden_blade: ['blade', '#c8955a', '#5a3614', '#8a6038'],
  iron_sword: ['sword', '#d8dde4', '#5a6270', '#8a5a2a'],
  ember_blade: ['sword', '#ffb27a', '#8a2a0a', '#3a1a0a'],
  storm_staff: ['staff', '#8a5a2a', '#3a2008', '#8ae0ff'],
  coral_spear: ['spear', '#ff8a7a', '#8a2a20', '#6a4a2a'],
  obsidian_maul: ['spear', '#6a5872', '#1a1220', '#ff7a2a'],
  astral_staff: ['staff', '#3a2c6a', '#160c2e', '#ffd86a'],
  traveler_coat: ['coat', '#5a7a4a', '#22341a', '#c8a058'],
  leather_vest: ['vest', '#9a6a3a', '#3e2410', '#d8b070'],
  tideguard_mail: ['mail', '#7ab8d8', '#1e4a6a', '#e0f4ff'],
  gale_cloak: ['coat', '#78c8b8', '#245850', '#e8fff8'],
  starforged_plate: ['mail', '#4a3e78', '#1a1230', '#ffd87a'],
  swift_anklet: ['anklet', '#d8e4f0', '#5a6a80', '#7ae0c8'],
  lucky_charm: ['charm', '#5ac87a', '#145a2a', '#ffe27a'],
  pearl_pendant: ['pendant', '#e8c45a', '#7a5410', '#e8f8ff'],
  storm_crest: ['pendant', '#5a9ae8', '#1e3a7a', '#ffe96b'],
  eclipse_signet: ['anklet', '#9a5af0', '#2a124a', '#ffe28a'],
  ilex_badge: ['badge', '#e8c45a', '#6a4a10', '#4aa85a'],
};

export function itemSvg(itemId: string, size = 40): string {
  const [shape, c1, c2, c3 = '#ffffff'] = ITEM_ART[itemId] ?? ['chip', '#a8a090', '#4a4438'];
  const id = `it${uid++}`;
  const defs = `<defs>
    <linearGradient id="${id}g" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="${mix(c1, '#ffffff', 0.35)}"/><stop offset=".5" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
    <radialGradient id="${id}r" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="${mix(c1, '#ffffff', 0.55)}"/><stop offset=".45" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></radialGradient>
    <radialGradient id="${id}a" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${c3}" stop-opacity=".9"/><stop offset="1" stop-color="${c3}" stop-opacity="0"/></radialGradient>
    <filter id="${id}s" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="1.5" stdDeviation="1.2" flood-color="#000" flood-opacity=".55"/></filter>
  </defs>`;
  const G = `url(#${id}g)`, R = `url(#${id}r)`, A = `url(#${id}a)`, O = '#140a04';
  const gloss = (x: number, y: number, rx: number, ry: number, rot = -30) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#fff" opacity=".45" transform="rotate(${rot} ${x} ${y})"/>`;
  let art = '';
  switch (shape) {
    case 'seal':
      art = `<circle cx="24" cy="24" r="17" fill="${R}" stroke="${O}" stroke-width="1.6"/>
        <circle cx="24" cy="24" r="12.5" fill="none" stroke="${c2}" stroke-width="1.6" opacity=".8"/>
        <circle cx="24" cy="24" r="10" fill="${A}"/>
        <g fill="${c3}"><ellipse cx="24" cy="27" rx="4.2" ry="3.4"/><circle cx="19" cy="22.5" r="1.8"/><circle cx="29" cy="22.5" r="1.8"/><circle cx="21.5" cy="19" r="1.7"/><circle cx="26.5" cy="19" r="1.7"/></g>
        ${[0, 60, 120, 180, 240, 300].map((a) => `<circle cx="${24 + Math.cos((a * Math.PI) / 180) * 15}" cy="${24 + Math.sin((a * Math.PI) / 180) * 15}" r="1.1" fill="${mix(c1, '#ffffff', 0.5)}"/>`).join('')}
        ${gloss(17, 15, 6, 2.6)}`;
      break;
    case 'flask': case 'tonic': {
      const round = shape === 'flask';
      const body = round ? `<path d="M19 9h10v8c5 2 8 6 8 11 0 7-6 12-13 12s-13-5-13-12c0-5 3-9 8-11z"/>` : `<path d="M20 8h8v9l7 16c1 4-2 7-6 7H19c-4 0-7-3-6-7l7-16z"/>`;
      art = `<g fill="#cfe4ea" opacity=".35" stroke="${O}" stroke-width="1.6">${body}</g>
        <path d="${round ? 'M12.5 28c0 6 5 10.5 11.5 10.5S35.5 34 35.5 28c0-1-.1-2-.4-3H12.9c-.3 1-.4 2-.4 3z' : 'M15 30h18l1.8 4c.6 2.6-1.4 4.6-4 4.6H17.2c-2.6 0-4.6-2-4-4.6z'}" fill="${G}"/>
        <ellipse cx="24" cy="${round ? 25.5 : 30.5}" rx="${round ? 11 : 9}" ry="1.6" fill="${mix(c1, '#ffffff', 0.45)}" opacity=".8"/>
        <rect x="18.5" y="5" width="11" height="5" rx="1.5" fill="#8a5a2a" stroke="${O}" stroke-width="1.4"/>
        <circle cx="20" cy="33" r="1.4" fill="#fff" opacity=".6"/><circle cx="27" cy="30" r="1" fill="#fff" opacity=".5"/>
        ${gloss(round ? 16.5 : 18, round ? 23 : 22, 2, 5, 15)}`;
      break;
    }
    case 'shard':
      art = `<circle cx="24" cy="26" r="16" fill="${A}" opacity=".6"/>
        <path d="M24 5l8 14-4 22-9-5-5-16z" fill="${G}" stroke="${O}" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M24 5l-10 15 9 2z" fill="${mix(c1, '#ffffff', 0.4)}" opacity=".8"/><path d="M23 22l5 19 4-22z" fill="${c2}" opacity=".6"/>
        <path d="M33 30l6-4-1 9-5 3z" fill="${G}" stroke="${O}" stroke-width="1.3"/>`;
      break;
    case 'pearl':
      art = `<path d="M7 33c4-10 30-10 34 0-4 6-30 6-34 0z" fill="#e8d8c0" stroke="${O}" stroke-width="1.5"/>
        <path d="M9 33c5 4 25 4 30 0" fill="none" stroke="#a89070" stroke-width="1.2"/>
        <circle cx="24" cy="24" r="10.5" fill="${R}" stroke="${O}" stroke-width="1.4"/>${gloss(20.5, 20, 3.6, 2.2)}`;
      break;
    case 'fiber':
      art = `${[0, 1, 2, 3, 4].map((i) => `<path d="M${10 + i * 3} 40C${12 + i * 4} 26 ${20 + i * 2} 14 ${30 + i * 2} 7" fill="none" stroke="${i % 2 ? c1 : c2}" stroke-width="3" stroke-linecap="round"/>`).join('')}
        <path d="M14 30c6-3 14-3 20 0-6 3-14 3-20 0z" fill="#c8a058" stroke="${O}" stroke-width="1.3"/>
        <path d="M30 9c4 0 7 2 8 5-4 1-8 0-8-5z" fill="${G}" stroke="${O}" stroke-width="1.2"/>`;
      break;
    case 'coil':
      art = `<circle cx="24" cy="24" r="17" fill="${A}" opacity=".5"/>
        ${[0, 1, 2, 3, 4].map((i) => `<ellipse cx="24" cy="${13 + i * 5.5}" rx="10" ry="3.2" fill="none" stroke="${O}" stroke-width="4"/><ellipse cx="24" cy="${13 + i * 5.5}" rx="10" ry="3.2" fill="none" stroke="${G}" stroke-width="2.4"/>`).join('')}
        <path d="M24 4l-3 6h4l-3 6" fill="none" stroke="${c3}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
      break;
    case 'chip':
      art = `<path d="M10 30l6-14 14-4 9 10-3 14-16 3z" fill="${G}" stroke="${O}" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M16 16l14-4 9 10-12 2z" fill="${mix(c1, '#ffffff', 0.3)}"/><path d="M27 24l12-2-3 14z" fill="${c2}" opacity=".6"/>
        <path d="M18 28l5 3M28 30l3-4" stroke="${c2}" stroke-width="1.2"/>`;
      break;
    case 'plume':
      art = `<path d="M12 42C14 28 24 12 38 6c-2 12-8 26-24 34z" fill="${G}" stroke="${O}" stroke-width="1.6"/>
        <path d="M12 42C18 30 26 18 36 9" fill="none" stroke="#fff" stroke-width="1.3" opacity=".8"/>
        ${[0, 1, 2, 3, 4].map((i) => `<path d="M${17 + i * 4} ${34 - i * 5}l${-5 + i * 0.3} ${-2}" stroke="${c2}" stroke-width="1" opacity=".7"/>`).join('')}
        <path d="M6 20c6-2 10 0 14 2M4 28c5-1 8 0 11 2" fill="none" stroke="${c1}" stroke-width="1.4" stroke-linecap="round" opacity=".7"/>`;
      break;
    case 'mote':
      art = `<circle cx="24" cy="24" r="20" fill="${A}"/>
        <path d="M24 8l3 11 11 5-11 4-3 12-3-12-11-4 11-5z" fill="${R}" stroke="${c2}" stroke-width="1"/>
        <circle cx="24" cy="24" r="4" fill="#fff"/>`;
      break;
    case 'dust':
      art = `<path d="M10 38c2-9 8-14 14-14s12 5 14 14z" fill="#6a4a2a" stroke="${O}" stroke-width="1.5"/>
        <path d="M13 36c2-6 6-9 11-9s9 3 11 9z" fill="${G}"/>
        <circle cx="24" cy="18" r="12" fill="${A}" opacity=".7"/>
        ${[[18, 14], [27, 11], [22, 20], [31, 18], [15, 22], [26, 6]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4" fill="${c3}"/>`).join('')}`;
      break;
    case 'core':
      art = `<circle cx="24" cy="24" r="21" fill="${A}"/>
        <circle cx="24" cy="24" r="11" fill="${R}" stroke="${O}" stroke-width="1.6"/>
        <path d="M24 13c3 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-7 1 2 2 3 3 3 0-3-1-4 0-7z" fill="${c3}" opacity=".9"/>
        ${gloss(19.5, 18.5, 3, 1.6)}`;
      break;
    case 'forge':
      art = `<path d="M8 34l4-14 12-6 14 4 3 12-10 8H16z" fill="${G}" stroke="${O}" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M12 20l12-6 14 4-12 5z" fill="${mix(c1, '#ffffff', 0.3)}"/>
        <path d="M16 30l6-4 5 3 6-5" fill="none" stroke="${c3}" stroke-width="2" stroke-linecap="round"/>
        <circle cx="27" cy="29" r="5" fill="${A}" opacity=".7"/>`;
      break;
    case 'blade': case 'sword': {
      const wood = shape === 'blade';
      art = `<g transform="rotate(45 24 24)">
          <path d="M21.5 4h5v${wood ? 26 : 27}h-5z${wood ? '' : 'M21.5 4L24 1l2.5 3z'}" fill="${G}" stroke="${O}" stroke-width="1.5" stroke-linejoin="round"/>
          ${wood ? '' : `<path d="M24 3v27" stroke="#fff" stroke-width="1" opacity=".6"/>`}
          <rect x="15" y="30" width="18" height="4" rx="1.5" fill="${wood ? c3 : '#c8a048'}" stroke="${O}" stroke-width="1.4"/>
          <rect x="22" y="34" width="4" height="8" fill="${c3}" stroke="${O}" stroke-width="1.3"/>
          <circle cx="24" cy="44" r="2.6" fill="${wood ? c3 : '#c8a048'}" stroke="${O}" stroke-width="1.3"/>
        </g>`;
      break;
    }
    case 'staff':
      art = `<path d="M13 44L31 14" stroke="${O}" stroke-width="5" stroke-linecap="round"/><path d="M13 44L31 14" stroke="${G}" stroke-width="3" stroke-linecap="round"/>
        <circle cx="33" cy="11" r="9" fill="${A}"/>
        <path d="M33 3l4 8-4 8-4-8z" fill="${c3}" stroke="${O}" stroke-width="1.3"/>
        <path d="M27 15c2 3 7 3 9 0" fill="none" stroke="#c8a048" stroke-width="2"/>`;
      break;
    case 'spear':
      art = `<path d="M9 43L33 13" stroke="${O}" stroke-width="4.5" stroke-linecap="round"/><path d="M9 43L33 13" stroke="${c3}" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M31 15l2-11 9 4-6 9z" fill="${G}" stroke="${O}" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M30 18c-3-1-4-4-3-6M33 19c2 2 5 2 6 0" fill="none" stroke="${c1}" stroke-width="1.6" stroke-linecap="round"/>`;
      break;
    case 'coat': case 'vest': case 'mail': {
      const sleeves = shape !== 'vest';
      art = `<path d="M17 7l7 4 7-4 7 4${sleeves ? ' 6 14-5 3-4-8' : ' -1 6'}v24H15V${sleeves ? 20 : 17}${sleeves ? 'l-4 8-5-3 6-14z' : 'l-1-6z'}" fill="${G}" stroke="${O}" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M24 11v30" stroke="${c2}" stroke-width="1.4"/>
        ${shape === 'mail' ? [16, 21, 26, 31, 36].map((y) => `<path d="M16 ${y}q2 2 4 0q2 2 4 0q2 2 4 0q2 2 4 0" fill="none" stroke="${c3}" stroke-width=".9" opacity=".7"/>`).join('') : ''}
        <path d="M15 33h18" stroke="${c3}" stroke-width="2.4"/><rect x="22" y="31.5" width="4" height="3.4" fill="${c3}" stroke="${O}" stroke-width=".8"/>
        ${[16, 21, 26].map((y) => `<circle cx="26" cy="${y}" r="1" fill="${c3}"/>`).join('')}
        ${gloss(19, 17, 2, 5, 10)}`;
      break;
    }
    case 'anklet':
      art = `<ellipse cx="24" cy="26" rx="15" ry="9" fill="none" stroke="${O}" stroke-width="5"/><ellipse cx="24" cy="26" rx="15" ry="9" fill="none" stroke="${G}" stroke-width="3"/>
        <path d="M12 17c-4-6 0-10 4-10-1 4 1 6 3 7" fill="${c3}" stroke="${O}" stroke-width="1.2"/><path d="M36 17c4-6 0-10-4-10 1 4-1 6-3 7" fill="${c3}" stroke="${O}" stroke-width="1.2"/>
        <circle cx="24" cy="35" r="3" fill="${c3}" stroke="${O}" stroke-width="1.2"/>`;
      break;
    case 'charm':
      art = `<path d="M24 4v8" stroke="#8a6a3a" stroke-width="1.6"/>
        ${[0, 90, 180, 270].map((a) => `<circle cx="${24 + Math.cos((a * Math.PI) / 180) * 6.5}" cy="${26 + Math.sin((a * Math.PI) / 180) * 6.5}" r="7" fill="${R}" stroke="${O}" stroke-width="1.4"/>`).join('')}
        <path d="M24 26l6 14" stroke="${c2}" stroke-width="2.4" stroke-linecap="round"/><circle cx="24" cy="26" r="2.6" fill="${c3}"/>`;
      break;
    case 'pendant':
      art = `<path d="M10 6c2 12 8 17 14 18 6-1 12-6 14-18" fill="none" stroke="${c1}" stroke-width="1.6" stroke-dasharray="2 1.4"/>
        <path d="M24 22l9 6-9 14-9-14z" fill="${G}" stroke="${O}" stroke-width="1.5" stroke-linejoin="round"/>
        <circle cx="24" cy="31" r="4.8" fill="${c3}" stroke="${O}" stroke-width="1"/>${gloss(22.5, 29.5, 1.6, 1)}`;
      break;
    case 'badge':
      art = `<path d="M24 4l17 6v12c0 10-7 17-17 22C14 39 7 32 7 22V10z" fill="${G}" stroke="${O}" stroke-width="1.6"/>
        <path d="M24 9l12 4v9c0 7-5 12-12 16-7-4-12-9-12-16v-9z" fill="${c2}" opacity=".55"/>
        <path d="M24 14c6 4 7 11 0 19-7-8-6-15 0-19z" fill="${c3}" stroke="${O}" stroke-width="1.1"/><path d="M24 15v18" stroke="${O}" stroke-width=".9"/>`;
      break;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true">${defs}<g filter="url(#${id}s)">${art}</g></svg>`;
}

function mix(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
