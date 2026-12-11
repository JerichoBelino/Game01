/**
 * Painted hero art: `people/hero-<id>.webp` (full body, 160×240 sprite frame, faces right) and
 * `people/hero-<id>-face.webp` (square head-and-shoulders crop for portraits). An optional
 * `people/hero-<id>-card.webp` replaces the sprite on the pick screen only. Inlined so they draw inside SVG.
 * Cut out with tools/herocut.py.
 */
const ART = import.meta.glob('./people/hero-*.webp', { eager: true, query: '?inline', import: 'default' }) as Record<string, string>;
const byName: Record<string, string> = Object.fromEntries(Object.entries(ART).map(([p, u]) => [p.slice(p.lastIndexOf('/') + 1, -5), u]));

export const heroFace = (id?: string) => (id ? byName[`hero-${id}-face`] : undefined);
export const heroCard = (id?: string) => (id ? byName[`hero-${id}-card`] ?? byName[`hero-${id}`] : undefined);
/** The full-body painting (faces right) and, if painted, the view from behind. */
export const heroSprite = (id?: string) => (id ? byName[`hero-${id}`] : undefined);
export const heroBack = (id?: string) => (id ? byName[`hero-${id}-back`] : undefined);
