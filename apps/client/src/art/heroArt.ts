/**
 * Painted hero art: `people/hero-<id>.webp` (full body, 160×240 sprite frame, faces right) and
 * `people/hero-<id>-face.webp` (square head-and-shoulders crop for portraits) and, for heroes whose art is
 * not full body, `people/hero-<id>-card.webp` (shown on the pick screen only; the map keeps the drawn figure). Inlined so they draw inside SVG.
 */
const ART = import.meta.glob('./people/hero-*.webp', { eager: true, query: '?inline', import: 'default' }) as Record<string, string>;
const byName: Record<string, string> = Object.fromEntries(Object.entries(ART).map(([p, u]) => [p.slice(p.lastIndexOf('/') + 1, -5), u]));

export const heroFace = (id?: string) => (id ? byName[`hero-${id}-face`] : undefined);
export const heroCard = (id?: string) => (id ? byName[`hero-${id}-card`] ?? byName[`hero-${id}`] : undefined);
