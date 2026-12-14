/**
 * Walk and run cycles for painted figures, made from a single painting by smoothly warping its body.
 *
 * A painting has no separate limbs, so each frame applies smooth bilinear pixel displacement:
 *  - stride & knee bend: the legs swing apart cleanly below the hips with a natural knee arc;
 *  - lift: the swinging leg's foot rises as it passes the planted one (alternating sides);
 *  - arm & cape follow-through: outer arms/weapons counter-swing opposite the legs, and hair/cloaks
 *    trail slightly behind with a delayed wave;
 *  - bob & lean: the whole body is lowest at contact and highest when the legs pass, leaning into
 *    the run for clear forward momentum.
 *
 * Frames are numbered 1..CYCLE; one tile of movement is half a cycle (one footfall).
 */
export const CYCLE = 12;
/** Frames on which a foot lands (for dust). */
export const CONTACT_FRAMES = [4, 10];

const FW = 160, FH = 240, FEET = 228;

interface Metrics { top: number; hip: number; legX: number; soft: number; torsoX: number; torsoHalfW: number }

function metrics(src: ImageData): Metrics {
  const a = src.data;
  let top = FEET;
  for (let y = 0; y < FH && top === FEET; y++) for (let x = 0; x < FW; x++) if (a[(y * FW + x) * 4 + 3] > 60) { top = y; break; }
  const height = Math.max(40, FEET - top);
  const hip = FEET - height * 0.43;
  // the legs' centre and width, from the lowest quarter of the figure (feet and shins)
  let sx = 0, n = 0, minX = FW, maxX = 0;
  for (let y = Math.round(FEET - height * 0.24); y < FEET; y++) for (let x = 0; x < FW; x++) {
    if (a[(y * FW + x) * 4 + 3] > 120) { sx += x; n++; if (x < minX) minX = x; if (x > maxX) maxX = x; }
  }
  const legX = n ? sx / n : FW / 2;
  // the torso's centre and width, between shoulders and hips (for arm counter-swing & cape trail)
  let tsx = 0, tn = 0, tMin = FW, tMax = 0;
  const shY = Math.round(top + height * 0.30);
  const hpY = Math.round(hip);
  for (let y = shY; y < hpY; y++) for (let x = 0; x < FW; x++) {
    if (a[(y * FW + x) * 4 + 3] > 120) { tsx += x; tn++; if (x < tMin) tMin = x; if (x > tMax) tMax = x; }
  }
  const torsoX = tn ? tsx / tn : legX;
  const torsoHalfW = tn ? Math.max(16, (tMax - tMin) * 0.5) : 24;
  return { top, hip, legX, soft: Math.max(6, (maxX - minX) * 0.19), torsoX, torsoHalfW };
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

/** Normalized lift (0 at footfall, 1 at passing peak) for syncing ground shadow size. */
export function strideLift(frame: number, run: boolean): number {
  const phi = ((frame - 1) / CYCLE) * Math.PI * 2;
  return (1 - Math.abs(Math.sin(phi))) * (run ? 1 : 0.6);
}

/** Alpha-premultiplied bilinear sample so warped frames stay crisp with no dark edge halos. */
function sampleBilinear(s: Uint8ClampedArray, fx: number, fy: number, d: Uint8ClampedArray, di: number) {
  const x0 = Math.floor(fx), y0 = Math.floor(fy);
  const x1 = x0 + 1, y1 = y0 + 1;
  if (x1 < 0 || x0 >= FW || y1 < 0 || y0 >= FH) return;
  const tx = fx - x0, ty = fy - y0;
  let r = 0, g = 0, b = 0, a = 0;
  const add = (px: number, py: number, w: number) => {
    if (px < 0 || px >= FW || py < 0 || py >= FH || w <= 0) return;
    const si = (py * FW + px) * 4;
    const sa = s[si + 3];
    if (sa === 0) return;
    const wa = w * sa;
    r += s[si] * wa;
    g += s[si + 1] * wa;
    b += s[si + 2] * wa;
    a += wa;
  };
  add(x0, y0, (1 - tx) * (1 - ty));
  add(x1, y0, tx * (1 - ty));
  add(x0, y1, (1 - tx) * ty);
  add(x1, y1, tx * ty);
  if (a < 1) return;
  d[di] = Math.min(255, Math.round(r / a));
  d[di + 1] = Math.min(255, Math.round(g / a));
  d[di + 2] = Math.min(255, Math.round(b / a));
  d[di + 3] = Math.min(255, Math.round(a));
}

/** One frame (1..CYCLE) of the walk (or run) cycle, facing right, on a 160×240 canvas. */
export function strideFrame(im: HTMLImageElement, frame: number, run: boolean): HTMLCanvasElement {
  const { data: src, m } = source(im);
  const phi = ((frame - 1) / CYCLE) * Math.PI * 2;
  const spread = Math.sin(phi);           // +: right-hand leg forward, -: left-hand leg forward
  const pass = Math.cos(phi);             // ±1 when the legs pass each other
  const trailWave = Math.sin(phi - 0.85); // delayed phase for cape/hair follow-through
  const strideAmt = run ? 32 : 20;        // px the feet move at contact
  const liftAmt = run ? 22 : 13;          // px the swinging foot rises
  const bob = (run ? 9.5 : 5.5) * (1 - Math.abs(spread)); // up when the legs pass
  const sway = (run ? 0.07 : 0.042) * spread;             // shoulders turn against the stride
  const legLen = Math.max(20, FEET - m.hip);
  const upperLen = Math.max(30, m.hip - m.top);

  const out = new ImageData(FW, FH);
  const s = src.data, d = out.data;
  for (let y = 0; y < FH; y++) {
    const below = y - m.hip;
    for (let x = 0; x < FW; x++) {
      let fx = x, fy = y + bob; // sample position in the source (bob lifts the drawing)
      if (below <= 0) {
        const u = Math.min(1, -below / upperLen);
        fx += sway * below; // upper body: counter-rotation about the hips
        // outer arms & weapons counter-swing opposite the legs
        const armBand = Math.exp(-Math.pow((u - 0.42) / 0.28, 2));
        const sideX = x - m.torsoX;
        const armMask = Math.max(0, Math.min(1, (Math.abs(sideX) - m.torsoHalfW * 0.48) / Math.max(8, m.torsoHalfW * 0.55)));
        if (armMask > 0.01 && armBand > 0.01) {
          const armDir = sideX >= 0 ? 1 : -1;
          fx += armDir * spread * (run ? 10 : 6) * armBand * armMask;
          fy += armDir * spread * (run ? 4 : 2.2) * armBand * armMask;
        }
        // trailing hair / cloak flutters behind the direction of motion
        const backMask = Math.max(0, Math.min(1, (m.torsoX - x - m.torsoHalfW * 0.22) / Math.max(10, m.torsoHalfW * 0.75)));
        if (backMask > 0.01) {
          fx += (run ? 5.5 : 2.2) * backMask * (0.55 + 0.45 * trailWave) * (1 - u * 0.45);
          fy += (run ? 3.5 : 1.5) * backMask * trailWave * (1 - u * 0.35);
        }
      } else {
        const t = Math.min(1, below / legLen);
        const softT = m.soft * (1 - 0.42 * t);                  // tighter separation near the boots
        const w = Math.tanh((x - m.legX) / softT);              // -1 left-hand leg … +1 right-hand leg
        const ease = t * t * (3 - 2 * t);                       // hips still, feet move most
        const knee = Math.sin(t * Math.PI);                     // peaks at the knee
        const swing = w * spread;                               // >0 front leg, <0 back leg
        const swingSide = pass > 0 ? (1 + w) * 0.5 : (1 - w) * 0.5;
        fy -= bob * ease * (1 - Math.abs(pass) * swingSide * 0.55); // planted foot stays grounded
        fx -= swing * strideAmt * ease * (swing > 0 ? 1.05 : 0.85);
        // knee pushes forward and foot lifts smoothly on the passing leg
        fx -= Math.abs(pass) * swingSide * (run ? 7.5 : 4) * knee;
        fy += Math.abs(pass) * swingSide * liftAmt * ease;
        // trailing heel lifts slightly on push-off
        if (swing < 0) fy += -swing * (run ? 6.5 : 2.8) * ease;
      }
      sampleBilinear(s, fx, fy, d, (y * FW + x) * 4);
    }
  }
  const cv = document.createElement('canvas');
  cv.width = FW; cv.height = FH;
  const g = cv.getContext('2d')!;
  const lean = run ? 0.105 : 0.024;
  const tmp = document.createElement('canvas');
  tmp.width = FW; tmp.height = FH;
  tmp.getContext('2d')!.putImageData(out, 0, 0);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.translate(m.legX, FEET); g.rotate(lean); g.translate(-m.legX, -FEET);
  g.drawImage(tmp, 0, 0);
  return cv;
}
