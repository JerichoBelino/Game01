import { CLASSES, type Appearance, type ClassId } from '@wildbond/shared';
import { shade } from './chibi';
import { heroFace } from './heroArt';

let pid = 0;
const O = '#160f0b';
const P = (d: string, fill: string, w = 1.4, extra = '') => `<path d="${d}" fill="${fill}" stroke="${O}" stroke-width="${w}" stroke-linejoin="round" ${extra}/>`;
const S = (d: string, c: string, w: number, extra = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;

/** Bust portrait of the player's character in the same grown-up, painted style as their sprite. */
export function portraitSvg(a: Appearance, classId: ClassId, size?: number): string {
  const cls = CLASSES[classId];
  const id = `pt${pid++}`;
  const face = heroFace(a.hero);
  if (face) {
    // painted hero: their own art on a class-coloured backdrop
    const sz = size ? ` width="${size}" height="${size}"` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 130"${sz} role="img" aria-label="Character portrait"><defs><radialGradient id="${id}-bg" cx=".5" cy=".35" r=".8"><stop offset="0" stop-color="${shade(cls.color, -0.1)}"/><stop offset="1" stop-color="${shade(cls.color, -0.75)}"/></radialGradient></defs><rect width="120" height="130" fill="url(#${id}-bg)"/><image href="${face}" x="-5" y="0" width="130" height="130" preserveAspectRatio="xMidYMin slice"/></svg>`;
  }
  const { hair, skin, outfit } = a;
  const hairD = shade(hair, -0.38), skinD = shade(skin, -0.22), outD = shade(outfit, -0.4);
  const defs = `<defs>
<radialGradient id="${id}-bg" cx=".5" cy=".35" r=".8"><stop offset="0" stop-color="${shade(cls.color, -0.2)}"/><stop offset="1" stop-color="${shade(cls.color, -0.8)}"/></radialGradient>
<linearGradient id="${id}-k" x1="0" y1="0" x2="1" y2=".3"><stop offset="0" stop-color="${shade(skin, 0.1)}"/><stop offset=".6" stop-color="${skin}"/><stop offset="1" stop-color="${skinD}"/></linearGradient>
<linearGradient id="${id}-h" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="${shade(hair, 0.25)}"/><stop offset=".5" stop-color="${hair}"/><stop offset="1" stop-color="${hairD}"/></linearGradient>
<linearGradient id="${id}-o" x1="0" y1="0" x2="1" y2=".4"><stop offset="0" stop-color="${shade(outfit, 0.15)}"/><stop offset="1" stop-color="${outD}"/></linearGradient>
<linearGradient id="${id}-s" x1="0" y1="0" x2="1" y2=".5"><stop offset="0" stop-color="#eef3f6"/><stop offset=".45" stop-color="#a9b4bf"/><stop offset="1" stop-color="#525c68"/></linearGradient>
<linearGradient id="${id}-l" x1="0" y1="0" x2="1" y2=".5"><stop offset="0" stop-color="#9a6a3e"/><stop offset="1" stop-color="#3e2614"/></linearGradient>
</defs>`;
  // shoulders and clothing by class
  const shoulders: Record<ClassId, string> = {
    vanguard: P('M8,130 C10,104 30,94 60,94 C90,94 110,104 112,130Z', `url(#${id}-o)`)
      + P('M14,112 Q22,92 44,96 L46,110 Q30,108 18,120Z', `url(#${id}-s)`) + P('M106,112 Q98,92 76,96 L74,110 Q90,108 102,120Z', `url(#${id}-s)`)
      + P('M40,100 Q60,92 80,100 L78,130 L42,130Z', `url(#${id}-s)`) + S('M60,100 L60,130', '#525c68', 1.4),
    mystic: P('M10,130 C12,104 32,94 60,94 C88,94 108,104 110,130Z', `url(#${id}-o)`)
      + P('M30,96 Q60,82 90,96 Q82,110 60,112 Q38,110 30,96Z', outD) + P('M56,112 L64,112 L66,130 L54,130Z', '#d6a040', 1),
    striker: P('M10,130 C12,104 32,94 60,94 C88,94 108,104 110,130Z', `url(#${id}-l)`)
      + P('M36,92 Q60,104 84,92 L84,100 Q60,114 36,100Z', '#9a2418') + S('M40,112 L80,130 M80,112 L40,130', '#2a1a10', 1.6, 'opacity=".6"'),
    beastcaller: P('M8,130 C10,104 30,94 60,94 C90,94 110,104 112,130Z', `url(#${id}-o)`)
      + P('M18,104 Q24,90 40,92 Q60,100 80,92 Q96,90 102,104 Q90,100 80,104 Q70,98 60,104 Q50,98 40,104 Q30,100 18,104Z', '#b89a6a')
      + S('M30,96 Q14,110 20,130', '#5a3a1e', 3) + S('M50,108 l2,5 2,-5 M58,110 l2,5 2,-5 M66,108 l2,5 2,-5', '#efe6d0', 1.4),
  };
  const back = a.hairStyle === 'long' ? P('M32,44 Q26,80 34,104 L86,104 Q94,80 88,44Z', hairD) : '';
  const hairTop: Record<Appearance['hairStyle'], string> = {
    short: P('M33,50 Q30,18 60,16 Q90,18 87,50 Q84,38 74,34 Q68,40 58,36 Q48,41 42,35 Q36,40 33,50Z', `url(#${id}-h)`),
    long: P('M33,50 Q30,18 60,16 Q90,18 87,50 Q84,38 74,34 Q68,40 58,36 Q48,41 42,35 Q36,40 33,50Z', `url(#${id}-h)`)
      + P('M33,46 Q30,66 36,84 L41,82 Q37,66 39,50Z', `url(#${id}-h)`, 1) + P('M87,46 Q90,66 84,84 L79,82 Q83,66 81,50Z', `url(#${id}-h)`, 1),
    spiky: P('M33,52 L26,30 L36,32 L34,14 L46,24 L52,6 L60,22 L70,8 L72,24 L86,16 L82,32 L94,32 L87,52 Q84,38 74,34 Q68,40 58,36 Q48,41 42,35 Q36,40 33,52Z', `url(#${id}-h)`),
    cap: P('M31,46 Q30,14 60,13 Q90,14 89,46Z', `url(#${id}-o)`) + P('M29,45 Q60,38 91,45 L91,50 Q60,43 29,50Z', outD, 1.2),
  };
  const sz = size ? ` width="${size}" height="${size}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 130"${sz} role="img" aria-label="Character portrait">${defs}
<rect width="120" height="130" fill="url(#${id}-bg)"/>
${back}
${shoulders[classId]}
${P('M50,72 L70,72 L71,96 Q60,101 49,96Z', `url(#${id}-k)`)}
${P('M35,52 Q35,24 60,24 Q85,24 85,52 Q85,70 76,80 Q68,88 60,88 Q52,88 44,80 Q35,70 35,52Z', `url(#${id}-k)`)}
<ellipse cx="34.5" cy="56" rx="3.5" ry="6" fill="${skinD}" stroke="${O}" stroke-width="1"/><ellipse cx="85.5" cy="56" rx="3.5" ry="6" fill="${skinD}" stroke="${O}" stroke-width="1"/>
${[49, 71].map((x) => `<path d="M${x - 6},55 Q${x},50.5 ${x + 6},55 Q${x},58.5 ${x - 6},55Z" fill="#efe4d4"/><circle cx="${x}" cy="54.8" r="2.6" fill="#4a3424"/><circle cx="${x}" cy="54.8" r="1.2" fill="#100a08"/><circle cx="${x - 1}" cy="53.8" r=".7" fill="#fff"/>${S(`M${x - 7},48 Q${x},44.5 ${x + 7},48`, hairD, 2.6)}`).join('')}
${S('M60,57 L57.5,67 L61.5,68', shade(skin, -0.35), 1.6)}
${S('M54,75 Q60,77.5 66,75', '#7a3a2a', 1.8)}
<path d="M40,64 Q44,77 54,84 Q45,80 40,64Z" fill="${shade(skin, -0.28)}" opacity=".55"/>
${hairTop[a.hairStyle]}
<rect width="120" height="130" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="6"/>
</svg>`;
}
