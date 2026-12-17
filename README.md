# Language_of_Love

A rose made of **22,186 "I love you"** sentences in **117 languages** — a real-time
Three.js animation inspired by the "language of love" reel.

Everything is procedural: no models, no image assets, no build step.

## Live (phone + PC)

**https://maltegoooo.github.io/language-of-love/**

Works on any phone or PC browser over HTTPS (GitHub Pages, served from `main`).
Source repository: https://github.com/maltegoooo/language-of-love

## Run it

```powershell
cd "C:\Users\malte\OneDrive\Documents\Default Project\language-of-love"
python -m http.server 5173 --bind 127.0.0.1
# then open http://localhost:5173
```

Or just double-click **`start.cmd`** (Windows) — it starts the server and opens Chrome.

> A local server is needed because the project uses ES modules (`import`), which
> browsers block on `file://`.

## Run it on your phone

The page is fully responsive and touch-friendly, so it also runs in mobile
browsers (Chrome on Android, Safari on iOS 15+).

**Same Wi-Fi, quickest:** double-click **`start-mobile.cmd`**. It prints your
PC's LAN address(es) such as `http://192.168.1.20:5173` and serves the folder on
all interfaces. Open that URL in your phone browser (allow Python in the Windows
firewall prompt if one appears). Both devices must be on the same network.

**Anywhere:** the project is a static site with no build step — drop the folder
on GitHub Pages / Netlify Drop / Vercel and open the HTTPS URL on your phone.

Mobile notes:
- device pixel ratio is capped at 1.3 on small/coarse-pointer screens to keep
  the 22k additive particles smooth and cool;
- `?ui=0&quote=0` gives a clean full-screen animation (nice for a wallpaper or
  screen recording);
- the replay button is bigger on touch screens; tapping it (or pressing R with
  a keyboard) restarts the 25 s sequence.

## Timeline (≈ 25 s)

| time | phase | what happens |
|------|-------|--------------|
| 0 – 2.4 s | **bud** | 22,186 glowing words stream in from both sides and fold into a teardrop bud; the counters climb to `22,186 / 117` |
| 2.4 – 4.6 s | **stem** | an emerald braided stem, three leaves and sepals grow downward |
| 4.6 – 21.2 s | **bloom** | the bud opens into a layered rose made of tiny text; the camera dives through a swarm of floating phrases, orbits the petals, then pulls back |
| 21.2 – 26 s | **quote** | the full rose + stem is revealed and the quote fades in: *"Love has no language, yet every language knows how to express it."* |

## Controls

- **R** or the **↻ replay** button — restart the animation.
- URL params:
  - `?t=11` — freeze on a given second (handy for screenshots / debugging)
  - `?loop` — auto-loop the animation
  - `?ui=0` — hide the HUD (counter, steps, timer)
  - `?quote=0` — hide the quote

## How it works

```
index.html            page shell + HUD overlay
style.css             HUD, quote, progress bar, responsive tweaks
src/languageData.js   117 languages × "I love you" + 36 cloud phrases
src/petalCoordinates.js
                      procedural geometry: 22,186 particles
                      every particle has aStart (cloud) → aBud (folded) → aTarget (bloom)
                      petals are parametric cupped surfaces, the bud is a wrapped teardrop,
                      the stem is a two-strand helix, leaves/sepals are parametric blades
src/wordShaders.js    canvas-based 6×6 text atlas (36 phrases, 6 scripts families) +
                      vertex shader (staggered arrival, spiral flight, staggered bloom,
                      size attenuation, twinkle) + fragment shader (additive text sprites)
src/main.js           scene, camera keyframes, floating word sprites, stars, HUD, replay
vendor/three.module.js pinned Three.js r170 (works offline)
```

### Particle counts (sum = 22,186)

- petals — 16,400 (24 petals in 6 layers)
- stem — 2,400
- leaves — 2,100
- sepals — 700
- heart — 586 (tiny deep-crimson spiral inside the rose)

### Tuning tips

- **Colours** — `PETAL_DEEP / PETAL_LIGHT`, `GREEN_DEEP / GREEN_LIGHT` in
  `src/petalCoordinates.js`; overall glow strength in the fragment shader
  (`0.55 + 0.35 * core` and `alpha * 0.70`).
- **Rose shape** — `PETAL_LAYERS` (petals per layer `n`, length `L`, width `W`,
  outward `tilt`, cupping `cup`, tip `curl`). `roseGroup.scale` in `main.js`
  tunes the silhouette.
- **Motion** — `CAMERA_KEYS`, `GROW_END`, `BLOOM_START/END`, `QUOTE_START/END`
  at the top of `src/main.js`.
- **Floating words** — the two waves (opening cloud + fly-through swarm) are
  built in the "floating words" section of `src/main.js`; adjust counts, radius
  ranges, sizes and the `cloudOpening` / `cloudSwarm` envelopes.

### Performance

22,186 GL points drawn in a single call with a single 1536×1536 atlas texture.
Point sizes are computed in the shader from world size and perspective; device
pixel ratio is capped at 1.6 so 4K displays stay smooth.

Tested on the target machine (Ryzen 5 5600G + Radeon RX 580 8GB) via headless
Chrome at 720×1280 and 1280×720.
