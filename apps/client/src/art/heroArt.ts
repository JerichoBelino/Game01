/**
 * Painted hero art: `people/hero-<id>.webp` (full body, 160×240 sprite frame, faces right) and
 * `people/hero-<id>-face.webp` (square head-and-shoulders crop for portraits). Inlined so they draw inside SVG.
 */
const ART = import.meta.glob('./people/hero-*.webp', { eager: true, query: '?inline', import: 'default' }) as Record<string, string>;
const byName: Record<string, string> = Object.fromEntries(Object.entries(ART).map(([p, u]) => [p.slice(p.lastIndexOf('/') + 1, -5), u]));

export const heroBody = (id?: string) => (id ? byName[`hero-${id}`] : undefined);
export const heroFace = (id?: string) => (id ? byName[`hero-${id}-face`] : undefined);
