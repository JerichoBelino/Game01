/**
 * Chibi-style people (big head, anime eyes, layered hair, class outfits), drawn as SVG.
 * One function covers the player (from their appearance + class) and every NPC.
 */
export type Facing = 'up' | 'down' | 'left' | 'right';
export type HairStyle = 'short' | 'long' | 'spiky' | 'cap' | 'bun' | 'wizard';
export type Gear = 'vanguard' | 'mystic' | 'striker' | 'beastcaller' | 'elder' | 'sage' | 'merchant' | 'warden';

export interface ChibiLook {
  skin: string;
  hair: string;
  outfit: string;
  hairStyle: HairStyle;
  gear: Gear;
  eyes?: string;
  beard?: boolean;
}

export function shade(hex: string, amt: number) {
  const n = Number.parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => ch(v).toString(16).padStart(2, '0')).join('');
}

const W = 80, H = 120;
const HX = 40, HY = 46, HR = 22; // head

/** frame 0 = standing, 1 = mid-step. `scale` sets the raster size (width = 80 × scale). */
export function chibiSvg(l: ChibiLook, facing: Facing, frame = 0, scale = 2): string {
  const side = facing === 'left' || facing === 'right';
  const back = facing === 'up';
  const hair = l.hair, hairD = shade(hair, -0.3), hairL = shade(hair, 0.35);
  const out = l.outfit, outD = shade(out, -0.3), outL = shade(out, 0.3);
  const skin = l.skin, skinD = shade(skin, -0.15);
  const eyes = l.eyes ?? shade(out, -0.1);
  const robe = l.gear === 'mystic' || l.gear === 'sage' || l.gear === 'elder';
  const caped = l.gear === 'beastcaller' || l.gear === 'warden' || l.gear === 'sage';
  let s = '';

  // ---------- shadow
  s += `<ellipse cx="40" cy="114" rx="17" ry="4.5" fill="#000" opacity=".28"/>`;

  // ---------- behind the body: cape and long hair
  if (caped) {
    const cc = l.gear === 'warden' ? '#1b6f73' : l.gear === 'sage' ? '#3a2a6a' : shade(out, -0.45);
    s += `<path d="M24,66 Q40,60 56,66 L${back ? 62 : 60},${back ? 108 : 104} Q40,${back ? 114 : 108} ${back ? 18 : 20},${back ? 108 : 104} Z" fill="${cc}"/>`;
  }
  if (l.hairStyle === 'long' || l.hairStyle === 'wizard') {
    s += `<path d="M${HX - HR - 2},${HY} Q${HX - HR - 6},${HY + 34} ${HX - 12},${HY + 40} L${HX + 12},${HY + 40} Q${HX + HR + 6},${HY + 34} ${HX + HR + 2},${HY} Z" fill="${hairD}"/>`;
  }

  // ---------- legs (step frame swaps which leg is forward)
  const la = frame ? -3 : 0, lb = frame ? 2 : 0;
  const boot = shade(out, -0.55);
  if (!robe) {
    s += `<rect x="31" y="${93 + la}" width="8" height="${17 - la}" rx="3" fill="${shade('#3a3a52', 0)}"/><rect x="41" y="${93 + lb}" width="8" height="${17 - lb}" rx="3" fill="#3a3a52"/>`;
    s += `<rect x="30" y="${105}" width="10" height="7" rx="3" fill="${boot}"/><rect x="40" y="${105 + (frame ? 1 : 0)}" width="10" height="7" rx="3" fill="${boot}"/>`;
  } else {
    s += `<rect x="31" y="${104 + la}" width="8" height="8" rx="3" fill="${boot}"/><rect x="41" y="${104 + lb}" width="8" height="8" rx="3" fill="${boot}"/>`;
  }

  // ---------- body
  const hem = robe ? 106 : 96;
  s += `<path d="M27,66 Q40,61 53,66 L${robe ? 58 : 55},${hem} Q40,${hem + 4} ${robe ? 22 : 25},${hem} Z" fill="${out}"/>`;
  if (!back) {
    s += `<path d="M37,64 L40,72 L43,64 Z" fill="${skin}"/>`;
    s += `<path d="M38,72 L42,72 L42,${hem - 2} L38,${hem - 2} Z" fill="${outL}" opacity=".55"/>`;
    s += `<path d="M27,66 Q40,61 53,66 L52,70 Q40,66 28,70 Z" fill="${outD}"/>`;
  }
  s += `<rect x="${robe ? 25 : 27}" y="83" width="${robe ? 30 : 26}" height="4" fill="#5a3a22"/><rect x="38" y="82.5" width="4" height="5" rx="1" fill="#e2b85c"/>`;
  if (l.gear === 'merchant' && !back) s += `<path d="M30,74 L50,74 L52,98 L28,98 Z" fill="#e8dcc0"/><rect x="30" y="74" width="20" height="3" fill="#c9b493"/>`;

  // ---------- arms (behind the shield/staff)
  const armY = 76;
  s += `<ellipse cx="25" cy="${armY}" rx="5" ry="11" fill="${outD}"/><ellipse cx="55" cy="${armY}" rx="5" ry="11" fill="${outD}"/>`;
  s += `<circle cx="25" cy="${armY + 10}" r="4" fill="${skin}"/><circle cx="55" cy="${armY + 10}" r="4" fill="${skin}"/>`;

  // ---------- class gear
  if (l.gear === 'vanguard') {
    s += `<ellipse cx="26" cy="67" rx="7" ry="5" fill="#c9d2dc"/><ellipse cx="54" cy="67" rx="7" ry="5" fill="#aab4be"/>`;
    if (!back) s += `<path d="M14,74 L32,74 L32,88 Q23,98 14,88 Z" fill="#8a9aa8" stroke="#e2b85c" stroke-width="2"/><path d="M23,77 L23,92 M17,82 L29,82" stroke="#e2b85c" stroke-width="2"/>`;
  }
  if (l.gear === 'mystic' || l.gear === 'sage') {
    s += `<rect x="58" y="52" width="3.5" height="60" rx="1.5" fill="#7a4e2a"/><circle cx="59.8" cy="50" r="6" fill="${l.gear === 'sage' ? '#c8a8ff' : '#8fe6ff'}" opacity=".45"/><circle cx="59.8" cy="50" r="4" fill="${l.gear === 'sage' ? '#e8d8ff' : '#d8fbff'}"/>`;
  }
  if (l.gear === 'striker') {
    s += `<path d="M53,90 L72,${back ? 62 : 66}" stroke="#d8e0e8" stroke-width="3.5" stroke-linecap="round"/><path d="M51,93 L56,87" stroke="#e2b85c" stroke-width="4" stroke-linecap="round"/>`;
    if (!back) s += `<path d="M30,65 Q40,71 50,65 L50,69 Q40,75 30,69 Z" fill="#c8392b"/><path d="M48,67 Q60,70 64,${78 + (frame ? 3 : 0)}" stroke="#c8392b" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  }
  if (l.gear === 'beastcaller' && !back) {
    s += `<circle cx="47" cy="90" r="4" fill="#e2b85c"/><circle cx="47" cy="91" r="1.5" fill="#5a3a22"/><path d="M33,70 L36,64 L39,70 Z" fill="#f5d98c"/>`;
  }
  if (l.gear === 'warden') {
    s += `<path d="M55,88 L68,58" stroke="#c9d2dc" stroke-width="3" stroke-linecap="round"/><path d="M52,90 L58,84" stroke="#7a4e2a" stroke-width="4" stroke-linecap="round"/>`;
  }
  if (l.gear === 'elder') s += `<path d="M58,86 Q60,98 58,112" stroke="#7a4e2a" stroke-width="3" fill="none"/><path d="M54,86 Q58,80 62,86" stroke="#7a4e2a" stroke-width="3" fill="none"/>`;

  // ---------- head
  s += `<rect x="36" y="60" width="8" height="6" fill="${skinD}"/>`;
  if (!back) s += `<ellipse cx="${side ? 30 : 18}" cy="50" rx="3.5" ry="5" fill="${skinD}"/>${side ? '' : `<ellipse cx="62" cy="50" rx="3.5" ry="5" fill="${skinD}"/>`}`;
  s += `<ellipse cx="${HX}" cy="${HY}" rx="${HR}" ry="${HR - 1}" fill="${skin}"/>`;

  if (back) {
    // back of the head: all hair
    s += `<ellipse cx="${HX}" cy="${HY - 1}" rx="${HR + 1.5}" ry="${HR}" fill="${hair}"/>`;
    s += `<path d="M${HX - HR},${HY + 4} Q${HX},${HY + 18} ${HX + HR},${HY + 4} L${HX + HR},${HY + 8} Q${HX},${HY + 22} ${HX - HR},${HY + 8} Z" fill="${hairD}"/>`;
  } else {
    // face
    const ex = side ? [45, 55] : [31, 49];
    const ew = side ? [4.4, 3] : [4.6, 4.6];
    ex.forEach((x, i) => {
      const w = ew[i];
      s += `<ellipse cx="${x}" cy="50" rx="${w}" ry="5.8" fill="#fff"/>`;
      s += `<ellipse cx="${x + (side ? 0.6 : 0)}" cy="50.8" rx="${w * 0.8}" ry="4.9" fill="${eyes}"/>`;
      s += `<ellipse cx="${x + (side ? 0.6 : 0)}" cy="51.6" rx="${w * 0.4}" ry="2.7" fill="#1a1424"/>`;
      s += `<circle cx="${x - w * 0.3}" cy="48" r="1.5" fill="#fff"/><circle cx="${x + w * 0.3}" cy="53" r=".8" fill="#fff"/>`;
      s += `<path d="M${x - w - 0.6},46.5 Q${x},${42.8} ${x + w + 0.6},46.5" stroke="#2a1a14" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
    });
    const mx = side ? 51 : 40;
    s += `<path d="M${mx - 2.2},58.5 Q${mx},60.6 ${mx + 2.2},58.5" stroke="#8a3a2a" stroke-width="1.4" fill="none" stroke-linecap="round"/>`;
    s += `<ellipse cx="${side ? 41 : 27}" cy="56" rx="3.6" ry="2" fill="#ff8a9a" opacity=".5"/>`;
    if (!side) s += `<ellipse cx="53" cy="56" rx="3.6" ry="2" fill="#ff8a9a" opacity=".5"/>`;
    if (l.beard) s += `<path d="M${side ? 34 : 24},54 Q${side ? 46 : 40},${78} ${side ? 60 : 56},54 Q${side ? 50 : 40},62 ${side ? 34 : 24},54 Z" fill="${hairL}"/>`;
  }

  // ---------- front hair by style
  const bangs = `<path d="M${HX - HR - 1},${HY + 4} C${HX - HR - 3},${HY - 20} ${HX - 10},${HY - 26} ${HX},${HY - 26} C${HX + 12},${HY - 26} ${HX + HR + 3},${HY - 20} ${HX + HR + 1},${HY + 4} L${HX + 16},${HY - 6} L${HX + 13},${HY + 1} L${HX + 8},${HY - 9} L${HX + 4},${HY - 1} L${HX},${HY - 10} L${HX - 5},${HY - 1} L${HX - 9},${HY - 9} L${HX - 14},${HY + 1} L${HX - 17},${HY - 6} Z" fill="${hair}"/>`;
  const shine = `<path d="M${HX - 13},${HY - 17} Q${HX - 2},${HY - 23} ${HX + 9},${HY - 18}" stroke="${hairL}" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".8"/>`;
  if (!back) {
    if (l.hairStyle === 'spiky') {
      s += `<path d="M${HX - HR - 2},${HY + 2} L${HX - 30},${HY - 20} L${HX - 16},${HY - 18} L${HX - 18},${HY - 34} L${HX - 4},${HY - 24} L${HX + 2},${HY - 40} L${HX + 8},${HY - 24} L${HX + 22},${HY - 34} L${HX + 18},${HY - 16} L${HX + 31},${HY - 18} L${HX + HR + 2},${HY + 2} Z" fill="${hair}"/>`;
      s += bangs + shine;
    } else if (l.hairStyle === 'cap') {
      s += bangs;
      s += `<path d="M${HX - HR - 1},${HY - 6} C${HX - HR},${HY - 30} ${HX + HR},${HY - 30} ${HX + HR + 1},${HY - 6} Z" fill="${out}"/>`;
      s += `<path d="M${side ? HX : HX - 16},${HY - 7} Q${side ? HX + 30 : HX},${HY - 2} ${side ? HX + 32 : HX + 16},${HY - 7} Z" fill="${outD}"/>`;
      s += `<circle cx="${HX}" cy="${HY - 26}" r="2.5" fill="${outL}"/>`;
    } else if (l.hairStyle === 'bun') {
      s += `<circle cx="${HX}" cy="${HY - 26}" r="8" fill="${hair}"/>` + bangs + shine;
    } else if (l.hairStyle === 'wizard') {
      s += bangs;
      s += `<path d="M${HX - HR - 6},${HY - 8} Q${HX},${HY - 2} ${HX + HR + 6},${HY - 8} L${HX + 12},${HY - 14} L${HX + 6},${HY - 46} L${HX - 12},${HY - 14} Z" fill="#4a3a8a"/><path d="M${HX - HR - 6},${HY - 8} Q${HX},${HY - 2} ${HX + HR + 6},${HY - 8} Q${HX},${HY - 12} ${HX - HR - 6},${HY - 8} Z" fill="#3a2a6a"/><circle cx="${HX + 6}" cy="${HY - 46}" r="2.5" fill="#f5d98c"/>`;
    } else {
      s += bangs + shine;
      if (l.hairStyle === 'long') s += `<path d="M${HX - HR - 1},${HY} Q${HX - HR - 4},${HY + 18} ${HX - HR + 2},${HY + 22} L${HX - HR + 5},${HY + 2} Z" fill="${hair}"/><path d="M${HX + HR + 1},${HY} Q${HX + HR + 4},${HY + 18} ${HX + HR - 2},${HY + 22} L${HX + HR - 5},${HY + 2} Z" fill="${hair}"/>`;
    }
  } else if (l.hairStyle === 'spiky') {
    s += `<path d="M${HX - HR - 2},${HY} L${HX - 28},${HY - 22} L${HX - 16},${HY - 20} L${HX - 14},${HY - 36} L${HX},${HY - 26} L${HX + 6},${HY - 40} L${HX + 12},${HY - 24} L${HX + 26},${HY - 30} L${HX + HR + 2},${HY} Z" fill="${hair}"/>`;
  } else if (l.hairStyle === 'cap') {
    s += `<path d="M${HX - HR - 1},${HY - 4} C${HX - HR},${HY - 30} ${HX + HR},${HY - 30} ${HX + HR + 1},${HY - 4} Z" fill="${out}"/>`;
  } else if (l.hairStyle === 'bun') {
    s += `<circle cx="${HX}" cy="${HY - 22}" r="8" fill="${hairD}"/>`;
  } else if (l.hairStyle === 'wizard') {
    s += `<path d="M${HX - HR - 6},${HY - 8} Q${HX},${HY - 2} ${HX + HR + 6},${HY - 8} L${HX + 12},${HY - 14} L${HX + 6},${HY - 46} L${HX - 12},${HY - 14} Z" fill="#4a3a8a"/>`;
  }
  if (l.gear === 'warden' && !back) s += [-14, -5, 5, 14].map((dx, i) => `<ellipse cx="${HX + dx}" cy="${HY - 22 - (i === 1 || i === 2 ? 3 : 0)}" rx="4" ry="7" transform="rotate(${dx * 2} ${HX + dx} ${HY - 22})" fill="${i % 2 ? '#3f9c3c' : '#5fb84a'}"/>`).join('');

  const flip = facing === 'left' ? ` transform="translate(${W} 0) scale(-1 1)"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * scale}" height="${H * scale}"><g${flip}>${s}</g></svg>`;
}

/** The player's chibi look from their saved appearance and class. */
export function playerChibi(a: { skin: string; hair: string; outfit: string; hairStyle: string }, classId: string): ChibiLook {
  return { skin: a.skin, hair: a.hair, outfit: a.outfit, hairStyle: a.hairStyle as HairStyle, gear: classId as Gear };
}

/** NPCs by map letter. */
export const NPC_CHIBI: Record<string, ChibiLook & { title: string }> = {
  E: { title: 'Evolution Master', skin: '#f1c39a', hair: '#e8e8f0', outfit: '#6a4aa0', hairStyle: 'wizard', gear: 'sage', beard: true, eyes: '#6a4aa0' },
  N: { title: 'Village Elder', skin: '#f1c39a', hair: '#e8e4dc', outfit: '#8a6a3a', hairStyle: 'bun', gear: 'elder', eyes: '#5a7a3a' },
  Q: { title: 'Supplies', skin: '#d9a06e', hair: '#5a3a1a', outfit: '#3a6a8a', hairStyle: 'short', gear: 'merchant', beard: true, eyes: '#3a5a8a' },
  K: { title: 'Blacksmith', skin: '#c98a5a', hair: '#2a1a12', outfit: '#7a4a2a', hairStyle: 'short', gear: 'vanguard', beard: true, eyes: '#5a3a1a' },
  C: { title: 'Harbormaster', skin: '#c98a5a', hair: '#1f2a44', outfit: '#24456e', hairStyle: 'cap', gear: 'merchant', eyes: '#2a6a9a' },
  F: { title: 'Fisher', skin: '#f0c49c', hair: '#c4542e', outfit: '#3f8a7a', hairStyle: 'long', gear: 'beastcaller', eyes: '#3f8a5a' },
  W: { title: 'Grove Warden', skin: '#f6d3b3', hair: '#e8c35a', outfit: '#2f6a4a', hairStyle: 'spiky', gear: 'warden', eyes: '#2f8a6a' },
};
