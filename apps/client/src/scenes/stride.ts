/**
 * Walk and run cycles for painted figures, built from a single painting via a 2.5D articulated rig.
 *
 * Each hero painting (160×240, feet at y=228) is split once into soft-feathered parts:
 *  - Upper body (torso, head, arms, weapon) pivoted at the hips;
 *  - Two independent 2-bone legs (thigh + shin/boot) normalized toward the hip center so wide
 *    combat stances step naturally.
 *
 * On every frame (1..CYCLE):
 *  - The two legs swing with opposite phase (θ and θ+π) and genuine knee bend + back heel kick;
 *  - The trailing leg is drawn behind (shaded 0.78×) and the leading leg in front (1.0×), so the
 *    legs visibly cross past each other instead of squishing side-to-side;
 *  - The upper body bounces smoothly, rocks against the stride, and leans forward into a run.
 */
export const CYCLE = 16;
/** Frames on which a foot lands (for dust). */
export const CONTACT_FRAMES = [5, 13];

const FW = 160, FH = 240, FEET = 228;
const DEG = Math.PI / 180;

interface LegParts {
  thigh: HTMLCanvasElement;
  shin: HTMLCanvasElement;
  thighDark: HTMLCanvasElement;
  shinDark: HTMLCanvasElement;
  hipX: number;
}

interface Rig {
  upper: HTMLCanvasElement;
  legL: LegParts;
  legR: LegParts;
  cx: number;
  hip: number;
  knee: number;
}

function makeCanvas(data: ImageData, shiftX = 0): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = FW; cv.height = FH;
  const g = cv.getContext('2d')!;
  if (shiftX) {
    const tmp = document.createElement('canvas');
    tmp.width = FW; tmp.height = FH;
    tmp.getContext('2d')!.putImageData(data, 0, 0);
    g.drawImage(tmp, Math.round(shiftX), 0);
  } else g.putImageData(data, 0, 0);
  return cv;
}

function splitLeg(legData: ImageData, knee: number, shiftX: number): { thigh: HTMLCanvasElement; shin: HTMLCanvasElement; thighDark: HTMLCanvasElement; shinDark: HTMLCanvasElement } {
  const s = legData.data;
  const tOut = new ImageData(FW, FH), sOut = new ImageData(FW, FH);
  const tDark = new ImageData(FW, FH), sDark = new ImageData(FW, FH);
  const td = tOut.data, sd = sOut.data, tdd = tDark.data, sdd = sDark.data;
  for (let y = 0; y < FH; y++) {
    const wt = y <= knee - 5 ? 1 : y >= knee + 5 ? 0 : 1 - (y - (knee - 5)) / 10;
    const ws = 1 - wt;
    for (let x = 0; x < FW; x++) {
      const i = (y * FW + x) * 4;
      const a = s[i + 3];
      if (!a) continue;
      const r = s[i], g = s[i + 1], b = s[i + 2];
      if (wt > 0) {
        const at = Math.round(a * wt);
        td[i] = r; td[i + 1] = g; td[i + 2] = b; td[i + 3] = at;
        tdd[i] = Math.round(r * 0.78); tdd[i + 1] = Math.round(g * 0.78); tdd[i + 2] = Math.round(b * 0.78); tdd[i + 3] = at;
      }
      if (ws > 0) {
        const as = Math.round(a * ws);
        sd[i] = r; sd[i + 1] = g; sd[i + 2] = b; sd[i + 3] = as;
        sdd[i] = Math.round(r * 0.78); sdd[i + 1] = Math.round(g * 0.78); sdd[i + 2] = Math.round(b * 0.78); sdd[i + 3] = as;
      }
    }
  }
  return {
    thigh: makeCanvas(tOut, shiftX),
    shin: makeCanvas(sOut, shiftX),
    thighDark: makeCanvas(tDark, shiftX),
    shinDark: makeCanvas(sDark, shiftX),
  };
}

function buildRig(im: HTMLImageElement): Rig {
  const cv = document.createElement('canvas');
  cv.width = FW; cv.height = FH;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(im, 0, 0);
  const src = g.getImageData(0, 0, FW, FH);
  const s = src.data;

  // Vertical bounds of the painted figure
  let top = FEET;
  for (let y = 0; y < FH && top === FEET; y++) {
    for (let x = 0; x < FW; x++) if (s[(y * FW + x) * 4 + 3] > 60) { top = y; break; }
  }
  const height = Math.max(44, FEET - top);
  const hip = Math.round(FEET - height * 0.43);
  const knee = Math.round(hip + (FEET - hip) * 0.48);

  // Horizontal center of the lower body, and each leg's center
  let sx = 0, n = 0;
  for (let y = hip; y < FEET; y++) for (let x = 0; x < FW; x++) {
    if (s[(y * FW + x) * 4 + 3] > 100) { sx += x; n++; }
  }
  const cx = Math.round(n ? sx / n : FW / 2);

  let lsx = 0, ln = 0, rsx = 0, rn = 0;
  for (let y = hip; y < FEET; y++) for (let x = 0; x < FW; x++) {
    if (s[(y * FW + x) * 4 + 3] > 100) {
      if (x < cx) { lsx += x; ln++; } else { rsx += x; rn++; }
    }
  }
  const lxC = ln ? lsx / ln : cx - 14;
  const rxC = rn ? rsx / rn : cx + 14;

  // Soft-feathered split into upper body + left/right legs
  const upData = new ImageData(FW, FH);
  const lData = new ImageData(FW, FH);
  const rData = new ImageData(FW, FH);
  const ud = upData.data, ld = lData.data, rd = rData.data;

  for (let y = 0; y < FH; y++) {
    const legT = y < hip - 7 ? 0 : y > hip + 11 ? 1 : (y - (hip - 7)) / 18;
    const upT = 1 - legT;
    for (let x = 0; x < FW; x++) {
      const i = (y * FW + x) * 4;
      const a = s[i + 3];
      if (!a) continue;
      if (upT > 0) {
        ud[i] = s[i]; ud[i + 1] = s[i + 1]; ud[i + 2] = s[i + 2]; ud[i + 3] = Math.round(a * upT);
      }
      if (legT > 0) {
        const wR = x <= cx - 4 ? 0 : x >= cx + 4 ? 1 : (x - (cx - 4)) / 8;
        const wL = 1 - wR;
        if (wL > 0) { ld[i] = s[i]; ld[i + 1] = s[i + 1]; ld[i + 2] = s[i + 2]; ld[i + 3] = Math.round(a * legT * wL); }
        if (wR > 0) { rd[i] = s[i]; rd[i + 1] = s[i + 1]; rd[i + 2] = s[i + 2]; rd[i + 3] = Math.round(a * legT * wR); }
      }
    }
  }

  // Pull wide combat stances gently inward toward the hip center so both legs step cleanly
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const lShift = clamp(((cx - 10) - lxC) * 0.6, -20, 20);
  const rShift = clamp(((cx + 10) - rxC) * 0.6, -20, 20);

  return {
    upper: makeCanvas(upData),
    legL: { ...splitLeg(lData, knee, lShift), hipX: lxC + lShift },
    legR: { ...splitLeg(rData, knee, rShift), hipX: rxC + rShift },
    cx,
    hip,
    knee,
  };
}

const rigCache = new WeakMap<HTMLImageElement, Rig>();
function getRig(im: HTMLImageElement): Rig {
  let r = rigCache.get(im);
  if (!r) { r = buildRig(im); rigCache.set(im, r); }
  return r;
}

/** Normalized lift (0 at footfall, 1 at passing peak) for syncing ground shadow size. */
export function strideLift(frame: number, run: boolean): number {
  const phi = ((frame - 1) / CYCLE) * Math.PI * 2;
  return (1 - Math.abs(Math.sin(phi))) * (run ? 1 : 0.6);
}

function drawLeg(g: CanvasRenderingContext2D, leg: LegParts, hipY: number, kneeY: number, bobY: number, thighDeg: number, kneeBendDeg: number, dark: boolean) {
  const hx = leg.hipX;
  const hy = hipY - bobY;
  const tRad = thighDeg * DEG;
  const kRad = (thighDeg + kneeBendDeg) * DEG;
  const kLen = kneeY - hipY;
  // Exact rotated knee world position (Canvas2D rotate(+a) maps (0, kLen) -> (-sin(a)*kLen, cos(a)*kLen))
  const nkx = hx - Math.sin(tRad) * kLen;
  const nky = hy + Math.cos(tRad) * kLen;

  // Shin / boot hinged at the rotated knee
  g.save();
  g.translate(nkx, nky);
  g.rotate(kRad);
  g.drawImage(dark ? leg.shinDark : leg.shin, -hx, -kneeY);
  g.restore();

  // Thigh hinged at the hip
  g.save();
  g.translate(hx, hy);
  g.rotate(tRad);
  g.drawImage(dark ? leg.thighDark : leg.thigh, -hx, -hipY);
  g.restore();
}

/** One frame (1..CYCLE) of the articulated walk (or run) cycle, facing right, on a 160×240 canvas. */
export function strideFrame(im: HTMLImageElement, frame: number, run: boolean): HTMLCanvasElement {
  const rig = getRig(im);
  const phi = ((frame - 1) / CYCLE) * Math.PI * 2;
  const hipAmp = run ? 41 : 23;
  const kneeMax = run ? 64 : 33;
  const backKick = run ? 34 : 11;
  const leanDeg = run ? 13 : 3.2;
  const bob = (run ? 10 : 4.8) * (1 - Math.abs(Math.sin(phi)));

  const legPose = (theta: number) => {
    const s = Math.sin(theta);
    const c = Math.cos(theta);
    const thigh = -s * hipAmp; // +s -> swings forward (right)
    const knee = Math.max(0, c) * kneeMax + Math.max(0, -s) * backKick;
    return { thigh, knee, s };
  };

  const pL = legPose(phi);
  const pR = legPose(phi + Math.PI);

  const cv = document.createElement('canvas');
  cv.width = FW; cv.height = FH;
  const g = cv.getContext('2d')!;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';

  // Far/trailing leg first (shaded 0.78×), then near/leading leg (full brightness)
  const legBob = bob * 0.45;
  if (pL.s < pR.s) {
    drawLeg(g, rig.legL, rig.hip, rig.knee, legBob, pL.thigh, pL.knee, true);
    drawLeg(g, rig.legR, rig.hip, rig.knee, legBob, pR.thigh, pR.knee, false);
  } else {
    drawLeg(g, rig.legR, rig.hip, rig.knee, legBob, pR.thigh, pR.knee, true);
    drawLeg(g, rig.legL, rig.hip, rig.knee, legBob, pL.thigh, pL.knee, false);
  }

  // Upper body pivoted at the hips: forward sprint lean + subtle counter-sway
  const swayDeg = Math.sin(phi) * (run ? 4.2 : 2.2);
  g.save();
  g.translate(rig.cx + (run ? 4 : 0), rig.hip - bob);
  g.rotate((leanDeg + swayDeg) * DEG);
  g.drawImage(rig.upper, -rig.cx, -rig.hip);
  g.restore();

  return cv;
}
