# Liquid Sphere

An interactive liquid-metal object for any website. It is plain JavaScript with no
libraries: a small physics simulation moves the liquid, and WebGL2 raymarches a signed
distance field to draw the surface in polished chrome.

Open `demo.html` by double-clicking it. No server needed. The panel on the right changes
every setting live, and **Copy code** gives you the tag with your settings in it.

## Add it to a site

Copy `dist/liquid-sphere.js` to your site. It is one file with the photos inside it
(about 300 KB).

```html
<script src="liquid-sphere.js" defer></script>

<liquid-sphere style="width: 420px; height: 420px"></liquid-sphere>
```

Give it a size. Anything you put inside is drawn over the sphere.
Set `room="0"` to hide the surroundings and show the plain `backdrop` color instead.

By default it looks a little like a drop of water, because it matches the scene behind it. For
solid liquid metal, set it apart from the background:

```html
<liquid-sphere dim="0.88" color="0.22" shadow="1.7" edge="0.4" tint="#d5d9de"></liquid-sphere>
```

## Use your own surroundings

The metal mirrors a 360-degree photo. To use your own, press **Use my own 360 picture** in the
demo or drop one on the page. On a site, put the picture beside the script:

```html
<liquid-sphere photo="my-room.jpg" style="width: 420px; height: 420px"></liquid-sphere>
```

- **Format:** PNG, JPG or WebP, an equirectangular 360 picture twice as wide as tall. 2048 x
  1024 is ideal. HDR and EXR files aren't supported.
- **Edges:** the left and right edges must join up, or a line shows in the metal.
- **What looks good:** a few bright lights, some real black, and a clear horizon.
- A picture loaded with `photo` must come from your own site, or a site that allows it (CORS).
  It doesn't work when the page is opened straight from disk; use the button there.

## How it behaves

- **Idle:** it slowly morphs through five shapes, about 6 seconds each (4s resting, 2s
  changing): sphere, teardrop, rounded cube, peanut, torus.
- **Move over it:** the pointer drags a soft swell through the surface, like stirring a
  drop of mercury. Hold still and it settles.
- **Drag:** it turns freely in any direction, all the way round, and coasts when you let
  go. It never moves off its centre point. A touch also presses the surface.
- It all moves as one: stirring, spinning and changing shape also slide the
  reflections and stir the folds, and they calm down together.

## Settings

| Attribute | Default | Range | What it does |
|---|---|---|---|
| `stir` | `4.2` | 0 to 8 | Stir strength. How hard the cursor pushes the surface. 0 turns stirring off. |
| `stir-width` | `0.32` | 0.22 to 0.6 | Stir width. Low is a fingertip. High moves the whole side. |
| `spring` | `1.5` | 0.3 to 8 | Springiness. Low is slow and syrupy. High snaps back quickly. |
| `settle` | `1.4` | 0.2 to 6 | Settle speed. Low keeps wobbling. High calms down almost at once. |
| `thickness` | `0.05` | 0 to 0.2 | Thickness. High smooths out small ripples, like honey. |
| `idle` | `0.24` | 0 to 0.8 | Idle movement. How much it drifts when nobody is touching it. |
| `follow` | `10` | 2 to 30 | Cursor lag. Low trails behind the cursor. High sticks to it. |
| `grip` | `2.9` | 0.5 to 6 | Drag speed. How far it turns when you drag. 2.9 matches your hand. |
| `coast` | `2.2` | 0.5 to 10 | Spin brake. Low keeps spinning after you let go. High stops fast. |
| `rest` | `4` | 0 to 20 | Seconds per shape. How long it rests before changing shape. |
| `blend` | `2` | 0.3 to 10 | Seconds to change. How long each change of shape takes. |
| `wave-limit` | `0.2` | 0.02 to 0.26 | Wave limit. The furthest the surface can bulge. |
| `hold` | `0` | 0 to 5 | Shape. Cycle through all five, or hold one. |
| `folds` | `0.4` | 0 to 1.5 | Surface folds. Slow folds that make reflections pool and loop. 0 is a plain ball. |
| `together` | `1` | 0 to 2 | Flow together. Stirring, spinning and changing shape also move the reflections and the folds. 0 is every part on its own. |
| `speed` | `1` | 0 to 3 | Shape speed. Speeds up the shape cycle. 0 freezes it and the idle drift. |
| `size` | `1` | 0.6 to 1.4 | Size. How big it looks. |
| `scene` | `0` | 0 to 3 | What it reflects. Real 360-degree photos. |
| `light` | `1` | 0.2 to 3 | Brightness. How bright the reflections are. |
| `shadow` | `1.25` | 0.6 to 2.5 | Contrast. High gives deeper blacks and brighter lights. |
| `blur` | `0` | 0 to 0.6 | Reflection blur. 0 is a perfect mirror. High is satin metal. |
| `color` | `1` | 0 to 2 | Reflected color. 0 is pure silver. 1 is the real color of the surroundings. |
| `fringe` | `0` | 0 to 2 | Rainbow edges. Splits the colors slightly along the edges. |
| `edge` | `1` | 0 to 1 | Edge shine. Extra reflection around the outline. |
| `room` | `1` | 0 to 1 | Show the surroundings. Shows the photo behind it, out of focus. 0 leaves just the background color. |
| `focus` | `4` | 0 to 7 | Background blur. 0 is sharp. High is far out of focus. |
| `dim` | `0` | 0 to 0.98 | Darken the background. Sets the metal apart from what is behind it. At 0 it can look see-through, like water. |
| `light-turn` | `0` | -180 to 180 | Turn the surroundings. In degrees. Changes which side the lights are on. |
| `light-tilt` | `0` | -90 to 90 | Tilt the surroundings. In degrees. |
| `light-follows` | `1` | 0 to 1 | They turn with it. On: like walking round it. Off: it spins and they stay put. |
| `tint` | `#e9ecee` | color | Metal color. Silver by default. Try gold or copper. |
| `backdrop` | `#0e0f11` | color | Background color. Used when the surroundings are hidden. |

All of them can be changed live with `setAttribute`.

```js
const sphere = document.querySelector('liquid-sphere');
sphere.poke(0.5, 0.5);      // press the surface at x, y (0 to 1)
sphere.shape;               // 'sphere' | 'teardrop' | 'rounded cube' | 'peanut' | 'torus'
sphere.stats;               // shape, pixel size, turn, waves, timing, quality
```

## Good to know

- On touch screens, swipes that start anywhere on the element don't scroll the page
  (`touch-action: none`), so give it a sensible size on mobile.
- It pauses off screen and in hidden tabs, and lowers resolution and raymarch steps
  if a device cannot keep up.
- With "reduce motion" turned on, the shapes hold still but stirring and turning still work.
- Without WebGL2 it shows a chrome gradient and fires `sphere-error`.
- If your site sends a Content-Security-Policy, `img-src` needs `data:` for the built-in photos.

## Change it

- `assets/`: the four photos it can mirror. They are from Poly Haven (CC0, free for any use),
  stored in a special brightness format, so don't swap in ordinary pictures; use `photo`
- `src/physics.js`: how the liquid moves, the turning, the five shapes and the touch check
- `src/liquid-sphere.js`: every setting with its range and default, the drawing (`FRAG`),
  the photo it reflects and pointer handling. If you change a shape or the camera
  in `FRAG`, change `src/physics.js` to match, or the pointer won't line up
- `demo.html`: the demo page with the settings panel

Then rebuild with `node build.mjs`. It needs Node.js and nothing else. Don't edit `dist/`
by hand; the build replaces it.

## Put the demo online

`dist/` is the whole site. On Cloudflare Pages, either upload the `dist` folder, or connect
the GitHub repository with no build command and `dist` as the output directory.
