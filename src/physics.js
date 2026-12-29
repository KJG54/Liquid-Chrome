/** The physics of the liquid metal: how the surface moves, how the object turns,
 *  when it changes shape, and whether the pointer is touching it. No drawing here.
 *
 *  The surface is a real drop, held together by surface tension. A drop's surface
 *  can be described as a sum of smooth standing waves (spherical harmonics). Each
 *  wave is a spring: surface tension pulls it back at the rate Rayleigh worked out
 *  for liquid drops, and thickness damps the small waves faster than the big ones.
 *  Every wave is smooth, so their sum is too, and it can't form sharp points.
 *
 *  Positions x, y are in uv units: 0 is the centre of the element, 1 is half its
 *  height, y up. Directions are unit vectors [x, y, z] from the object's centre. */

const TOP_WAVE = 12;                          // higher means finer ripples
const MODES = (TOP_WAVE + 1) ** 2;
const PAIRS = (TOP_WAVE + 1) * (TOP_WAVE + 2) / 2;
const TERMS = (TOP_WAVE + 1) * 2;             // a cosine and a sine for each m

/** Size of the height map: longitude by latitude, plus two spare rows past each
 *  pole so the shader can blend smoothly over the poles. */
export const LON = 96, LAT = 48, ROWS = LAT + 4;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smoothstep = (t) => t * t * (3 - 2 * t);
/** How far to move toward a goal in d seconds. The same at any frame rate. */
const ease = (rate, d) => 1 - Math.exp(-rate * d);

// Legendre values for one latitude, at index l * (l + 1) / 2 + m.
const legendre = (out, at, c, s) => {
  out[at] = 0.28209479;
  for (let m = 0; m <= TOP_WAVE; m++) {
    const mm = at + m * (m + 1) / 2 + m;
    if (m > 0) out[mm] = Math.sqrt((2 * m + 1) / (2 * m)) * s * out[at + (m - 1) * m / 2 + m - 1];
    if (m < TOP_WAVE) out[at + (m + 1) * (m + 2) / 2 + m] = Math.sqrt(2 * m + 3) * c * out[mm];
    for (let l = m + 2; l <= TOP_WAVE; l++) {
      const a = Math.sqrt((4 * l * l - 1) / (l * l - m * m));
      const b = Math.sqrt(((l - 1) ** 2 - m * m) / (4 * (l - 1) ** 2 - 1));
      out[at + l * (l + 1) / 2 + m] = a * (c * out[at + (l - 1) * l / 2 + m] - b * out[at + (l - 2) * (l - 1) / 2 + m]);
    }
  }
};

// Tables that turn waves into heights. Worked out once.
const BY_LAT = new Float64Array(LAT * PAIRS), BY_LON = new Float64Array(LON * TERMS);
for (let j = 0; j < LAT; j++) {
  const a = (j + 0.5) * Math.PI / LAT;
  legendre(BY_LAT, j * PAIRS, Math.cos(a), Math.sin(a));
}
for (let i = 0; i < LON; i++) {
  for (let m = 0; m <= TOP_WAVE; m++) {
    const a = m * (i + 0.5) * 2 * Math.PI / LON, k = m ? Math.SQRT2 : 1;
    BY_LON[i * TERMS + m * 2] = k * Math.cos(a);
    BY_LON[i * TERMS + m * 2 + 1] = k * Math.sin(a);
  }
}

/** The five shapes, in the order it morphs through them. Each gives the distance
 *  to its surface. Keep them in step with the same shapes in the shader (FRAG in
 *  liquid-sphere.js), or the pointer won't match what you see. */
export const SHAPES = {
  'sphere': (x, y, z) => Math.hypot(x, y, z) - 1,
  'teardrop': (x, y, z) => {
    const h = clamp((y + 0.5) / 1.6, 0, 1);
    const k = 1 - 0.42 * h * h * h * (h * (h * 6 - 15) + 10);
    return Math.hypot(Math.hypot(x, z) / k, y / 1.15) - 1;
  },
  'rounded cube': (x, y, z) => {
    const a = Math.abs(x) - 0.34, b = Math.abs(y) - 0.34, c = Math.abs(z) - 0.34;
    return Math.cbrt(Math.max(a, 0) ** 3 + Math.max(b, 0) ** 3 + Math.max(c, 0) ** 3)
      + Math.min(Math.max(a, b, c), 0) - 0.51;
  },
  'peanut': (x, y, z) => {
    const a = Math.hypot(x, y - 0.42, z) - 0.72, b = Math.hypot(x, y + 0.42, z) - 0.72;
    const h = clamp(0.5 + 0.5 * (b - a) / 0.38, 0, 1);
    return b + (a - b) * h - 0.38 * h * (1 - h);
  },
  // Tilted toward the viewer, so the hole shows.
  'torus': (x, y, z) => {
    const ty = 0.5 * y - 0.8660254 * z, tz = 0.8660254 * y + 0.5 * z;
    return Math.hypot(Math.hypot(x, tz) - 0.68, ty) - 0.32;
  },
};
const DISTANCE = Object.values(SHAPES);

export class LiquidPhysics {
  /** What the renderer reads. */
  field = new Float32Array(LON * ROWS);       // height of the surface
  weights = [1, 0, 0, 0, 0];                  // how much of each shape; sums to 1
  turn = [0, 0, 0, 1];                        // orientation, a unit quaternion
  energy = 0;                                 // 0 at rest, up to 1 when thrown about
  roam = 0;                                   // how far the surroundings have turned, in whole turns
  lean = [0, 0];                              // how far the reflections lean, in radians, right and up

  /** Settings by name. liquid-sphere.js fills them in; see SETTINGS there. */
  settings;

  #height = new Float64Array(MODES);          // each wave's height and speed,
  #speed = new Float64Array(MODES);           // at index l * l + l + m
  #folds = new Float64Array(MODES);
  #swellA = new Float64Array(MODES);
  #swellB = new Float64Array(MODES);
  #scratch = new Float64Array(PAIRS);
  #terms = new Float64Array(TERMS);

  #clock = 0; #drift = 0;                     // time for the idle sway, and for the folds
  #from = 0; #to = 1; #since = 0;             // shape cycle
  #spin = [0, 0];                             // turning speed about the screen's x and y
  #dragging = false; #hovering = false;
  #last = [0, 0];                             // last pointer position
  #touch = [0, 0, 1];                         // direction to the point under the pointer
  #trail = null;                              // where the pointer's swell is; it glides after #touch

  constructor(settings) {
    this.settings = settings;
    this.#buildField();
  }

  /** How disturbed the surface is. 0 is perfectly calm. */
  get waves() { return Math.hypot(...this.#height); }

  /** Advance by dt seconds. speed scales the shape cycle; 0 also stops the idle sway. */
  step(dt, speed) {
    const s = this.settings, d = clamp(dt, 0, 0.05);
    if (speed > 0) this.#clock += d;
    const changing = this.#morph(d, speed);

    // After a drag the turn coasts and slows down.
    if (!this.#dragging) this.#rotate(this.#spin[0] * d, this.#spin[1] * d);
    const fade = Math.exp(-s['coast'] * d);
    this.#spin[0] *= fade;
    this.#spin[1] *= fade;

    const stirred = this.#follow(d);
    this.#moveTogether(d, stirred, changing, speed > 0);
    this.#flow(d, speed > 0 ? s['idle'] : 0);
    this.#buildField();
  }

  /** The pointer is at x, y. Returns whether it is touching the object. */
  hover(x, y, zoom) {
    this.#hovering = this.#pick(x, y, zoom);
    if (this.#hovering) this.#last = [x, y];
    return this.#hovering;
  }

  /** The pointer has left. */
  leave() { this.#hovering = false; }

  /** Press the surface at x, y, if the object is there. */
  poke(x, y, zoom, strength) {
    if (this.#pick(x, y, zoom)) this.#press(this.#touch, strength);
  }

  /** Grab the object at x, y. Returns false and does nothing if it isn't there. */
  dragStart(x, y, zoom) {
    if (!this.#pick(x, y, zoom)) return false;
    this.#dragging = true;
    this.#hovering = false;
    this.#spin = [0, 0];
    this.#last = [x, y];
    return true;
  }

  /** Turn the grabbed object. dt is the seconds since the last call. */
  dragMove(x, y, dt) {
    if (!this.#dragging) return;
    const dx = x - this.#last[0], dy = y - this.#last[1], grip = this.settings['grip'];
    this.#tug(dx, dy);
    this.#rotate(-dy * grip, dx * grip);
    this.#last = [x, y];
    const t = clamp(dt, 0.004, 0.1);
    this.#spin[0] = this.#spin[0] * 0.6 + clamp(-dy * grip / t, -9, 9) * 0.4;
    this.#spin[1] = this.#spin[1] * 0.6 + clamp(dx * grip / t, -9, 9) * 0.4;
  }

  /** Let go. The turn keeps its speed and coasts. */
  dragEnd() { this.#dragging = false; }

  // ---- Shape ----------------------------------------------------------------

  // Rest on one shape, blend to the next, repeat. Holding a shape parks the cycle
  // on it. Returns how fast the shape is changing.
  #morph(d, speed) {
    const { rest, blend, hold } = this.settings, count = DISTANCE.length;
    if (hold > 0) {
      this.#from = hold - 1;
      this.#to = hold % count;
      this.#since = 0;
    }
    this.#since += d * speed;
    if (this.#since >= rest + blend) {
      this.#from = this.#to;
      this.#to = (this.#to + 1) % count;
      this.#since = 0;
    }
    const u = clamp((this.#since - rest) / blend, 0, 1), t = smoothstep(u);
    // Ease toward the blend, so changing a setting never makes the shape jump.
    const k = ease(5, d);
    for (let i = 0; i < count; i++) {
      const goal = i === this.#to ? t : i === this.#from ? 1 - t : 0;
      this.weights[i] += (goal - this.weights[i]) * k;
    }
    return hold > 0 ? 0 : 6 * u * (1 - u) * speed / blend;
  }

  // ---- Turning ----------------------------------------------------------------

  // Turn by ax about the screen's x axis and ay about its y axis, in radians.
  #rotate(ax, ay) {
    const angle = Math.hypot(ax, ay);
    if (angle < 1e-7) return;
    const k = Math.sin(angle / 2) / angle, x = ax * k, y = ay * k, w = Math.cos(angle / 2);
    const [qx, qy, qz, qw] = this.turn;
    const q = [w * qx + x * qw + y * qz, w * qy + y * qw - x * qz, w * qz + x * qy - y * qx, w * qw - x * qx - y * qy];
    const n = Math.hypot(...q);
    this.turn = q.map((v) => v / n);
  }

  // Turn a direction on screen into the object's own space.
  #toObject(x, y, z) {
    const [a, b, c, w] = this.turn, qx = -a, qy = -b, qz = -c;
    const cx = 2 * (qy * z - qz * y), cy = 2 * (qz * x - qx * z), cz = 2 * (qx * y - qy * x);
    return [x + w * cx + qy * cz - qz * cy, y + w * cy + qz * cx - qx * cz, z + w * cz + qx * cy - qy * cx];
  }

  // Is the pointer touching the object, whatever its shape right now? Follows one
  // ray into the scene, as the shader does, but without the small liquid waves.
  #pick(x, y, zoom) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    const away = 3.2 / zoom, n = Math.hypot(x * 0.95, y * 0.95, 1);
    const [ox, oy, oz] = this.#toObject(0, 0, away);
    const [rx, ry, rz] = this.#toObject(x * 0.95 / n, y * 0.95 / n, -1 / n);
    for (let i = 0, t = 0.05; i < 96 && t <= 9; i++) {
      const px = ox + rx * t, py = oy + ry * t, pz = oz + rz * t;
      let d = 0;
      for (let k = 0; k < DISTANCE.length; k++) if (this.weights[k]) d += this.weights[k] * DISTANCE[k](px, py, pz);
      if (d < 0.01) {
        const r = Math.max(Math.hypot(px, py, pz), 1e-4);
        this.#touch = [px / r, py / r, pz / r];
        return true;
      }
      t += Math.max(d * 0.9, 0.004);
    }
    return false;
  }

  // ---- Stirring ---------------------------------------------------------------

  // Glide the pointer's swell after the pointer, dragging the surface with it. A
  // still pointer adds nothing, so the surface comes to rest. Returns its speed.
  #follow(d) {
    if (!this.#hovering || d <= 0) { this.#trail = null; return 0; }
    if (!this.#trail) { this.#trail = this.#touch; return 0; }   // just arrived: no jolt
    const from = this.#trail, k = ease(this.settings['follow'], d);
    const to = from.map((v, i) => v + (this.#touch[i] - v) * k), n = Math.hypot(...to);
    if (n < 0.01) { this.#trail = null; return 0; }
    this.#trail = to.map((v) => v / n);
    const moved = this.#trail.reduce((sum, v, i) => sum + Math.abs(v - from[i]), 0);
    if (moved > 1e-5) this.#stroke(from, this.#trail);
    return moved / d;
  }

  // The hand drags the surface along with it, and the rest catches up.
  #tug(dx, dy) {
    const k = this.settings['together'];
    if (k <= 0) return;
    const pull = this.#toObject(clamp(dx, -0.3, 0.3), clamp(dy, -0.3, 0.3), 0);
    const to = this.#touch.map((v, i) => v + pull[i] * 1.6 * k), n = Math.hypot(...to);
    if (n > 0.01) this.#stroke(this.#touch, to.map((v) => v / n));
  }

  // Slide the pointer's swell from one direction to another.
  #stroke(from, to) {
    this.#swell(this.#swellA, from);
    this.#swell(this.#swellB, to);
    const push = this.settings['stir'];
    for (let i = 4; i < MODES; i++) this.#speed[i] += (this.#swellB[i] - this.#swellA[i]) * push;
  }

  // Press the surface in once, and let it spring back.
  #press(at, strength) {
    this.#swell(this.#swellB, at);
    for (let i = 4; i < MODES; i++) this.#speed[i] -= this.#swellB[i] * strength;
  }

  // How much of each wave makes a soft swell centred on a direction, scaled so it
  // peaks at 1. Waves 0 and 1 stay out: they would change the drop's volume or
  // move it off its centre.
  #swell(out, [x, y, z]) {
    const s = Math.hypot(x, z), cx = s > 1e-5 ? x / s : 1, sx = s > 1e-5 ? z / s : 0;
    legendre(this.#scratch, 0, y, s);
    const wide = this.settings['stir-width'] ** 2;
    for (let l = 2; l <= TOP_WAVE; l++) {
      const k = 2 * Math.PI * wide * Math.exp(-0.5 * l * (l + 1) * wide);
      let cm = 1, sm = 0;
      for (let m = 0; m <= l; m++) {
        const p = this.#scratch[l * (l + 1) / 2 + m] * k;
        if (m === 0) out[l * l + l] = p;
        else {
          out[l * l + l + m] = p * cm * Math.SQRT2;
          out[l * l + l - m] = p * sm * Math.SQRT2;
        }
        [cm, sm] = [cm * cx - sm * sx, sm * cx + cm * sx];
      }
    }
  }

  // ---- Moving as one ------------------------------------------------------------

  // Stirring, spinning and changing shape all feed one energy, and everything else
  // reads from it: the folds drift faster and deepen, the reflections slide round
  // and lean toward the pointer, and the spin throws the liquid about. When you
  // stop, the energy drains and they all calm down together.
  #moveTogether(d, stirred, changing, awake) {
    const k = this.settings['together'], [sx, sy] = this.#spin, spin = Math.hypot(sx, sy);
    const drive = clamp(0.34 * stirred + 0.18 * spin + 0.45 * changing, 0, 1);
    this.energy += (drive - this.energy) * ease(drive > this.energy ? 5 : 1.1, d);
    const e = this.energy * k;

    this.#drift += d * ((awake ? 1 : 0) + 7 * e);
    this.roam = (this.roam + d * ((awake ? 0.003 * k : 0) + 0.05 * e)) % 1;

    // The reflections lean toward the pointer, and trail behind a spin.
    const near = this.#hovering ? 1.1 : 0, soft = ease(2.6, d);
    this.lean[0] += (k * (near * this.#last[0] - clamp(sy, -8, 8) * 0.05) - this.lean[0]) * soft;
    this.lean[1] += (k * (near * this.#last[1] + clamp(sx, -8, 8) * 0.05) - this.lean[1]) * soft;

    // Spinning throws the liquid outward: it sinks at the axis and bulges between.
    if (k > 0 && spin > 0.2) {
      const axis = this.#toObject(sx / spin, sy / spin, 0), force = k * d * Math.min(spin * spin, 36) * 0.16;
      this.#press(axis, force);
      this.#press(axis.map((v) => -v), force);
    }
    // Changing shape stretches it upward, so it settles with a wobble.
    this.#speed[6] += k * d * changing * 1.1;
  }

  // ---- The liquid ---------------------------------------------------------------

  // Advance every wave by d seconds. Implicit, so it is stable at any frame rate.
  #flow(d, idle) {
    const { spring, settle, thickness } = this.settings, height = this.#height, speed = this.#speed;
    // A slow sway in the largest waves keeps the drop alive when left alone.
    for (let i = 4; i < 16; i++) speed[i] += idle * d * Math.sin(this.#clock * (0.55 + 0.07 * i) + i * 2.4);
    const h = d / 4;
    for (let l = 2; l <= TOP_WAVE; l++) {
      const pull = spring * l * (l - 1) * (l + 2), damp = settle + thickness * l * (l + 1);
      const scale = 1 / (1 + h * damp + h * h * pull);
      for (let i = l * l; i < (l + 1) ** 2; i++) {
        let a = height[i], v = speed[i];
        for (let n = 0; n < 4; n++) {
          v = (v - h * pull * a) * scale;
          a += h * v;
        }
        height[i] = a;
        speed[i] = v;
      }
    }
  }

  // Slow folds that stay on the surface at rest. They bend reflections into pools
  // and loops, which is what makes a round mirror look poured.
  #fold() {
    const deeper = 1 + 0.45 * this.energy * this.settings['together'];
    for (let l = 2; l < 8; l++) {
      const size = this.settings['folds'] * deeper * 0.075 / (1 + 0.16 * l);
      for (let i = l * l; i < (l + 1) ** 2; i++) {
        this.#folds[i] = size * Math.sin(this.#drift * (0.10 + 0.05 * Math.sin(i * 1.7)) + i * i * 0.73);
      }
    }
  }

  // Turn the waves into the height map the shader reads.
  #buildField() {
    this.#fold();
    const field = this.field, terms = this.#terms, height = this.#height, folds = this.#folds;
    const limit = this.settings['wave-limit'];
    for (let j = 0; j < LAT; j++) {
      const p = j * PAIRS;
      for (let m = 0; m <= TOP_WAVE; m++) {
        let c = 0, s = 0;
        for (let l = m; l <= TOP_WAVE; l++) {
          const q = BY_LAT[p + l * (l + 1) / 2 + m], mid = l * l + l;
          c += q * (height[mid + m] + folds[mid + m]);
          if (m > 0) s += q * (height[mid - m] + folds[mid - m]);
        }
        terms[m * 2] = c;
        terms[m * 2 + 1] = s;
      }
      const row = (j + 2) * LON;
      for (let i = 0; i < LON; i++) {
        let v = 0;
        for (let m = 0, w = i * TERMS; m < TERMS; m++) v += terms[m] * BY_LON[w + m];
        field[row + i] = v / Math.sqrt(1 + (v / limit) ** 2);   // never bulges past the limit
      }
    }
    // Past a pole, the next row is the same latitude half a turn away.
    for (let i = 0; i < LON; i++) {
      const o = (i + LON / 2) % LON;
      field[LON + i] = field[2 * LON + o];
      field[i] = field[3 * LON + o];
      field[(LAT + 2) * LON + i] = field[(LAT + 1) * LON + o];
      field[(LAT + 3) * LON + i] = field[LAT * LON + o];
    }
  }
}
