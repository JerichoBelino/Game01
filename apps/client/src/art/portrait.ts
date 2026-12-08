import { CLASSES, type Appearance, type ClassId } from '@wildbond/shared';

/** Bust portrait of the player's character, built from their appearance choices. */
export function portraitSvg(a: Appearance, classId: ClassId, size?: number): string {
  const cls = CLASSES[classId];
  const hair = a.hair, skin = a.skin, outfit = a.outfit;
  const hairShape: Record<Appearance['hairStyle'], string> = {
    short: `<path d="M34,52 C32,26 88,22 86,52 C80,40 70,36 60,38 C50,36 40,40 34,52Z" fill="${hair}"/>`,
    long: `<path d="M30,92 C22,40 40,22 60,24 C80,22 98,40 90,92 C86,70 84,56 82,48 C70,40 50,40 38,48 C36,56 34,70 30,92Z" fill="${hair}"/>`,
    spiky: `<path d="M32,54 L28,30 L42,38 L44,18 L56,32 L64,14 L70,32 L84,20 L82,38 L94,34 L86,54 C78,42 42,42 32,54Z" fill="${hair}"/>`,
    cap: `<path d="M32,50 C32,24 88,24 88,50Z" fill="${outfit}"/><path d="M60,48 L98,50 C98,56 72,56 60,54Z" fill="${outfit}"/><path d="M34,50 L86,50" stroke="#000" stroke-opacity=".25" stroke-width="2"/>`,
  };
  const emblem: Record<ClassId, string> = {
    vanguard: `<path d="M60,104 l9,4 0,8 c0,6 -5,9 -9,11 c-4,-2 -9,-5 -9,-11 l0,-8Z" fill="${cls.color}" stroke="#f0d68a" stroke-width="1.5"/>`,
    mystic: `<path d="M60,102 l3,8 8,0 -6,5 2,8 -7,-5 -7,5 2,-8 -6,-5 8,0Z" fill="#f0d68a"/>`,
    striker: `<path d="M52,124 L68,104 M56,104 L64,112" stroke="#f0d68a" stroke-width="3" stroke-linecap="round"/>`,
    beastcaller: `<g fill="#f0d68a"><ellipse cx="60" cy="116" rx="6" ry="5"/><circle cx="52" cy="107" r="3"/><circle cx="60" cy="104" r="3"/><circle cx="68" cy="107" r="3"/></g>`,
  };
  const sz = size ? ` width="${size}" height="${size}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 130"${sz} role="img" aria-label="Character portrait">
<rect width="120" height="130" fill="${cls.color}" opacity=".25"/>
${a.hairStyle === 'long' ? hairShape.long : ''}
<path d="M18,130 C20,98 40,88 60,88 C80,88 100,98 102,130Z" fill="${outfit}"/>
<path d="M44,90 L60,106 L76,90" fill="none" stroke="#000" stroke-opacity=".2" stroke-width="3"/>
<rect x="52" y="74" width="16" height="16" rx="5" fill="${skin}"/>
<ellipse cx="60" cy="58" rx="24" ry="27" fill="${skin}"/>
<ellipse cx="51" cy="60" rx="3" ry="4" fill="#1d1d28"/><ellipse cx="69" cy="60" rx="3" ry="4" fill="#1d1d28"/>
<circle cx="52" cy="58.5" r="1" fill="#fff"/><circle cx="70" cy="58.5" r="1" fill="#fff"/>
<path d="M54,72 q6,5 12,0" stroke="#7a3a2a" stroke-width="2" fill="none" stroke-linecap="round"/>
<ellipse cx="45" cy="68" rx="4" ry="2.5" fill="#ff8a8a" opacity=".35"/><ellipse cx="75" cy="68" rx="4" ry="2.5" fill="#ff8a8a" opacity=".35"/>
${a.hairStyle !== 'long' ? hairShape[a.hairStyle] : `<path d="M36,50 C36,30 84,30 84,50 C74,40 46,40 36,50Z" fill="${hair}"/>`}
${emblem[classId]}
</svg>`;
}
