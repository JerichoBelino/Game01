/**
 * Walk and run cycles for painted figures, made from a single painting by warping its lower body.
 *
 * A painting has no separate legs, so each frame displaces pixels below the hips:
 *  - stride: the two halves of the legs swing apart (feet forward/back), most at the two contacts;
 *  - lift: the swinging leg's foot rises as it passes the planted one (alternating sides);
 *  - bob: the whole body is lowest at contact and highest when the legs pass;
 *  - run: a longer stride, a higher bob and a slight forward lean.
 * The left/right halves blend over a soft band so cloaks and shields stretch rather than tear.
 *
 * Frames are numbered 1..CYCLE; one tile of movement is half a cycle (one footfall).
 */
export const CYCLE = 8;
/** Frames on which a foot lands (for dust). */
export const CONTACT_FRAMES = [3, 7];

const FW = 160, FH = 240, FEET = 228;

interface Metrics { top: number; hip: number; legX: number; soft: number }

function metrics(src: ImageData): Metrics {
  const a = src.data;
  let top = FEET;
  for (let y = 0; y < FH && top === FEET; y++) for (let x = 0; x < FW; x++) if (a[(y * FW + x) * 4 + 3] > 60) { top = y; break; }
  const height = FEET - top;
  // the legs' centre and width, from the lowest fifth of the figure (feet and shins)
  let sx = 0, n = 0, minX = FW, maxX = 0;
  for (let y = Math.round(FEET - height * 0.2); y < FEET; y++) for (let x = 0; x < FW; x++) {
    if (a[(y * FW + x) * 4 + 3] > 120) { sx += x; n++; if (x < minX) minX = x; if (x > maxX) maxX = x; }
  }
  const legX = n ? sx / n : FW / 2;
  return { top, hip: FEET - height * 0.42, legX, soft: Math.max(7, (maxX - minX) * 0.22) };
}

const cache = new WeakMap<HTMLImageElement, { data: ImageData; m: Metrics }>();
function source(im: HTMLImageElement) {
  let s = cache.get(im);
  if (!s) {
    const cv = document.createElement('canvas');
    cv.width = FW; cv.height = FH;
    const g = cv.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(im, 0, 0);
    const data = g.getImageData(0, 0, FW, FH);
    s = { data, m: metrics(data) };
    cache.set(im, s);
  }
  return s;
}

/** One frame (1..CYCLE) of the walk (or run) cycle, facing right, on a 160×240 canvas. */
export function strideFrame(im: HTMLImageElement, frame: number, run: boolean): HTMLCanvasElement {
  const { data: src, m } = source(im);
  const phi = ((frame - 1) / CYCLE) * Math.PI * 2;
  const spread = Math.sin(phi);           // +: right-hand leg forward, -: left-hand leg forward
  const pass = Math.cos(phi);             // ±1 when the legs pass each other
  const strideAmt = run ? 22 : 14;        // px the feet move at contact
  const liftAmt = run ? 16 : 10;          // px the swinging foot rises
  const bob = (run ? 7 : 4) * (1 - Math.abs(spread)); // up when the legs pass
  const sway = (run ? 0.05 : 0.035) * spread;           // shoulders turn against the stride
  const legLen = FEET - m.hip;

  const out = new ImageData(FW, FH);
  const s = src.data, d = out.data;
  for (let y = 0; y < FH; y++) {
    const below = y - m.hip;
    for (let x = 0; x < FW; x++) {
      let fx = x, fy = y + bob; // sample position in the source (bob lifts the drawing)
      if (below <= 0) fx += sway * below; // upper body: slight counter-rotation about the hips
      if (below > 0) {
        const t = Math.min(1, below / legLen);
        const w = Math.tanh((x - m.legX) / m.soft);          // -1 left-hand leg … +1 right-hand leg
        const ease = t * t * (3 - 2 * t);                      // hips still, feet move most
        fy -= bob * ease;                                      // planted feet stay on the ground; the legs stretch
        fx -= w * spread * strideAmt * ease * (spread * w > 0 ? 1 : 0.8);
        // the leg that is swinging through lifts its foot: right-hand leg on pass>0, left-hand on pass<0
        const side = pass > 0 ? (1 + w) / 2 : (1 - w) / 2;
        fy += Math.abs(pass) * side * liftAmt * ease;
      }
      const ix = Math.round(fx), iy = Math.round(fy);
      if (ix < 0 || ix >= FW || iy < 0 || iy >= FH) continue;
      const si = (iy * FW + ix) * 4, di = (y * FW + x) * 4;
      d[di] = s[si]; d[di + 1] = s[si + 1]; d[di + 2] = s[si + 2]; d[di + 3] = s[si + 3];
    }
  }
  const cv = document.createElement('canvas');
  cv.width = FW; cv.height = FH;
  const g = cv.getContext('2d')!;
  if (run) {
    // lean into the run: rotate the body forward about the feet
    const tmp = document.createElement('canvas');
    tmp.width = FW; tmp.height = FH;
    tmp.getContext('2d')!.putImageData(out, 0, 0);
    g.translate(m.legX, FEET); g.rotate(0.07); g.translate(-m.legX, -FEET);
    g.drawImage(tmp, 0, 0);
  } else g.putImageData(out, 0, 0);
  return cv;
}
