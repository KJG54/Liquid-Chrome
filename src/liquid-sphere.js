/*! <liquid-sphere>: a liquid-metal object you can stir and turn. The surface is a
 *  raymarched signed distance field drawn with WebGL2; physics.js moves it. */
import { LiquidPhysics, SHAPES, LON, LAT } from './physics.js';

(() => {
  if (typeof customElements === 'undefined' || customElements.get('liquid-sphere')) return;

  // The photos, from Poly Haven (polyhaven.com), free to use under CC0. The build
  // puts each file from assets/ in place of its name. To make the file smaller,
  // delete a line here.
  const PHOTOS = {
    'Bridge at sunset': '__PHOTO_bridge-sunset__',
    'Photo studio': '__PHOTO_photo-studio__',
    'Neon studio': '__PHOTO_neon-studio__',
    'Venice waterfront': '__PHOTO_venice__',
  };
  const SHAPE_NAMES = Object.keys(SHAPES);
  // Every setting, as [default, lowest, highest, step, group, label, what it does].
  // Each is an attribute you can change at any time. The physics reads the Liquid,
  // Movement and Together ones by name.
  const SETTINGS = {
    'stir':          [4.2, 0, 8, 0.1, 'Liquid', 'Stir strength', 'How hard the cursor pushes the surface. 0 turns stirring off.'],
    'stir-width':    [0.32, 0.22, 0.6, 0.01, 'Liquid', 'Stir width', 'Low is a fingertip. High moves the whole side.'],
    'spring':        [1.5, 0.3, 8, 0.1, 'Liquid', 'Springiness', 'Low is slow and syrupy. High snaps back quickly.'],
    'settle':        [1.4, 0.2, 6, 0.1, 'Liquid', 'Settle speed', 'Low keeps wobbling. High calms down almost at once.'],
    'thickness':     [0.05, 0, 0.2, 0.005, 'Liquid', 'Thickness', 'High smooths out small ripples, like honey.'],
    'idle':          [0.24, 0, 0.8, 0.01, 'Liquid', 'Idle movement', 'How much it drifts when nobody is touching it.'],
    'follow':        [10, 2, 30, 0.5, 'Liquid', 'Cursor lag', 'Low trails behind the cursor. High sticks to it.'],
    'grip':          [2.9, 0.5, 6, 0.1, 'Movement', 'Drag speed', 'How far it turns when you drag. 2.9 matches your hand.'],
    'coast':         [2.2, 0.5, 10, 0.1, 'Movement', 'Spin brake', 'Low keeps spinning after you let go. High stops fast.'],
    'rest':          [4, 0, 20, 0.5, 'Movement', 'Seconds per shape', 'How long it rests before changing shape.'],
    'blend':         [2, 0.3, 10, 0.1, 'Movement', 'Seconds to change', 'How long each change of shape takes.'],
    'wave-limit':    [0.2, 0.02, 0.26, 0.01, 'Liquid', 'Wave limit', 'The furthest the surface can bulge.'],
    'hold':          [0, 0, 5, 1, 'Movement', 'Shape', 'Cycle through all five, or hold one.'],
    'folds':         [0.4, 0, 1.5, 0.05, 'Liquid', 'Surface folds', 'Slow folds that make reflections pool and loop. 0 is a plain ball.'],
    'together':      [1, 0, 2, 0.05, 'Together', 'Flow together', 'Stirring, spinning and changing shape also move the reflections and the folds. 0 is every part on its own.'],
    'speed':         [1, 0, 3, 0.05, 'Movement', 'Shape speed', 'Speeds up the shape cycle. 0 freezes it and the idle drift.'],
    'size':          [1, 0.6, 1.4, 0.01, 'Movement', 'Size', 'How big it looks.'],
    'scene':         [0, 0, Object.keys(PHOTOS).length - 1, 1, 'Surroundings', 'What it reflects', 'Real 360-degree photos.'],
    'light':         [1, 0.2, 3, 0.05, 'Chrome', 'Brightness', 'How bright the reflections are.'],
    'shadow':        [1.25, 0.6, 2.5, 0.05, 'Chrome', 'Contrast', 'High gives deeper blacks and brighter lights.'],
    'blur':          [0, 0, 0.6, 0.005, 'Chrome', 'Reflection blur', '0 is a perfect mirror. High is satin metal.'],
    'color':         [1, 0, 2, 0.05, 'Chrome', 'Reflected color', '0 is pure silver. 1 is the real color of the surroundings.'],
    'fringe':        [0, 0, 2, 0.05, 'Chrome', 'Rainbow edges', 'Splits the colors slightly along the edges.'],
    'edge':          [1, 0, 1, 0.01, 'Chrome', 'Edge shine', 'Extra reflection around the outline.'],
    'room':          [1, 0, 1, 0.01, 'Surroundings', 'Show the surroundings', 'Shows the photo behind it, out of focus. 0 leaves just the background color.'],
    'focus':         [4, 0, 7, 1, 'Surroundings', 'Background blur', '0 is sharp. High is far out of focus.'],
    'dim':           [0, 0, 0.98, 0.01, 'Surroundings', 'Darken the background', 'Sets the metal apart from what is behind it. At 0 it can look see-through, like water.'],
    'light-turn':    [0, -180, 180, 1, 'Surroundings', 'Turn the surroundings', 'In degrees. Changes which side the lights are on.'],
    'light-tilt':    [0, -90, 90, 1, 'Surroundings', 'Tilt the surroundings', 'In degrees.'],
    'light-follows': [1, 0, 1, 1, 'Surroundings', 'They turn with it', 'On: like walking round it. Off: it spins and they stay put.'],
  };
  const LOOK = Object.keys(SETTINGS).slice(Object.keys(SETTINGS).indexOf('light'));
  const COLORS = {
    'tint':     ['#e9ecee', 'Chrome', 'Metal color', 'Silver by default. Try gold or copper.'],
    'backdrop': ['#0e0f11', 'Surroundings', 'Background color', 'Used when the surroundings are hidden.'],
  };
  const FALLBACK = 'radial-gradient(circle at 38% 30%, #ffffff 0%, #c9ccd0 12%, #3a3c40 30%, #0c0d0f 46%, #8e9296 58%, #1b1c1f 80%)';

  const decoded = {};
  const photo = (i) => (decoded[i] ||= (async () => {
    const img = new Image();
    img.src = 'data:image/webp;base64,' + Object.values(PHOTOS)[i];
    await img.decode();
    return img;
  })());

  // Prepare someone's own 360-degree picture. Ordinary pictures cut lights off at
  // white, which looks dull in chrome, so brighten the near-whites back up, even
  // out the exposure, then store it the way the shader expects.
  const prepare = async (src) => {
    const url = typeof src === 'string' ? src : URL.createObjectURL(src);
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = url;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = Math.min(2048, img.naturalWidth);
      c.height = Math.round(c.width / 2);
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, c.width, c.height);
      const data = g.getImageData(0, 0, c.width, c.height), px = data.data;
      const bright = Float32Array.from({ length: 256 }, (_, i) => { const l = (i / 255) ** 2.2; return l / (1.05 - l); });
      let sum = 0, weight = 0;
      for (let y = 0; y < c.height; y += 4) {
        const w = Math.sin((y + 0.5) / c.height * Math.PI);
        for (let x = 0; x < c.width; x += 4) {
          const i = (y * c.width + x) * 4;
          sum += w * Math.log(0.2126 * bright[px[i]] + 0.7152 * bright[px[i + 1]] + 0.0722 * bright[px[i + 2]] + 0.002);
          weight += w;
        }
      }
      const gain = Math.min(6, Math.max(0.15, 0.22 / Math.exp(sum / weight)));
      const store = Uint8ClampedArray.from(bright, (v) => { const l = Math.min(40, v * gain); return 255 * Math.sqrt(l / (l + 2)); });
      for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) px[i + k] = store[px[i + k]];
      return data;
    } catch (_) {
      throw new Error('That picture could not be opened. Use a PNG, JPG or WebP.');
    } finally { if (url !== src) URL.revokeObjectURL(url); }
  };

  const VERT = `#version 300 es
  out vec2 uv;
  void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); uv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

  const FRAG = `#version 300 es
  precision highp float;
  precision highp sampler2D;
  out vec4 color;
  uniform vec2 uRes;
  uniform vec4 uWeights;
  uniform float uWeight5;
  uniform vec4 uTurn;        // orientation quaternion
  uniform float uZoom;
  uniform float uLight, uShadow, uBlur, uColor, uFringe, uEdge, uRoom, uFocus, uDim;
  uniform float uLightTurn, uLightTilt, uLightFollows;
  uniform vec4 uTogether;    // energy, how far the surroundings have turned, their lean
  uniform vec3 uTint, uBackdrop;
  uniform int uSteps;
  uniform sampler2D uPhoto;  // the surroundings: a real 360-degree photo
  uniform sampler2D uField;  // liquid surface height, longitude by latitude

  const float PI = 3.14159265;
  const vec2 GRID = vec2(${LON}.0, ${LAT}.0);

  float cell(ivec2 c){
    return texelFetch(uField, ivec2((c.x + ${LON}) % ${LON}, clamp(c.y + 2, 0, ${LAT + 3})), 0).r;
  }
  vec2 toGrid(vec3 p){
    vec3 d = normalize(p);
    return vec2(atan(d.z, d.x) / (2.0 * PI), acos(clamp(d.y, -1.0, 1.0)) / PI) * GRID - 0.5;
  }
  // Quick height, for finding the surface.
  float height(vec3 p){
    vec2 g = toGrid(p), f = fract(g);
    ivec2 c = ivec2(floor(g));
    return mix(mix(cell(c), cell(c + ivec2(1, 0)), f.x),
               mix(cell(c + ivec2(0, 1)), cell(c + ivec2(1, 1)), f.x), f.y);
  }
  // Smooth height, for shading: cubic, so reflections flow without facets.
  vec4 cubic(float t){
    float a = 1.0 - t;
    return vec4(a * a * a, 3.0 * t * t * t - 6.0 * t * t + 4.0,
                3.0 * a * a * a - 6.0 * a * a + 4.0, t * t * t) / 6.0;
  }
  float smoothHeight(vec3 p){
    vec2 g = toGrid(p), f = fract(g);
    ivec2 c = ivec2(floor(g));
    vec4 wx = cubic(f.x), wy = cubic(f.y);
    float h = 0.0;
    for (int j = 0; j < 4; j++) {
      vec4 r = vec4(cell(c + ivec2(-1, j - 1)), cell(c + ivec2(0, j - 1)),
                    cell(c + ivec2(1, j - 1)), cell(c + ivec2(2, j - 1)));
      h += wy[j] * dot(r, wx);
    }
    return h;
  }

  float smin(float a, float b, float k){
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
  }
  float sdSphere(vec3 p){ return length(p) - 1.0; }
  // A drop with a point up and a round belly: the radius pinches toward the top
  // while the body stretches vertically. Approximate SDF, marched conservatively.
  float sdTeardrop(vec3 p){
    float h = clamp((p.y + 0.5) / 1.6, 0.0, 1.0);
    float k = 1.0 - 0.42 * h * h * h * (h * (h * 6.0 - 15.0) + 10.0);   // no crease where it starts
    vec2 q = vec2(length(p.xz) / max(k, 0.3), p.y / 1.15);
    return length(q) - 1.0;
  }
  float sdRoundedBox(vec3 p){
    // Cubed instead of squared, so the flat faces ease into the rounded edges.
    vec3 q = abs(p) - vec3(0.34), o = max(q, vec3(0.0));
    return pow(o.x * o.x * o.x + o.y * o.y * o.y + o.z * o.z * o.z, 1.0 / 3.0)
         + min(max(q.x, max(q.y, q.z)), 0.0) - 0.51;
  }
  float sdPeanut(vec3 p){
    return smin(length(p - vec3(0.0, 0.42, 0.0)) - 0.72,
                length(p - vec3(0.0, -0.42, 0.0)) - 0.72, 0.38);
  }
  float sdTorus(vec3 p){
    // Tilted toward the viewer, so the hole shows.
    p.yz = vec2(0.5 * p.y - 0.8660254 * p.z, 0.8660254 * p.y + 0.5 * p.z);
    vec2 q = vec2(length(p.xz) - 0.68, p.y);
    return length(q) - 0.32;
  }
  float shape(vec3 p){
    // Weighted average of the five fields. The weights sum to 1, so marching by
    // the distance cannot overshoot.
    return uWeights.x * sdSphere(p) + uWeights.y * sdTeardrop(p)
         + uWeights.z * sdRoundedBox(p) + uWeights.w * sdPeanut(p)
         + uWeight5 * sdTorus(p);
  }
  // The ring is thin, so it takes less of the surface movement.
  float liquid(){ return 1.0 - 0.6 * uWeight5; }
  float map(vec3 p){
    float d = shape(p);
    return d > 0.5 ? d - 0.27 : d - liquid() * height(p);
  }
  vec3 calcNormal(vec3 p){
    vec2 e = vec2(1.0, -1.0) * 0.012;
    vec3 a = p + e.xyy, b = p + e.yyx, c = p + e.yxy, d = p + e.xxx;
    float k = liquid();
    return normalize(e.xyy * (shape(a) - k * smoothHeight(a)) + e.yyx * (shape(b) - k * smoothHeight(b))
                   + e.yxy * (shape(c) - k * smoothHeight(c)) + e.xxx * (shape(d) - k * smoothHeight(d)));
  }
  // What the metal reflects: a real 360-degree photo. Chrome has no look of its
  // own, only what it mirrors, so real surroundings are what make it look real.
  // The photo is stored as sqrt(c / (c + 2)) to keep both the blacks and lights.
  vec3 light(vec3 y){ y *= y; return 2.0 * y / (1.004 - y); }
  vec2 onPhoto(vec3 d){ return vec2(atan(d.z, d.x) / (2.0 * PI) + 0.5, acos(clamp(d.y, -1.0, 1.0)) / PI); }
  vec3 grade(vec3 c){
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = max(mix(vec3(l), c, uColor), 0.0);
    return uLight * (1.0 + 0.25 * uTogether.x) * c * pow(max(l, 1e-4) / 0.4, uShadow - 1.0);
  }
  // soft is how wide a patch to average, in radians.
  vec3 env(vec3 d, float soft){
    float lod = log2(max(soft * float(textureSize(uPhoto, 0).x) / (2.0 * PI), 1.0));
    return grade(light(textureLod(uPhoto, onPhoto(d), lod).rgb));
  }
  // The same, but smooth even when very blurred. For the background.
  vec3 envBlurred(vec3 d, float lod){
    lod = floor(lod);
    vec2 size = vec2(textureSize(uPhoto, int(lod))), g = onPhoto(d) * size - 0.5, f = fract(g);
    vec4 wx = cubic(f.x), wy = cubic(f.y);
    vec2 s = vec2(wx.x + wx.y, wy.x + wy.y), o0 = vec2(wx.y, wy.y) / s - 1.0, o1 = vec2(wx.w, wy.w) / (1.0 - s) + 1.0;
    vec2 a = (floor(g) + 0.5 + o0) / size, b = (floor(g) + 0.5 + o1) / size;
    vec3 y = mix(mix(textureLod(uPhoto, b, lod).rgb, textureLod(uPhoto, vec2(a.x, b.y), lod).rgb, s.x),
                 mix(textureLod(uPhoto, vec2(b.x, a.y), lod).rgb, textureLod(uPhoto, a, lod).rgb, s.x), s.y);
    return grade(light(y));
  }
  // Rotate from screen space to the object's own space.
  vec3 toObject(vec3 v){
    vec3 q = -uTurn.xyz;
    return v + 2.0 * cross(q, cross(q, v) + uTurn.w * v);
  }
  vec3 turnY(vec3 v, float a){
    float c = cos(a), s = sin(a);
    return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z);
  }
  vec3 turnX(vec3 v, float a){
    float c = cos(a), s = sin(a);
    return vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z);
  }
  // Turn a direction to face the photo. The surroundings can turn with the
  // object, as if you were walking round it, or stay put while it spins.
  vec3 toPhoto(vec3 d){
    // Lean them in screen space, so they go the way the pointer does.
    vec3 q = uTurn.xyz;
    vec3 seen = d + 2.0 * cross(q, cross(q, d) + uTurn.w * d);
    seen = turnX(turnY(seen, -uTogether.z), uTogether.w);
    if (uLightFollows > 0.5) seen += 2.0 * cross(-q, cross(-q, seen) + uTurn.w * seen);
    return turnX(turnY(seen, uLightTurn + 2.0 * PI * uTogether.y), uLightTilt);
  }
  // Things nearby shift as you move across a flat face, so nudge by position.
  vec3 reflected(vec3 p, vec3 d, float soft){ return env(toPhoto(normalize(d + 0.12 * p)), soft); }

  // Film-like brightness curve: highlights roll off instead of clipping.
  vec3 curve(vec3 c){ return (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); }

  void main(){
    vec2 uv = (gl_FragCoord.xy * 2.0 - uRes) / uRes.y;
    float camDist = 3.2 / uZoom;
    vec3 ro = toObject(vec3(0.0, 0.0, camDist));
    vec3 rd = toObject(normalize(vec3(uv * 0.95, -1.0)));
    float pixel = 2.0 * 0.95 / uRes.y;

    // March to the surface, remembering the nearest miss to soften the outline.
    float t = max(camDist - 1.5, 0.05), nearest = 1e3, tNear = t;
    bool hit = false;
    for (int i = 0; i < 160; i++) {
      if (i >= uSteps) break;
      float d = map(ro + rd * t);
      if (d < 0.0008 * t) { hit = true; break; }
      if (d / t < nearest) { nearest = d / t; tNear = t; }
      t += d * 0.85;
      if (t > camDist + 1.6) break;
    }
    float cover = hit ? 1.0 : clamp(1.0 - nearest / pixel, 0.0, 1.0);
    // Behind it: the chosen color, or the same surroundings out of focus.
    vec3 col = uBackdrop * mix(1.3, 0.3, smoothstep(0.0, 1.6, length(uv)));
    if (uRoom > 0.0) col = mix(col, envBlurred(toPhoto(rd), uFocus) * (1.0 - uDim) * mix(1.0, 0.5, smoothstep(0.5, 1.9, length(uv))), uRoom);
    col = curve(col);
    vec3 p = vec3(0.0), n = vec3(0.0), r = vec3(0.0);
    if (cover > 0.0) {
      p = ro + rd * (hit ? t : tNear);
      n = calcNormal(p);
      r = reflect(rd, n);
    }
    // How far the reflection moves across one pixel, to smooth its edges.
    vec3 rx = dFdx(r), ry = dFdy(r);
    rx *= min(1.0, 0.25 / max(length(rx), 1e-4));
    ry *= min(1.0, 0.25 / max(length(ry), 1e-4));
    if (cover > 0.0) {
      float rim = 1.0 - clamp(dot(n, -rd), 0.0, 1.0);
      // Average as much of the photo as this pixel really covers.
      float soft = uBlur + 0.5 * max(length(rx), length(ry));
      // Red and blue split slightly, for a thin rainbow along the edges.
      vec3 side = n * uFringe * (0.02 + 0.06 * rim);
      vec3 metal = vec3(0.0);
      for (int i = 0; i < 4; i++) {
        // Four samples in a turned square, the usual pattern for clean edges.
        vec2 o = i == 0 ? vec2(-0.125, -0.375) : i == 1 ? vec2(0.375, -0.125)
               : i == 2 ? vec2(0.125, 0.375) : vec2(-0.375, 0.125);
        vec3 k = r + rx * o.x + ry * o.y;
        if (uFringe > 0.001)
          metal += vec3(reflected(p, normalize(k - side), soft).r, reflected(p, normalize(k), soft).g,
                        reflected(p, normalize(k + side), soft).b);
        else metal += reflected(p, normalize(k), soft);
      }
      metal *= 0.25;
      // Chrome mirrors about 60% head on and everything at a glancing angle.
      vec3 mirror = mix(uTint, vec3(1.0), pow(rim, 5.0) * uEdge);
      metal *= mirror;
      col = mix(col, curve(metal), cover);   // after the curve, or bright edges look jagged
    }
    col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
    float dith = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    color = vec4(col + (dith - 0.5) / 255.0, 1.0);
  }`;

  const num = (el, name, fallback, lo, hi) => {
    const v = parseFloat(el.getAttribute(name));
    return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
  };

  // '#rrggbb' to linear light, which is what the shader works in.
  const hex = (el, name) => {
    const v = el.getAttribute(name);
    const h = /^#[0-9a-f]{6}$/i.test(v || '') ? v : COLORS[name][0];
    return [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
  };
  const camel = (name) => 'u' + name.replace(/(^|-)(.)/g, (_, a, b) => b.toUpperCase());

  class LiquidSphere extends HTMLElement {
    static observedAttributes = [...Object.keys(SETTINGS), ...Object.keys(COLORS), 'photo'];
    /** Names, ranges and descriptions of every setting, for building controls. */
    static settings = SETTINGS;
    static colors = COLORS;
    static scenes = Object.keys(PHOTOS);

    #canvas; #gl; #sim = null; #u = {}; #shown = null; #photo = null; #own = null; #opt = {};
    #alive = 0; #raf = 0; #visible = true; #last = 0;
    #pressed = false; #tier = 0; #frames = 0; #slow = 0; #pace = 16; #simMs = 0;
    #still = matchMedia('(prefers-reduced-motion: reduce)');
    #observers = []; #off = null; #lastDrag = 0;

    constructor() {
      super();
      const root = this.attachShadow({ mode: 'open' });
      root.innerHTML = `<style>
        :host{display:block;position:relative;overflow:hidden;isolation:isolate;
          touch-action:none;user-select:none;-webkit-user-select:none;
          -webkit-tap-highlight-color:transparent;background:${FALLBACK}}
        :host([hidden]){display:none}
        canvas{position:absolute;inset:0;width:100%;height:100%;display:block;z-index:0}
      </style><canvas part="canvas" aria-hidden="true"></canvas><slot></slot>`;
      this.#canvas = root.querySelector('canvas');
    }

    connectedCallback() { this.#start(++this.#alive); }

    disconnectedCallback() {
      this.#alive++;
      cancelAnimationFrame(this.#raf); this.#raf = 0;
      this.#off?.abort();
      this.#observers.forEach((o) => o.disconnect()); this.#observers = [];
      if (this.#gl) this.#gl.deleteProgram(this.#gl.getParameter(this.#gl.CURRENT_PROGRAM));
      this.#gl = null; this.#sim = null; this.#u = {}; this.#pressed = false;
    }

    attributeChangedCallback(name, _, value) {
      if (name === 'photo') this.usePhoto(value).catch((e) => console.warn('liquid-sphere:', e.message));
      else { this.#read(); this.#wake(); }
    }

    #read() {
      const o = {};
      for (const [name, [fallback, lo, hi]] of Object.entries(SETTINGS)) o[name] = num(this, name, fallback, lo, hi);
      for (const name of Object.keys(COLORS)) o[name] = hex(this, name);
      this.#opt = o;
      if (this.#sim) this.#sim.settings = o;
    }

    /** Press the surface at x, y (0..1 across the element) if the object is there. */
    poke(x = 0.5, y = 0.5) {
      if (!this.#sim) return;
      const r = this.getBoundingClientRect();
      const p = this.#uv(r.left + x * r.width, r.top + y * r.height);
      this.#sim.poke(p[0], p[1], this.#opt.size, 1);
      this.#wake();
    }

    /** The shape with the largest blend weight right now. */
    get shape() {
      if (!this.#sim) return 'sphere';
      const w = this.#sim.weights;
      return SHAPE_NAMES[w.indexOf(Math.max(...w))];
    }

    get stats() {
      const sim = this.#sim;
      return { shape: this.shape, pixels: [this.#canvas.width, this.#canvas.height],
        turn: sim ? [...sim.turn] : [0, 0, 0, 1], waves: sim?.waves ?? 0, energy: sim?.energy ?? 0,   // waves: 0 is perfectly smooth
        simMs: +this.#simMs.toFixed(2), frameMs: +this.#pace.toFixed(1), quality: TIERS[this.#tier].dpr };
    }

    #fail(why) {
      this.#canvas.style.display = 'none';   // leave the chrome fallback gradient showing
      this.dispatchEvent(new CustomEvent('sphere-error', { detail: why, bubbles: true }));
    }

    async #start(id) {
      this.#read();
      const c = this.#canvas;
      const gl = c.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
      if (!gl) return this.#fail('WebGL2 is not available');
      try {
        this.#initGL(gl);
        if (matchMedia('(pointer: coarse)').matches) this.#tier = 1;
        this.#sim = new LiquidPhysics(this.#opt);
        await this.#show();
        if (id !== this.#alive) return;
      } catch (e) { return this.#fail(e.message); }

      this.#off = new AbortController();
      const on = (t, e, f, o) => t.addEventListener(e, f, { passive: true, signal: this.#off.signal, ...o });
      on(c, 'webglcontextlost', (e) => { e.preventDefault(); this.#gl = null; }, { passive: false });
      on(c, 'webglcontextrestored', () => { try { this.#initGL(gl); this.#wake(); } catch (e) { this.#fail(e.message); } });
      on(this, 'pointerdown', (e) => this.#down(e));
      on(this, 'pointermove', (e) => this.#move(e));
      on(this, 'pointerup', () => this.#up());
      on(this, 'pointercancel', () => this.#up());
      on(this, 'pointerleave', () => { this.#sim?.leave(); });
      on(document, 'visibilitychange', () => this.#wake());
      on(this.#still, 'change', () => this.#wake());
      const seen = new IntersectionObserver((r) => { this.#visible = r[r.length - 1].isIntersecting; this.#wake(); }, { rootMargin: '80px' });
      seen.observe(this);
      const sized = new ResizeObserver(() => { this.#wake(); });
      sized.observe(this);
      this.#observers = [seen, sized];
      this.#wake();
    }

    #initGL(gl) {
      const make = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src); gl.compileShader(s);
        return s;
      };
      const p = gl.createProgram();
      const vs = make(gl.VERTEX_SHADER, VERT), fs = make(gl.FRAGMENT_SHADER, FRAG);
      gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
        throw new Error(gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(p) || 'shader link failed');
      }
      gl.deleteShader(vs); gl.deleteShader(fs);
      gl.useProgram(p);
      this.#u = {};
      for (const n of ['uRes', 'uWeights', 'uWeight5', 'uTurn', 'uZoom', 'uSteps', ...LOOK.map(camel), 'uTint', 'uBackdrop', 'uTogether', 'uPhoto', 'uField'])
        this.#u[n] = gl.getUniformLocation(p, n);
      gl.bindVertexArray(gl.createVertexArray());
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, LON, LAT + 4);
      gl.uniform1i(this.#u.uField, 0);
      gl.uniform1i(this.#u.uPhoto, 1);
      this.#shown = null;
      this.#gl = gl;
    }

    /** Reflect your own 360-degree picture: a web address or a file. null goes back
     *  to the built-in photo. Resolves once it shows, or rejects if it can't open. */
    async usePhoto(src) {
      const own = src ? await prepare(src) : null;
      this.#own = own;
      this.#shown = null;
      if (this.#gl) await this.#show();
      this.#wake();
    }

    // Put the chosen photo on the graphics card, once it has been decoded.
    async #show() {
      const want = this.#own || this.#opt.scene;
      if (this.#shown === want) return;
      this.#shown = want;
      const gl = this.#gl, image = this.#own || await photo(want);
      if (this.#gl !== gl || this.#shown !== want) return;   // changed meanwhile
      gl.activeTexture(gl.TEXTURE1);
      gl.deleteTexture(this.#photo);
      this.#photo = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.#photo);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.activeTexture(gl.TEXTURE0);
    }

    #resize() {
      const w = this.clientWidth, h = this.clientHeight;
      if (!w || !h) return false;
      const tier = TIERS[this.#tier];
      const dpr = Math.min(devicePixelRatio || 1, tier.dpr);
      const cap = Math.min(1, Math.sqrt(4.2e6 / (w * h * dpr * dpr)));
      const pw = Math.max(1, Math.round(w * dpr * cap)), ph = Math.max(1, Math.round(h * dpr * cap));
      if (this.#canvas.width !== pw || this.#canvas.height !== ph) {
        this.#canvas.width = pw; this.#canvas.height = ph;
        this.#gl.viewport(0, 0, pw, ph);
      }
      return true;
    }

    // Pointer position in uv units: 0 at the centre, 1 at half the height, y up.
    #uv(cx, cy) {
      const r = this.getBoundingClientRect();
      return [((cx - r.left) * 2 - r.width) / r.height, 1 - (cy - r.top) * 2 / r.height];
    }

    #down(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (this.#pressed || !this.#sim) return;
      const p = this.#uv(e.clientX, e.clientY);
      // A finger can't hover, so let its touch press the liquid too.
      if (e.pointerType === 'touch') this.#sim.poke(p[0], p[1], this.#opt.size, 0.7);
      if (!this.#sim.dragStart(p[0], p[1], this.#opt.size)) return;
      this.style.cursor = 'grabbing';
      try { this.setPointerCapture(e.pointerId); } catch (_) { /* capture is a nicety */ }
      this.#pressed = true;
      this.#lastDrag = e.timeStamp;
      this.#wake();
    }

    #move(e) {
      if (!this.#sim) return;
      const p = this.#uv(e.clientX, e.clientY);
      if (this.#pressed) {
        this.#sim.dragMove(p[0], p[1], (e.timeStamp - this.#lastDrag) / 1000);
        this.#lastDrag = e.timeStamp;
      } else if (e.pointerType !== 'touch') {
        this.style.cursor = this.#sim.hover(p[0], p[1], this.#opt.size) ? 'grab' : '';
      }
      this.#wake();
    }

    #up() {
      if (!this.#pressed || !this.#sim) return;
      this.#pressed = false;
      this.style.cursor = '';
      this.#sim.dragEnd();
      this.#wake();
    }

    #wake() {
      if (!this.#raf && this.#gl && this.#sim && this.#visible && !document.hidden && this.isConnected) {
        this.#last = 0;
        this.#raf = requestAnimationFrame(this.#tick);
      }
    }

    #tick = (now) => {
      this.#raf = 0;
      if (!this.#gl || !this.#visible || document.hidden) return;
      if (!this.#resize()) return;   // ResizeObserver wakes us again
      const gap = this.#last ? now - this.#last : 16.7;
      this.#last = now;
      const dt = Math.min(0.034, Math.max(0.004, gap / 1000));
      const began = performance.now();
      try {
        const speed = this.#still.matches ? 0 : this.#opt.speed;
        this.#sim.step(dt, speed);
        this.#draw();
      } catch (e) { return this.#fail(e.message); }
      this.#simMs += (performance.now() - began - this.#simMs) * 0.05;
      this.#adapt(gap);
      this.#raf = requestAnimationFrame(this.#tick);
    };

    #draw() {
      const gl = this.#gl, { field, weights, turn, energy, roam, lean } = this.#sim;
      const tier = TIERS[this.#tier];
      gl.uniform2f(this.#u.uRes, this.#canvas.width, this.#canvas.height);
      gl.uniform4f(this.#u.uWeights, ...weights.slice(0, 4));
      gl.uniform1f(this.#u.uWeight5, weights[4]);
      gl.uniform4f(this.#u.uTurn, ...turn);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, LON, LAT + 4, gl.RED, gl.FLOAT, field);
      gl.uniform1f(this.#u.uZoom, this.#opt.size);
      for (const name of LOOK) {
        const v = this.#opt[name];
        gl.uniform1f(this.#u[camel(name)], name === 'light-turn' || name === 'light-tilt' ? v * Math.PI / 180 : v);
      }
      this.#show().catch((e) => this.#fail(e.message));
      const k = this.#opt.together;
      gl.uniform4f(this.#u.uTogether, energy * k, roam, ...lean);
      gl.uniform3fv(this.#u.uTint, this.#opt.tint);
      gl.uniform3fv(this.#u.uBackdrop, this.#opt.backdrop);
      gl.uniform1i(this.#u.uSteps, tier.steps);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    /** Trade resolution and raymarch steps for smoothness on slow devices. */
    #adapt(gap) {
      this.#frames++;
      if (gap > 200 || this.#frames < 60) return;
      this.#pace += (gap - this.#pace) * 0.06;
      if (this.#pace > 21) { if (++this.#slow >= 40 && this.#tier < TIERS.length - 1) { this.#tier++; this.#slow = 0; } }
      else this.#slow = 0;
      this.#frames = 0;
    }
  }

  const TIERS = [
    { dpr: 2, steps: 96 }, { dpr: 1.5, steps: 80 },
    { dpr: 1.25, steps: 64 }, { dpr: 0.8, steps: 48 },
  ];
  customElements.define('liquid-sphere', LiquidSphere);
})();
