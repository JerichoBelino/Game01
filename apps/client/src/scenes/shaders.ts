/**
 * GPU shaders (GLSL) for the world:
 *  - WaterFX: moving caustic light, wave shading and sparkles over the water (reads a depth mask);
 *  - Wind: a batched pipeline whose vertex shader sways the tops of trees and palms;
 *  - RimFX: a warm light catching the hero's edge;
 *  - GradeFX: colour grade by the player's real time of day, plus a soft vignette;
 *  - ShockFX: a ripple and colour split that rings out from big battle hits.
 * Everything is skipped on the Canvas renderer (no WebGL).
 */
import Phaser from 'phaser';

const WATER_FRAG = `
#define SHADER_NAME WILDBOND_WATER
precision mediump float;
uniform sampler2D uMainSampler;
uniform float uTime;
uniform vec2 uRes;
uniform vec2 uScroll;
varying vec2 outTexCoord;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

void main() {
  vec4 mask = texture2D(uMainSampler, outTexCoord);
  float m = mask.a;
  if (m < 0.01) { gl_FragColor = vec4(0.0); return; }
  float depth = mask.r / m;                                   // 0 shallow … 1 deep
  vec2 screen = vec2(outTexCoord.x, 1.0 - outTexCoord.y) * uRes;
  vec2 world = screen + uScroll;
  vec2 q = vec2(world.x, world.y * 2.0) * 0.045;              // undo the isometric squash
  float t = uTime;
  // caustics: thin bright lines where two warped wave fields cancel
  float a = sin(q.x + sin(q.y * 1.7 + t * 0.9) * 1.3 + t * 0.7);
  float b = sin(q.y * 1.3 + sin(q.x * 1.1 - t * 0.8) * 1.4 - t * 0.6);
  float caust = pow(1.0 - abs(a + b) * 0.5, 7.0) * (0.75 - 0.45 * depth);
  // broad swells: gentle darker bands drifting across
  float swell = 0.5 + 0.5 * sin(q.x * 0.35 + q.y * 0.55 - t * 0.45);
  float shade = swell * (0.10 + 0.12 * depth);
  // sparkles: a few cells twinkle at a time
  vec2 cell = floor(q * 2.2);
  float h = hash(cell);
  float spark = step(0.965, h) * pow(max(0.0, sin(t * 2.2 + h * 60.0)), 24.0);
  float hi = clamp(caust * 0.55 + spark * 0.9, 0.0, 1.0);
  // premultiplied: white light over a faint deep-blue shade
  vec3 rgb = vec3(0.86, 0.97, 1.0) * hi + vec3(0.0, 0.04, 0.10) * shade * (1.0 - hi);
  float alpha = hi + shade * (1.0 - hi);
  gl_FragColor = vec4(rgb, alpha) * m;
}`;

export class WaterFX extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  constructor(game: Phaser.Game) { super({ game, name: 'WaterFX', fragShader: WATER_FRAG }); }
  onPreRender() {
    const cam = this.game.scene.getScene('world')?.cameras?.main;
    this.set1f('uTime', this.game.loop.time / 1000);
    this.set2f('uRes', this.renderer.width, this.renderer.height);
    this.set2f('uScroll', cam?.scrollX ?? 0, cam?.scrollY ?? 0);
  }
}

const RIM_FRAG = `
#define SHADER_NAME WILDBOND_RIM
precision mediump float;
uniform sampler2D uMainSampler;
uniform vec2 uRes;
varying vec2 outTexCoord;
void main() {
  vec4 c = texture2D(uMainSampler, outTexCoord);
  vec2 px = 1.0 / uRes;
  // light from the upper left: an edge facing it has empty space in that direction
  float behind = texture2D(uMainSampler, outTexCoord + vec2(-2.0, 2.0) * px).a;
  float rim = clamp(c.a - behind, 0.0, 1.0);
  c.rgb += vec3(1.0, 0.86, 0.58) * rim * 0.55 * c.a;
  // and a whisper of cool light on the shadow side so the figure lifts off the ground
  float back = texture2D(uMainSampler, outTexCoord + vec2(2.0, -1.0) * px).a;
  c.rgb += vec3(0.45, 0.65, 1.0) * clamp(c.a - back, 0.0, 1.0) * 0.25 * c.a;
  gl_FragColor = c;
}`;

export class RimFX extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  constructor(game: Phaser.Game) { super({ game, name: 'RimFX', fragShader: RIM_FRAG }); }
  onPreRender() { this.set2f('uRes', this.renderer.width, this.renderer.height); }
}

const GRADE_FRAG = `
#define SHADER_NAME WILDBOND_GRADE
precision mediump float;
uniform sampler2D uMainSampler;
uniform vec3 uTint;
uniform float uBright;
uniform float uSat;
uniform float uVig;
varying vec2 outTexCoord;
void main() {
  vec4 c = texture2D(uMainSampler, outTexCoord);
  float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  vec3 g = mix(vec3(l), c.rgb, uSat) * uTint * uBright;
  float d = distance(outTexCoord, vec2(0.5));
  g *= 1.0 - uVig * smoothstep(0.38, 0.85, d);
  gl_FragColor = vec4(g, c.a);
}`;

/** Colour grade keyframes by local hour: [hour, tint r, g, b, brightness, saturation]. */
const DAY: [number, number, number, number, number, number][] = [
  [0, 0.74, 0.82, 1.06, 0.80, 0.80],
  [5, 0.80, 0.84, 1.02, 0.86, 0.85],
  [7, 1.06, 0.94, 0.88, 0.98, 1.02],  // dawn: rosy
  [10, 1.00, 1.00, 1.00, 1.00, 1.06], // day
  [16, 1.02, 1.00, 0.96, 1.00, 1.06],
  [18.5, 1.12, 0.96, 0.80, 0.98, 1.10], // golden hour
  [20.5, 0.96, 0.86, 0.98, 0.90, 0.92], // dusk
  [22, 0.76, 0.83, 1.05, 0.82, 0.82],
  [24, 0.74, 0.82, 1.06, 0.80, 0.80],
];
export function gradeAt(hour: number) {
  let i = 0;
  while (i < DAY.length - 2 && DAY[i + 1][0] <= hour) i++;
  const [h0, ...a] = DAY[i], [h1, ...b] = DAY[i + 1];
  const k = Math.min(1, Math.max(0, (hour - h0) / (h1 - h0)));
  const v = a.map((x, j) => x + (b[j] - x) * k);
  return { tint: [v[0], v[1], v[2]] as [number, number, number], bright: v[3], sat: v[4] };
}

/** `?hour=18` in the address previews another time of day. */
const FORCED_HOUR = (() => { const h = Number(new URLSearchParams(location.search).get('hour')); return Number.isFinite(h) && h >= 0 && h < 24 && location.search.includes('hour=') ? h : null; })();

export class GradeFX extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  constructor(game: Phaser.Game) { super({ game, name: 'GradeFX', fragShader: GRADE_FRAG }); }
  onPreRender() {
    const d = new Date();
    const g = gradeAt(FORCED_HOUR ?? d.getHours() + d.getMinutes() / 60);
    this.set3f('uTint', ...g.tint);
    this.set1f('uBright', g.bright);
    this.set1f('uSat', g.sat);
    this.set1f('uVig', 0.32);
  }
}

// Phaser 3.90's multi-texture vertex shader (src/renderer/webgl/shaders/src/Multi.vert) with the sway added.
const WIND_VERT = `
#define SHADER_NAME WILDBOND_WIND_VS
precision mediump float;
uniform mat4 uProjectionMatrix;
uniform vec2 uResolution;
uniform float uTime;
uniform vec2 uScroll;
attribute vec2 inPosition;
attribute vec2 inTexCoord;
attribute float inTexId;
attribute float inTintEffect;
attribute vec4 inTint;
varying vec2 outTexCoord;
varying float outTexId;
varying float outTintEffect;
varying vec4 outTint;
void main () {
  vec2 pos = inPosition;
  vec2 w = pos + uScroll;
  float top = 1.0 - inTexCoord.y;
  float gust = 0.6 + 0.4 * sin(uTime * 0.35 + w.x * 0.002);
  float sway = (sin(uTime * 1.25 + w.x * 0.013 + w.y * 0.009) * 0.65 + sin(uTime * 2.1 + w.x * 0.031) * 0.35) * gust;
  pos.x += sway * 5.0 * top * top;
  gl_Position = uProjectionMatrix * vec4(pos, 1.0, 1.0);
  outTexCoord = inTexCoord;
  outTexId = inTexId;
  outTint = inTint;
  outTintEffect = inTintEffect;
}`;

/** Sways the top of each quad (trees, palms) in a gentle gust; the base stays planted. Batched: no extra passes. */
export class WindPipeline extends Phaser.Renderer.WebGL.Pipelines.MultiPipeline {
  constructor(game: Phaser.Game) { super({ game, name: 'Wind', vertShader: WIND_VERT }); }
  onRender(_scene: Phaser.Scene, camera: Phaser.Cameras.Scene2D.Camera) {
    this.set1f('uTime', this.game.loop.time / 1000);
    this.set2f('uScroll', camera.scrollX, camera.scrollY);
  }
}

const SHOCK_FRAG = `
#define SHADER_NAME WILDBOND_SHOCK
precision mediump float;
uniform sampler2D uMainSampler;
uniform vec2 uCenter;   // where the hit landed, 0..1 (GL: y up)
uniform float uT;       // wave progress 0..1
uniform float uAmp;     // strength 0..1 (0 = no wave)
uniform float uChroma;  // colour split for crits, 0..1
uniform float uAspect;  // width / height
varying vec2 outTexCoord;
void main() {
  vec2 uv = outTexCoord;
  vec2 d = uv - uCenter;
  d.x *= uAspect;
  float dist = length(d);
  vec2 dir = dist > 0.0001 ? d / dist : vec2(0.0);
  dir.x /= uAspect;
  float radius = uT * 0.42;
  float ring = smoothstep(0.07, 0.0, abs(dist - radius)) * (1.0 - uT) * uAmp;
  vec2 off = dir * ring * 0.03;
  float ch = uChroma * 0.006 + ring * 0.004;
  float r = texture2D(uMainSampler, uv - off + dir * ch).r;
  vec4 c = texture2D(uMainSampler, uv - off);
  float b = texture2D(uMainSampler, uv - off - dir * ch).b;
  vec3 col = vec3(r, c.g, b) + ring * 0.10;
  gl_FragColor = vec4(col, c.a);
}`;

/** A ripple of light that rings out from a big hit (and a colour split on crits). Drive it with fire(). */
export class ShockFX extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  private t = 1;
  private amp = 0;
  private chroma = 0;
  private cx = 0.5;
  private cy = 0.5;
  constructor(game: Phaser.Game) { super({ game, name: 'ShockFX', fragShader: SHOCK_FRAG }); }
  /** x, y in screen pixels; strength 0..1. */
  fire(x: number, y: number, strength: number, chroma = 0) {
    this.cx = x / this.renderer.width;
    this.cy = 1 - y / this.renderer.height;
    this.t = 0;
    this.amp = strength;
    this.chroma = Math.max(this.chroma, chroma);
  }
  /** Advance by real milliseconds. */
  advance(ms: number) {
    if (this.t < 1) this.t = Math.min(1, this.t + ms / 480);
    this.chroma = Math.max(0, this.chroma - ms / 260);
  }
  onPreRender() {
    this.set2f('uCenter', this.cx, this.cy);
    this.set1f('uT', this.t);
    this.set1f('uAmp', this.t < 1 ? this.amp : 0);
    this.set1f('uChroma', this.chroma);
    this.set1f('uAspect', this.renderer.width / this.renderer.height);
  }
}

/** Registers the shaders once per game. Returns false on the Canvas renderer. */
export function installFx(game: Phaser.Game): boolean {
  const r = game.renderer;
  if (!(r instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return false;
  const p = r.pipelines;
  if (!p.has('Wind')) {
    p.add('Wind', new WindPipeline(game));
    p.addPostPipeline('WaterFX', WaterFX);
    p.addPostPipeline('RimFX', RimFX);
    p.addPostPipeline('GradeFX', GradeFX);
    p.addPostPipeline('ShockFX', ShockFX);
  }
  return true;
}
