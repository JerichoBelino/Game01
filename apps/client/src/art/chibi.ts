/**
 * People (the player and every NPC), drawn as SVG with grown-up proportions: about five heads tall, small
 * almond eyes, shaded cloth, leather and steel, and class gear (plate and kite shield, robe and crystal staff,
 * leathers and a longsword, hunter's cloak and bow). Kept in the old 80×120 frame with the feet at y=114,
 * so world, battle and other-player code is unchanged. (The file keeps its old name; nothing here is chibi now.)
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
  /** a playable hero with painted art */
  hero?: string;
}

export function shade(hex: string, amt: number) {
  const n = Number.parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => ch(v).toString(16).padStart(2, '0')).join('');
}

const W = 80, H = 120;
const O = '#160f0b'; // outline
const GOLD = '#d6a040';

const P = (d: string, fill: string, w = 1.1, extra = '') => `<path d="${d}" fill="${fill}" stroke="${O}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" ${extra}/>`;
const F = (d: string, fill: string, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const S = (d: string, color: string, w: number, extra = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
/** A limb: an outlined thick stroke. */
const limb = (d: string, color: string, w: number) => S(d, O, w + 2.1) + S(d, color, w);

/** frame 0 = standing, 1 = mid-step. `scale` sets the raster size (width = 80 × scale). */
export function chibiSvg(l: ChibiLook, facing: Facing, frame = 0, scale = 2): string {
  const view: 'front' | 'back' | 'side' = facing === 'up' ? 'back' : facing === 'down' ? 'front' : 'side';
  const robe = l.gear === 'mystic' || l.gear === 'sage' || l.gear === 'elder';
  const caped = l.gear === 'beastcaller' || l.gear === 'warden' || l.gear === 'sage' || l.gear === 'vanguard';
  const out = l.outfit, outD = shade(out, -0.35), outDD = shade(out, -0.55);
  const skin = l.skin, skinD = shade(skin, -0.22);
  const hairD = shade(l.hair, -0.35);
  const eyes = l.eyes ?? '#3a2a1a';
  const pants = l.gear === 'warden' ? '#2c3a26' : l.gear === 'striker' ? '#2a2420' : '#2e2a34';
  const capeC = l.gear === 'warden' ? '#1b5a4a' : l.gear === 'sage' ? '#2e2258' : l.gear === 'vanguard' ? '#7a1c16' : shade(out, -0.5);

  const defs = `<defs>
<linearGradient id="go" x1="0" y1="0" x2="1" y2=".4"><stop offset="0" stop-color="${shade(out, 0.18)}"/><stop offset=".55" stop-color="${out}"/><stop offset="1" stop-color="${outD}"/></linearGradient>
<linearGradient id="gs" x1="0" y1="0" x2="1" y2=".5"><stop offset="0" stop-color="#eef3f6"/><stop offset=".45" stop-color="#a9b4bf"/><stop offset="1" stop-color="#525c68"/></linearGradient>
<linearGradient id="gl" x1="0" y1="0" x2="1" y2=".5"><stop offset="0" stop-color="#9a6a3e"/><stop offset="1" stop-color="#3e2614"/></linearGradient>
<linearGradient id="gk" x1="0" y1="0" x2="1" y2=".3"><stop offset="0" stop-color="${shade(skin, 0.08)}"/><stop offset=".6" stop-color="${skin}"/><stop offset="1" stop-color="${skinD}"/></linearGradient>
<linearGradient id="gh" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="${shade(l.hair, 0.25)}"/><stop offset=".5" stop-color="${l.hair}"/><stop offset="1" stop-color="${hairD}"/></linearGradient>
<linearGradient id="gc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shade(capeC, 0.15)}"/><stop offset="1" stop-color="${shade(capeC, -0.45)}"/></linearGradient>
<linearGradient id="gb" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5a3a22"/><stop offset="1" stop-color="#24150b"/></linearGradient>
<radialGradient id="gx"><stop offset="0" stop-color="#ffffff"/><stop offset=".35" stop-color="${l.gear === 'sage' ? '#c8a8ff' : '#8fe6ff'}"/><stop offset="1" stop-color="${l.gear === 'sage' ? '#c8a8ff' : '#8fe6ff'}" stop-opacity="0"/></radialGradient>
<filter id="pf" x="-10%" y="-5%" width="120%" height="110%" color-interpolation-filters="sRGB">
<feGaussianBlur in="SourceAlpha" stdDeviation="2.2" result="bl"/>
<feDiffuseLighting in="bl" surfaceScale="2.6" diffuseConstant="1.2" lighting-color="#fff1d8" result="lit"><feDistantLight azimuth="225" elevation="45"/></feDiffuseLighting>
<feComposite in="SourceGraphic" in2="lit" operator="arithmetic" k1="1.12" k2="0" k3="0" k4="0" result="sh"/>
<feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="1" seed="3" result="n"/>
<feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -.8 .45" result="g"/>
<feComposite in="g" in2="SourceAlpha" operator="in" result="g2"/>
<feMerge><feMergeNode in="sh"/><feMergeNode in="g2"/></feMerge>
</filter>
</defs>`;

  const body = view === 'side' ? sideView() : frontBack(view === 'back');

  // ------------------------------------------------------------ front and back
  function frontBack(back: boolean) {
    let s = '';
    const la = frame ? -2.5 : 0, lb = frame ? 1 : 0;
    // things behind the body
    if (caped && back === false) s += P('M26,46 Q40,42 54,46 L58,106 Q40,110 22,106 Z', 'url(#gc)');
    if (l.gear === 'beastcaller' && !back) s += S('M54,40 Q66,58 52,84', '#5a3a1e', 2.2) + S('M54,40 L52,84', '#d8cfb8', 0.6);
    if (l.gear === 'striker' && !back) s += limb('M50,44 L31,72', '#2a1a10', 2.4);
    if ((l.hairStyle === 'long') && !back) s += P('M31,24 Q28.5,40 31.5,51 L48.5,51 Q51.5,40 49,24 Z', hairD);
    if (l.gear === 'vanguard' && back === false) s += sword(57, 80, 59, 103);

    // legs and boots
    if (!robe) {
      s += P(`M33,69 L39.5,69 L39,${101 + la} L34,${101 + la} Z`, pants) + P(`M40.5,69 L47,69 L46,${101 + lb} L41,${101 + lb} Z`, pants);
      s += boot(33, 98 + la, 113 + la) + boot(40.4, 98 + lb, 113 + lb);
    } else {
      s += boot(33.5, 104 + la, 113 + la) + boot(40, 104 + lb, 113 + lb);
    }

    // torso, skirt or robe
    if (robe) {
      s += P('M27,45 Q40,41 53,45 L55,70 L59.5,108 Q40,113 20.5,108 L25,70 Z', 'url(#go)');
      if (!back) s += F('M38.4,47 L41.6,47 L42.8,110 L37.2,110 Z', GOLD, 'opacity=".9"') + S('M37.4,52 L42.6,52 M37.6,62 L42.4,62', shade(GOLD, -0.4), 0.8);
      s += S('M21.5,107 Q40,112 58.5,107', GOLD, 1.4);
    } else {
      s += P('M27,45 Q40,41 53,45 L52,57 Q51,64 49.5,70 L30.5,70 Q29,64 28,57 Z', 'url(#go)');
      s += P('M30.5,68 L49.5,68 L52,82 Q40,84.5 28,82 Z', l.gear === 'striker' ? 'url(#gl)' : outD);
      s += S('M35,72 L34,82 M40,72 L40,83.5 M45,72 L46,82', O, 0.6, 'opacity=".45"');
    }
    // class chest pieces
    if (l.gear === 'vanguard') {
      s += P('M29,47 Q40,43.5 51,47 L50,61 Q40,66 30,61 Z', 'url(#gs)');
      if (!back) s += S('M40,47 L40,63', '#525c68', 0.9) + S('M31,54 Q40,58 49,54', '#525c68', 0.7);
    }
    if (l.gear === 'striker') {
      s += P('M29.5,47 Q40,44 50.5,47 L49.5,68 L30.5,68 Z', 'url(#gl)');
      if (!back) s += S('M33,48 L47,66 M47,48 L33,66', '#2a1a10', 0.9, 'opacity=".7"') + P('M31,44 Q40,49 49,44 L49,47.5 Q40,52.5 31,47.5 Z', '#9a2418');
    }
    if (l.gear === 'warden') s += P('M29.5,47 Q40,44 50.5,47 L49.5,66 Q40,69 30.5,66 Z', '#3a6a3a') + S('M33,50 Q36,54 33,58 M40,49 Q43,53 40,57 M47,50 Q44,54 47,58', '#2a4a24', 0.8);
    if (l.gear === 'merchant' && !back) s += P('M31,52 L49,52 L51,86 L29,86 Z', '#e4d6b8') + S('M31,52 L28,46 M49,52 L52,46', '#c9b493', 1);
    if (!back && !robe) s += F('M36.6,44 L40,50.5 L43.4,44 Z', 'url(#gk)');
    // belt
    s += P(`M${robe ? 26 : 30.3},67 L${robe ? 54 : 49.7},67 L${robe ? 54.3 : 50},71 L${robe ? 25.7 : 30},71 Z`, '#3a2414', 0.8);
    if (!back) s += P('M38.3,66.6 L41.7,66.6 L41.7,71.4 L38.3,71.4 Z', GOLD, 0.6);
    if (l.gear === 'beastcaller' && !back) s += P('M43,70 L48,70 L48,77 Q45.5,78.5 43,77 Z', 'url(#gl)', 0.8) + F('M33,51 l1.4,3 1.4,-3 M38,53 l1.4,3 1.4,-3 M43,51 l1.4,3 1.4,-3', '#efe6d0');

    // arms and hands
    const sleeve = l.gear === 'vanguard' ? '#a9b4bf' : l.gear === 'striker' ? '#5a3a22' : robe ? out : outD;
    s += limb('M28.5,47.5 Q24.5,56 24.6,64 Q24.6,71 25.2,77', sleeve, 6.2) + limb('M51.5,47.5 Q55.5,56 55.4,64 Q55.4,71 54.8,77', sleeve, 6.2);
    if (robe) s += P('M20.5,66 Q25,62 29.5,66 L29,78 L21,78 Z', outD) + P('M50.5,66 Q55,62 59.5,66 L59,78 L51,78 Z', outD);
    s += `<circle cx="25.2" cy="79.5" r="3" fill="url(#gk)" stroke="${O}" stroke-width=".9"/><circle cx="54.8" cy="79.5" r="3" fill="url(#gk)" stroke="${O}" stroke-width=".9"/>`;
    if (l.gear === 'vanguard') s += P('M22.5,44.5 Q28,40.5 33,45 L32,50 Q27,48.5 22.5,51 Z', 'url(#gs)') + P('M57.5,44.5 Q52,40.5 47,45 L48,50 Q53,48.5 57.5,51 Z', 'url(#gs)');
    if (l.gear === 'striker') s += P('M22.8,70 L27.6,70 L27.8,76 L22.6,76 Z', '#3a2414', 0.7) + P('M52.4,70 L57.2,70 L57.4,76 L52.2,76 Z', '#3a2414', 0.7);

    // neck and head
    s += P('M37,34 L43,34 L43.6,45 L36.4,45 Z', 'url(#gk)', 0.9);
    if (l.gear === 'mystic' || l.gear === 'sage') s += P('M30,44 Q40,38 50,44 Q47,49 40,50 Q33,49 30,44 Z', outD); // cowl
    s += P('M31.8,27 Q31.8,18.5 40,18.5 Q48.2,18.5 48.2,27 Q48.2,34 44.6,37.6 Q42,39.7 40,39.7 Q38,39.7 35.4,37.6 Q31.8,34 31.8,27 Z', back ? 'url(#gh)' : 'url(#gk)');
    if (!back) {
      s += `<ellipse cx="31.6" cy="29.2" rx="1.5" ry="2.6" fill="${skinD}" stroke="${O}" stroke-width=".7"/><ellipse cx="48.4" cy="29.2" rx="1.5" ry="2.6" fill="${skinD}" stroke="${O}" stroke-width=".7"/>`;
      for (const x of [36.6, 43.4]) {
        s += F(`M${x - 2},28.9 Q${x},27.4 ${x + 2},28.9 Q${x},30.1 ${x - 2},28.9 Z`, '#efe4d4');
        s += `<circle cx="${x}" cy="28.9" r=".95" fill="${eyes}"/><circle cx="${x}" cy="28.9" r=".45" fill="#100a08"/>`;
        s += S(`M${x - 2.4},26.6 Q${x},25.4 ${x + 2.4},26.6`, hairD, 1.05);
      }
      s += S('M40,29.6 L39.2,33.2 L40.7,33.5', shade(skin, -0.35), 0.75);
      s += S('M38.3,35.8 Q40,36.4 41.7,35.8', '#7a3a2a', 0.8);
      s += F('M33,32 Q34.5,36.5 38,38.6 Q34.5,37.6 33,32 Z', shade(skin, -0.25), 'opacity=".5"');
      if (l.beard) s += P('M33.2,31.5 Q33.5,40 40,43.5 Q46.5,40 46.8,31.5 Q44.5,36 40,36.6 Q35.5,36 33.2,31.5 Z', shade(l.hair, 0.15), 0.8) + F('M38,35.6 Q40,37.2 42,35.6 Q40,36.6 38,35.6 Z', '#5a3020');
    }
    s += hairFront(back);
    if (l.gear === 'warden') s += [-6, -2, 2, 6].map((dx, i) => F(`M${40 + dx},17.5 q${dx > 0 ? 2.5 : -2.5},-4.5 0,-7 q${dx > 0 ? -2.5 : 2.5},4.5 0,7Z`, i % 2 ? '#3f9c3c' : '#5fb84a', `stroke="${O}" stroke-width=".6"`)).join('');

    // things in front: cape (seen from behind), shields, staffs, weapons
    if (caped && back) s += P('M26,45 Q40,41 54,45 L58,106 Q40,110 22,106 Z', 'url(#gc)') + S('M33,50 L31,104 M40,48 L40,108 M47,50 L49,104', '#000', 0.7, 'opacity=".25"');
    if (l.gear === 'vanguard') s += back ? P('M33,52 L47,52 L47,64 Q40,76 33,64 Z', 'url(#gs)') : kite(16.5, 54);
    if (l.gear === 'mystic' || l.gear === 'sage') s += staff(back ? 24.5 : 55.5, 27, 112);
    if (l.gear === 'elder') s += S(`M${back ? 24.5 : 55.5},78 L${back ? 24 : 56},112`, '#5a3a1e', 2.4) + S(`M${back ? 24.5 : 55.5},78 Q${back ? 20 : 60},72 ${back ? 22 : 58},80`, '#5a3a1e', 2.2);
    if (l.gear === 'striker' && !back) s += sword(55, 79, 66, 55);
    if (l.gear === 'striker' && back) s += limb('M30,46 L50,74', '#2a1a10', 2.4) + P('M28.6,44 L31.4,44 L31.4,47 L28.6,47 Z', GOLD, 0.6);
    if (l.gear === 'beastcaller' && back) s += S('M26,40 Q14,58 28,84', '#5a3a1e', 2.4) + P('M45,48 L51,46 L54,70 L48,72 Z', 'url(#gl)', 0.8) + S('M49,47 L48,42 M51,46.5 L51.5,41.5', '#d8cfb8', 0.9);
    if (l.gear === 'warden') s += S(`M${back ? 25 : 55},${back ? 100 : 100} L${back ? 25 : 55},18`, '#5a3a1e', 2) + P(`M${back ? 25 : 55},10 L${back ? 27.4 : 57.4},19 L${back ? 22.6 : 52.6},19 Z`, 'url(#gs)', 0.8);
    if (l.gear === 'merchant' && back) s += P('M30,52 L50,52 L49,76 L31,76 Z', '#7a5a34');
    return s;
  }

  // ------------------------------------------------------------ side (facing right; left is mirrored)
  function sideView() {
    let s = '';
    const step = frame === 1;
    const front = step ? { x: 47, y: 113 } : { x: 42, y: 113 };
    const rear = step ? { x: 33.5, y: 112 } : { x: 38, y: 113 };
    if (caped) s += P(`M35,46 Q30,70 ${step ? 24 : 27},106 Q34,109 40,106 L42,48 Z`, 'url(#gc)');
    if (l.hairStyle === 'long') s += P('M33,24 Q30,42 34,52 L41,50 L40,28 Z', hairD);
    if (l.gear === 'beastcaller') s += S('M33,40 Q24,58 35,84', '#5a3a1e', 2.4) + P('M31,47 L36,45 L38,69 L33,71 Z', 'url(#gl)', 0.8) + S('M34,46 L33,41 M36,45.5 L36,40.5', '#d8cfb8', 0.9);
    if (l.gear === 'striker') s += limb('M35,46 L46,74', '#2a1a10', 2.4);
    // far arm (behind the body)
    const farSleeve = l.gear === 'vanguard' ? '#7d8893' : shade(robe ? out : outD, -0.25);
    s += limb(`M38.5,48 Q${step ? 33 : 36.5},60 ${step ? 32 : 36},${step ? 74 : 76}`, farSleeve, 5.4);
    // legs
    if (!robe) {
      s += limb(`M38.5,69 L${rear.x + 1},${rear.y - 8}`, shade(pants, -0.25), 6) + sideBoot(rear.x, rear.y, true);
      s += limb(`M41.5,69 L${front.x},${front.y - 8}`, pants, 6.2) + sideBoot(front.x, front.y, false);
    } else {
      s += sideBoot(rear.x + 1, rear.y, true) + sideBoot(front.x - 1, front.y, false);
    }
    // torso / robe
    if (robe) {
      s += P(`M34,45 Q40,42 46,45 Q48,56 47.5,70 L${step ? 52 : 50},108 Q40,112 ${step ? 28 : 30},108 L33,70 Q32.5,57 34,45 Z`, 'url(#go)');
      s += S(`M${step ? 28.5 : 30.5},107 Q40,111.5 ${step ? 51.5 : 49.5},107`, GOLD, 1.4) + F('M45.5,47 L47.2,48 L49,108 L46.5,108.6 Z', GOLD, 'opacity=".85"');
    } else {
      s += P('M34,45 Q40,42 46,45 Q48.5,55 46.8,70 L33.5,70 Q32.4,57 34,45 Z', 'url(#go)');
      s += P(`M33.2,68 L47.2,68 L${step ? 50 : 48.5},82 L${step ? 31 : 32.5},82 Z`, l.gear === 'striker' ? 'url(#gl)' : outD);
    }
    if (l.gear === 'vanguard') s += P('M34.5,46 Q41,43.5 46.5,46.5 Q48.5,55 46.5,62 Q40,64 34,61 Z', 'url(#gs)');
    if (l.gear === 'striker') s += P('M34.2,46.5 Q40.5,44 46.5,46.5 Q48.4,56 46.6,68 L33.6,68 Q32.6,57 34.2,46.5 Z', 'url(#gl)') + P('M38,44.5 Q44,45 47,47.5 L45.5,50 Q42,48.5 37.5,48 Z', '#9a2418');
    if (l.gear === 'warden') s += P('M34.5,46.5 Q41,44 46.5,46.5 Q48.4,56 46.6,66 L33.8,66 Q32.8,57 34.5,46.5 Z', '#3a6a3a');
    if (l.gear === 'merchant') s += P('M44,52 L47.5,52 L50,86 L46,86 Z', '#e4d6b8');
    s += P(`M${robe ? 32.6 : 33.2},67 L${robe ? 48 : 47.2},67 L${robe ? 48.2 : 47.4},71 L${robe ? 32.4 : 33},71 Z`, '#3a2414', 0.8) + P('M46,66.6 L48.4,66.6 L48.4,71.4 L46,71.4 Z', GOLD, 0.6);
    // neck and head (facing right)
    s += P('M37.6,34 L43,34 L43.2,45 L37.2,45 Z', 'url(#gk)', 0.9);
    if (l.gear === 'mystic' || l.gear === 'sage') s += P('M34,44 Q41,39 47.5,44 Q45,49 40,49 Q35,48.5 34,44 Z', outD);
    s += P('M33,27 Q33,18.5 41,18.5 Q48.6,18.5 49,26 L50.7,30.4 L49,31.3 Q49.2,35.4 46.6,37.8 Q44,39.6 41.5,39.4 Q37,39 35,35.6 Q33,32.2 33,27 Z', 'url(#gk)');
    s += `<ellipse cx="38.6" cy="29.4" rx="1.6" ry="2.6" fill="${skinD}" stroke="${O}" stroke-width=".7"/>`;
    s += F('M44.6,28.7 Q46.4,27.4 48,28.9 Q46.4,29.9 44.6,28.7 Z', '#efe4d4') + `<circle cx="46.6" cy="28.8" r=".85" fill="${eyes}"/><circle cx="46.9" cy="28.8" r=".4" fill="#100a08"/>`;
    s += S('M44.2,26.6 Q46.6,25.5 48.6,26.6', hairD, 1.05) + S('M46.7,35.5 L48.5,35.2', '#7a3a2a', 0.8);
    if (l.beard) s += P('M39,33 Q40,41 45,43.5 Q49,41 49.2,34 Q46.5,37 43,36.5 Q40.5,35.5 39,33 Z', shade(l.hair, 0.15), 0.8);
    s += hairSide();
    if (l.gear === 'warden') s += [0, 4, 8].map((dx, i) => F(`M${37 + dx},17.8 q2,-4.5 0,-7 q-2,4.5 0,7Z`, i % 2 ? '#3f9c3c' : '#5fb84a', `stroke="${O}" stroke-width=".6"`)).join('');
    // near arm and things held in front
    if (l.gear === 'vanguard') s += kiteSide();
    const sleeve = l.gear === 'vanguard' ? '#a9b4bf' : l.gear === 'striker' ? '#5a3a22' : robe ? out : outD;
    const poled = l.gear === 'mystic' || l.gear === 'sage' || l.gear === 'warden';
    // staff and spear holders hold the pole out in front, clear of the face
    const hand = poled ? { x: 50.5, y: 71 } : step ? { x: 46, y: 75 } : { x: 42.5, y: 77.5 };
    if (l.gear === 'striker') s += sword(hand.x, hand.y, hand.x + 15, hand.y - 18);
    if (l.gear === 'mystic' || l.gear === 'sage') s += staff(hand.x + 3.5, 27, 112);
    if (l.gear === 'warden') s += S(`M${hand.x + 3.5},104 L${hand.x + 3.5},18`, '#5a3a1e', 2) + P(`M${hand.x + 3.5},10 L${hand.x + 5.9},19 L${hand.x + 1.1},19 Z`, 'url(#gs)', 0.8);
    if (l.gear === 'elder') s += S(`M${hand.x + 1},78 L${hand.x + 2},112`, '#5a3a1e', 2.4);
    s += limb(`M41,48 Q${poled ? 46 : step ? 44 : 42},${poled ? 58 : 61} ${hand.x},${hand.y - 2}`, sleeve, 6);
    if (l.gear === 'vanguard') s += P('M36.5,44.5 Q42,40.5 46.5,45 L46,50.5 Q41,49 36,51 Z', 'url(#gs)');
    s += `<circle cx="${hand.x}" cy="${hand.y}" r="3" fill="url(#gk)" stroke="${O}" stroke-width=".9"/>`;
    if (l.gear === 'vanguard') s += sword(hand.x, hand.y, hand.x + 5, hand.y + 22);
    return s;
  }

  // ------------------------------------------------------------ parts
  function boot(x: number, top: number, bottom: number) {
    return P(`M${x},${top} L${x + 6.8},${top} L${x + 7.4},${bottom - 1.6} Q${x + 3.4},${bottom + 0.8} ${x - 0.6},${bottom - 1.6} Z`, 'url(#gb)', 0.9)
      + F(`M${x - 0.2},${top + 1.2} L${x + 7},${top + 1.2} L${x + 7},${top + 2.6} L${x - 0.2},${top + 2.6} Z`, '#6a4a2c');
  }
  function sideBoot(x: number, y: number, far: boolean) {
    return P(`M${x - 3},${y - 10} L${x + 2.4},${y - 10} L${x + 2.6},${y - 3.6} L${x + 6.6},${y - 1.8} Q${x + 7},${y + 0.6} ${x + 3.6},${y + 0.6} L${x - 3.4},${y + 0.6} Z`, far ? '#2a1a10' : 'url(#gb)', 0.9);
  }
  function kite(x: number, y: number) {
    return P(`M${x},${y} Q${x + 7.5},${y - 2.5} ${x + 15},${y} L${x + 15},${y + 11} Q${x + 7.5},${y + 24} ${x},${y + 11} Z`, 'url(#gs)')
      + P(`M${x + 1.8},${y + 1.6} Q${x + 7.5},${y - 0.4} ${x + 13.2},${y + 1.6} L${x + 13.2},${y + 10.6} Q${x + 7.5},${y + 21} ${x + 1.8},${y + 10.6} Z`, '#7a1c16', 0.6)
      + S(`M${x + 7.5},${y + 3} L${x + 7.5},${y + 17} M${x + 3.5},${y + 7.5} L${x + 11.5},${y + 7.5}`, GOLD, 1.6);
  }
  function kiteSide() {
    return P('M46,52 Q50,50 52.5,52.5 L52.5,64 Q50.5,73 47,76 Q45,66 46,52 Z', 'url(#gs)') + P('M47.3,54 Q49.8,52.6 51.4,54.2 L51.4,63.5 Q49.8,70 47.6,72.5 Q46.4,65 47.3,54 Z', '#7a1c16', 0.6);
  }
  function sword(hx: number, hy: number, tx: number, ty: number) {
    const dx = tx - hx, dy = ty - hy, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, px = -uy, py = ux;
    const b0x = hx + ux * 3, b0y = hy + uy * 3;
    return P(`M${b0x + px * 1.3},${b0y + py * 1.3} L${tx + px * 0.2},${ty + py * 0.2} L${tx + ux * 2.5},${ty + uy * 2.5} L${tx - px * 0.2},${ty - py * 0.2} L${b0x - px * 1.3},${b0y - py * 1.3} Z`, 'url(#gs)', 0.8)
      + S(`M${b0x + px * 4},${b0y + py * 4} L${b0x - px * 4},${b0y - py * 4}`, GOLD, 1.8)
      + S(`M${hx - ux * 3},${hy - uy * 3} L${b0x},${b0y}`, '#3a2414', 2);
  }
  function staff(x: number, top: number, bottom: number) {
    return S(`M${x},${top + 4} L${x + 0.6},${bottom}`, O, 3.6) + S(`M${x},${top + 4} L${x + 0.6},${bottom}`, '#6a4424', 2)
      + `<circle cx="${x}" cy="${top}" r="7" fill="url(#gx)" opacity=".85"/>`
      + P(`M${x},${top - 4} L${x + 2.6},${top} L${x},${top + 4.4} L${x - 2.6},${top} Z`, l.gear === 'sage' ? '#d8c4ff' : '#bff4ff', 0.7)
      + S(`M${x - 2.8},${top + 4} Q${x},${top + 6.5} ${x + 2.8},${top + 4}`, GOLD, 1.2);
  }
  function hairFront(back: boolean) {
    const hs = l.hairStyle;
    if (hs === 'cap') {
      return P('M30.6,26 Q30.2,14.5 40,14.4 Q49.8,14.5 49.4,26 Z', 'url(#go)') + (back ? '' : P('M30,25.4 Q40,23.2 50,25.4 L50,27.4 Q40,25.5 30,27.4 Z', outDD, 0.8));
    }
    if (hs === 'wizard') {
      return P('M27,22.5 Q40,26 53,22.5 Q40,18.5 27,22.5 Z', '#3a2a6a') + P('M31,21.5 Q40,23.5 49,21.5 L45,10 Q44,2 49,-1 Q40,1 36,10 Z', '#4a3a8a') + `<circle cx="49" cy="-0.5" r="1.6" fill="${GOLD}"/>`
        + (back ? '' : P('M31.2,26 Q32,21.6 36,22.8 Q35,26 31.2,30 Z', 'url(#gh)', 0.8) + P('M48.8,26 Q48,21.6 44,22.8 Q45,26 48.8,30 Z', 'url(#gh)', 0.8));
    }
    if (back) {
      let s = P('M31.2,28 Q30.6,15.6 40,15.4 Q49.4,15.6 48.8,28 Q48.4,35 44,38.6 L36,38.6 Q31.6,35 31.2,28 Z', 'url(#gh)');
      if (hs === 'long') s += P('M31,30 Q29.4,42 31.6,52 L48.4,52 Q50.6,42 49,30 Z', 'url(#gh)');
      if (hs === 'spiky') s += P('M31,24 L28.6,17 L33,18 L33,12 L37.4,16 L40,10 L42.8,16 L47,12.4 L47.2,18 L51.4,17.4 L49,24 Z', 'url(#gh)');
      if (hs === 'bun') s += `<circle cx="40" cy="15" r="4.4" fill="url(#gh)" stroke="${O}" stroke-width="1"/>`;
      return s + S('M35,22 Q36,30 35.4,36 M40,20 L40,37 M45,22 Q44,30 44.6,36', hairD, 0.6, 'opacity=".6"');
    }
    const fringe = 'Q47.6,22.4 44.4,21.4 Q42.6,24.4 39.4,22.4 Q36.6,24.6 34.8,22.4 Q32.4,24 31.2,28.4';
    let s = '';
    if (hs === 'spiky') s += P(`M31.2,28.4 L28.4,20 L32.6,20.6 L31.6,13.6 L36.6,17.4 L38.8,10.6 L42.4,16.2 L46.8,12 L47.2,18.4 L51.6,17.8 L48.8,28.4 ${fringe} Z`, 'url(#gh)');
    else s += P(`M31.2,28.4 Q30.2,16 40,15.6 Q49.8,16 48.8,28.4 ${fringe} Z`, 'url(#gh)');
    if (hs === 'long') s += P('M31.2,26 Q29.8,36 31.8,44 L34,43 Q32.6,35 33.4,27 Z', 'url(#gh)', 0.8) + P('M48.8,26 Q50.2,36 48.2,44 L46,43 Q47.4,35 46.6,27 Z', 'url(#gh)', 0.8);
    if (hs === 'bun') s += `<circle cx="40" cy="14.2" r="4.4" fill="url(#gh)" stroke="${O}" stroke-width="1"/>`;
    return s + S('M35,19.5 Q38.5,17.5 43,18.6', shade(l.hair, 0.4), 0.9, 'opacity=".7"');
  }
  function hairSide() {
    const hs = l.hairStyle;
    if (hs === 'cap') return P('M32.6,26 Q32,14.6 41,14.4 Q49.4,14.8 49.4,24.6 Z', 'url(#go)') + P('M44,23.8 Q50,22.6 55,24.4 L54.6,26 Q49.6,25 44.4,26 Z', outDD, 0.8);
    if (hs === 'wizard') return P('M28,24 Q41,27 54,23 Q41,19 28,24 Z', '#3a2a6a') + P('M32,22.5 Q41,24.5 50,22 L45,10 Q42,3 36,0 Q37,6 35,11 Z', '#4a3a8a') + `<circle cx="36" cy="0.5" r="1.6" fill="${GOLD}"/>`;
    let s = '';
    if (hs === 'spiky') s += P('M33,31 L29.6,22 L33,22.4 L31.4,14.4 L36.6,18 L38,11 L42,16.4 L46.6,13.2 L46.4,18.6 L50.4,19.4 Q46.2,21.6 43,22.4 Q41,27 39.6,31.4 Q37.4,28.6 33,31 Z', 'url(#gh)');
    else s += P('M33,31 Q31,17.2 41,15.6 Q49.6,15.8 50,24.4 Q46.4,21.2 43,22.2 Q41,26.6 39.6,31.4 Q37,28.4 33,31 Z', 'url(#gh)');
    if (hs === 'long') s += P('M33,30 Q31.4,40 34.6,46 L38.6,44 Q37,38 37.8,31 Z', 'url(#gh)', 0.8);
    if (hs === 'bun') s += `<circle cx="35.6" cy="16.6" r="4.2" fill="url(#gh)" stroke="${O}" stroke-width="1"/>`;
    return s + S('M36,19.4 Q40,17 45,18.4', shade(l.hair, 0.4), 0.9, 'opacity=".7"');
  }

  const shadow = `<ellipse cx="40" cy="114" rx="15" ry="3.8" fill="#000" opacity=".35"/>`;
  const flip = facing === 'left' ? ` transform="translate(${W} 0) scale(-1 1)"` : '';
  // the paint filter wraps the mirror: lighting filters go black under a negative scale
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * scale}" height="${H * scale}">${defs}<g${flip}>${shadow}</g><g filter="url(#pf)"><g${flip}><g transform="translate(40 114) scale(1.12 1.04) translate(-40 -114)">${body}</g></g></g></svg>`;
}

/** The player's look from their saved appearance and class. */
export function playerChibi(a: { skin: string; hair: string; outfit: string; hairStyle: string; hero?: string }, classId: string): ChibiLook {
  return { skin: a.skin, hair: a.hair, outfit: a.outfit, hairStyle: a.hairStyle as HairStyle, gear: classId as Gear, hero: a.hero };
}

/** NPCs by map letter. */
export const NPC_CHIBI: Record<string, ChibiLook & { title: string }> = {
  E: { title: 'Evolution Master', skin: '#e9b892', hair: '#e8e8f0', outfit: '#5a3a90', hairStyle: 'wizard', gear: 'sage', beard: true, eyes: '#6a4aa0' },
  N: { title: 'Village Elder', skin: '#e9b892', hair: '#d8d4cc', outfit: '#7a5a32', hairStyle: 'bun', gear: 'elder', eyes: '#5a7a3a' },
  Q: { title: 'Supplies', skin: '#c98e5e', hair: '#4a2e14', outfit: '#2f5a7a', hairStyle: 'short', gear: 'merchant', beard: true, eyes: '#3a5a8a' },
  K: { title: 'Blacksmith', skin: '#b87a4a', hair: '#2a1a12', outfit: '#6a3e22', hairStyle: 'short', gear: 'vanguard', beard: true, eyes: '#5a3a1a' },
  C: { title: 'Harbormaster', skin: '#b87a4a', hair: '#1f2a44', outfit: '#1f3c60', hairStyle: 'cap', gear: 'merchant', eyes: '#2a6a9a' },
  F: { title: 'Fisher', skin: '#e2b088', hair: '#a8401e', outfit: '#2f6a5e', hairStyle: 'long', gear: 'beastcaller', eyes: '#3f8a5a' },
  W: { title: 'Grove Warden', skin: '#ecc4a0', hair: '#d8b04a', outfit: '#2a5a40', hairStyle: 'spiky', gear: 'warden', eyes: '#2f8a6a' },
  V: { title: 'Basalt Smith', skin: '#a8704a', hair: '#3a2218', outfit: '#7a341e', hairStyle: 'spiky', gear: 'vanguard', beard: true, eyes: '#d86a2a' },
  M: { title: 'Ridge Scout', skin: '#d8a680', hair: '#7a3220', outfit: '#8a4a2a', hairStyle: 'cap', gear: 'striker', eyes: '#8a4a20' },
  I: { title: 'Outfitter', skin: '#ecc4a0', hair: '#6aa0c8', outfit: '#2e5a7a', hairStyle: 'long', gear: 'merchant', eyes: '#3a8ad8' },
  L: { title: 'Wind-Sage', skin: '#f0ccb0', hair: '#eef4ff', outfit: '#3a7a8a', hairStyle: 'bun', gear: 'sage', eyes: '#4aa8c8' },
  J: { title: 'Archivist', skin: '#d8b8a8', hair: '#c8b0e8', outfit: '#422c6a', hairStyle: 'wizard', gear: 'sage', eyes: '#9a6af0' },
  // the southern frontiers (lower-case letters: one per character)
  b: { title: 'Herbalist', skin: '#e8c0a0', hair: '#5a7a2a', outfit: '#4a7a3a', hairStyle: 'long', gear: 'mystic', eyes: '#3a8a4a' },
  n: { title: 'Lamplighter', skin: '#d8a070', hair: '#e8a838', outfit: '#8a5a20', hairStyle: 'cap', gear: 'merchant', eyes: '#c8822a' },
  j: { title: 'Lighthouse Keeper', skin: '#e2b896', hair: '#e0e0e8', outfit: '#2a4a6a', hairStyle: 'bun', gear: 'elder', eyes: '#3a6a9a' },
  o: { title: 'Reef Diver', skin: '#9a6a48', hair: '#1a3a4a', outfit: '#1f7a8a', hairStyle: 'short', gear: 'beastcaller', eyes: '#2aa8b8' },
  s: { title: 'Miner', skin: '#c08860', hair: '#4a3a2a', outfit: '#5a5048', hairStyle: 'cap', gear: 'vanguard', beard: true, eyes: '#6a4a2a' },
  q: { title: 'Ember Monk', skin: '#d0946a', hair: '#2a1a12', outfit: '#a8401e', hairStyle: 'short', gear: 'mystic', eyes: '#e8742a' },
  t: { title: 'Glacier Guide', skin: '#f0d0b8', hair: '#f4f8ff', outfit: '#4a7aa8', hairStyle: 'long', gear: 'warden', eyes: '#6ab8e8' },
  x: { title: 'Stormchaser', skin: '#d8a680', hair: '#f0d030', outfit: '#3a3a6a', hairStyle: 'spiky', gear: 'striker', eyes: '#f0c030' },
  y: { title: 'Star-Gardener', skin: '#e8c8b8', hair: '#f0a8d8', outfit: '#3a5a4a', hairStyle: 'bun', gear: 'beastcaller', eyes: '#c87ae0' },
  l: { title: 'Comet Seer', skin: '#c89878', hair: '#8ab0f0', outfit: '#2a2a5a', hairStyle: 'wizard', gear: 'sage', beard: true, eyes: '#8ab0f0' },
  // 3x expanded frontier NPCs
  m: { title: 'Frontier Scout', skin: '#e8be96', hair: '#8a4a24', outfit: '#3b7242', hairStyle: 'cap', gear: 'warden', eyes: '#4a8a4a' },
  u: { title: 'Harbor Captain', skin: '#b87d52', hair: '#2a1d14', outfit: '#223e68', hairStyle: 'cap', gear: 'vanguard', beard: true, eyes: '#3a78b8' },
  k: { title: 'Pyromancer', skin: '#d6a47e', hair: '#c83e22', outfit: '#7a2216', hairStyle: 'spiky', gear: 'sage', eyes: '#ff8a3a' },
  i: { title: 'Sky-Scholar', skin: '#f0ccb2', hair: '#b8d8f8', outfit: '#2f587c', hairStyle: 'wizard', gear: 'sage', eyes: '#6ab8ff' },
  v: { title: 'Star-Weaver', skin: '#e2c4d4', hair: '#d8b4ff', outfit: '#44266e', hairStyle: 'long', gear: 'mystic', eyes: '#b88aff' },
};
