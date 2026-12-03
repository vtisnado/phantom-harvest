---
inclusion: fileMatch
fileMatchPattern: "src/**/*.{astro,vue,css}"
---

# Phantom Harvest design system: "Frankenstein field lab"

Phantom Harvest stitches three data sources that were never meant to meet (weather, market, news) into one crop risk reading. The UI makes that stitching visible: every block on the page is a **lab instrument**, not a generic dashboard card. Electricity, glass, phosphor screens and stitches are the visual vocabulary. Halloween personality comes from the lab, never from cartoon clutter.

## Non-negotiable principles

1. **Every block is a lab object.** Risk is an analog gauge, reasons are a lab notebook, actions are test tubes, history is an oscilloscope, sources are cables plugged into a board, the crop is a specimen in a containment tube, the subscribe button is a knife switch. Never fall back to a plain rounded card with a title.
2. **Fusion is shown, not told.** The three source colors (weather sky blue, market amber, news magenta) are used consistently everywhere a source appears: electrodes, arcs, observation dots, cables.
3. **One glance answers "how bad is it".** The hero gauge, its number and its verdict are readable in under 3 seconds without scrolling.
4. **Plain language for farmers.** No jargon, no "AI", no "confidence score". Short sentences. Every number states what it is compared against.
5. **Never fake data.** If a source fails, show it as unplugged and leave it out of the score. Never interpolate or guess.
6. **Motion has meaning.** Animations show power flowing, needles settling, liquid filling. Everything respects `prefers-reduced-motion` (animations collapse to the final state; arcs become straight static lines).

## Rejected directions (do NOT reintroduce)

- Green-dominant theme (lime is an accent only; the base is blue-purple night).
- Serif fonts anywhere.
- Tractor icons or emoji as the brand mark (the brand is the ghost described below).
- Colored left borders on cards ("AI dashboard" look).
- Rotated tags, "patch" stickers, "New feature" badges.
- Floating bottom navigation, scrollspy dot rails, scroll-driven tractor.
- Film grain overlays.
- Screws or rivets in the top bar; animated glowing rail under the top bar.
- Text labels or callout boxes around the 3D specimen; tilting the specimen; putting the specimen inside a card.
- Status LEDs inside the crop and zone selectors; "Live" or "Replay" text in the header.
- Small subtitle text under the brand name.

## Design tokens

Define these as CSS custom properties in `src/styles/tokens.css` and expose them to Tailwind through `@theme` so utilities and hand-written CSS share one source.

| Token | Value | Use |
|---|---|---|
| `--bg` | `#0b0c18` | page background |
| `--bg-soft` | `#121326` | inputs, tracks |
| `--card` | `#171930` | base surfaces |
| `--card-hi` | `#1f213d` | menus, raised surfaces |
| `--line` | `#2b2e55` | borders, stitches |
| `--ink` | `#eef0fb` | primary text |
| `--ink-soft` | `#a9adce` | secondary text |
| `--ink-faint` | `#868bb8` | captions, metadata |
| `--accent` / `--accent2` | `#6366f1` / `#3b82f6` | chamber tint, links |
| `--lab` / `--lab-dim` | `#84cc16` / `#1a260c` | lab accent: power, active, success actions |
| `--amber` / `--amber-dim` | `#f59e0b` / `#3a2c12` | moderate |
| `--red` / `--red-dim` | `#fb7185` / `#3a1626` | high |
| `--teal` / `--teal-dim` | `#34d399` / `#102b22` | low, OK |
| `--src-weather` / dim | `#38bdf8` / `#0c2433` | weather source |
| `--src-market` / dim | `#f59e0b` / `#2e2009` | market source |
| `--src-news` / dim | `#e879f9` / `#2e1230` | news source |
| `--radius` | `16px` | large instruments |
| `--shadow` | `0 10px 34px rgb(0 0 0 / .45)` | elevation |

Risk zones are always: **0 to 33 low (teal)**, **33 to 66 moderate (amber)**, **66 to 100 high (red)**.

### Typography

- Display: **Space Grotesk** 500/600/700 (h1, h2, big numbers). Letter spacing `-.01em`.
- UI: **Inter** 400/500/600/700, line height 1.5. Form controls must set `font-family` explicitly (they do not inherit).
- Mono: `ui-monospace, "SF Mono", Menlo, Consolas, monospace` for instrument labels, eyebrows, experiment numbers, nav links, timestamps. Mono labels are uppercase with `.12em` to `.18em` letter spacing.

### Atmosphere

- **Lab fog:** three fixed, blurred (`50px`) radial blobs drifting slowly (`40s`, `48s`, `56s`, alternate): lime `rgba(132,204,22,.22)` top left, magenta `rgba(232,121,249,.17)` right, sky `rgba(56,189,248,.16)` bottom. Pointer events none.
- **Vignette:** fixed full-screen `box-shadow: inset 0 0 160px 20px rgba(0,0,0,.5)`.
- **Stitch divider** between sections: 1px dashed line (`--line`, 10px dash, 8px gap) with two short slanted stitches (9px tall, rotated 20deg and -20deg) 46px either side of center. Margin `2.5rem 0`.
- **Neck bolt** (reusable decoration, used on the fusion chamber and the mobile nav only): 18px circle, metallic radial gradient (`#f4f4f5` to `#27272a`), dark cross slot, lime glow `0 0 12px rgba(132,204,22,.55)`, rotated by a custom angle.

### Section header pattern

Left: 28px line icon (stroke `--lab`, width 1.8, `drop-shadow(0 0 6px rgba(132,204,22,.55))`), then a mono eyebrow `EXP. 0N / NAME` (`.6rem`, `--lab`, `.16em`) above the h2 (`1.2rem`). Right: a mono count (`.75rem`, `--ink-faint`), for example "4 observations".

## Layout

- Max width `80rem`, side padding `1.25rem`.
- At `>= 1150px`: two columns `1fr 25rem`. The right column is the **specimen aside**: sticky, full viewport height, vertically centered. Below 1150px the aside is not rendered and the 3D library is not loaded.
- Sections have `scroll-margin-top: 8.5rem` so anchors clear the sticky header.

## Brand mark: the ghost

A friendly ghost with a corn sprout on its head, in a dark tile. It replaces any tractor or crop emoji.

- Tile: 56px (40px below 700px), radius 12px, border `#3d4170`, background `radial-gradient(circle at 50% 70%, rgba(132,204,22,.22), transparent 65%), linear-gradient(160deg, #24274a, #121329)`, shadow `inset 0 1px 0 rgba(255,255,255,.07), 0 0 16px rgba(132,204,22,.15)`.
- SVG `viewBox="0 0 40 48"`, width 62% of the tile, `drop-shadow(0 0 6px rgba(190,242,100,.55))`:
  - sprout (`--lab`): `M20 7c0-4 3-6.5 7.5-6 -1 3.5-3.5 5.5-7.5 6z`
  - body (`#eef0fb`): `M20 7C11.2 7 5 13.6 5 22.5V44l5-4 5 4 5-4 5 4 5-4 5 4V22.5C35 13.6 28.8 7 20 7z`
  - eyes (`#0b0c18`): ellipses at (15,22) and (25,22), rx 2.6, ry 3.6
  - mouth: `M17.5 30.5q2.5 2 5 0`, stroke `#0b0c18`, width 1.6, round caps, no fill
- Motion: the ghost floats (`3.2s`, translateY 1.5px to -2.5px, rotate -3deg to 3deg). Eyes blink (`5s` loop, scaleY to .1 at 46%).
- Brand name "Phantom Harvest": Space Grotesk 700, `1.1rem`. Hidden below 1050px. No subtitle.

## Motion catalogue

| Element | Behavior |
|---|---|
| Gauge needles | Underdamped spring: each frame `vel += (target - a) * .045 - vel * .14; a += vel`. Settled when `|target - a| < .05` and `|vel| < .02`. Once settled, tremble by `sin(t/90)*.3 + sin(t/37)*.15` degrees. Start when 40% visible. Hovering an instrument re-runs the swing only if already settled. |
| Electric arcs | Canvas, redrawn every 85ms, paused when off screen. See the fusion chamber spec. |
| Season change | Chamber "glitch": `.55s steps(2)` brightness and hue-rotate flash with a 3px horizontal shake; arcs surge for 1.2s; all needles swing again. |
| Test tubes | Liquid height 7% to 80% with `cubic-bezier(.3,1.5,.5,1)` over `.8s`, two rising bubbles while filled. |
| Oscilloscope bars | Grow from the bottom (`scaleY`, `.6s cubic-bezier(.2,.8,.2,1)`) when 30% visible and on every season change. |
| Knife switch | Handle rotates from -58deg to 0deg with an overshoot spring on submit; spark flashes 3 times. |
| Specimen | Slow Y rotation plus gentle bob; scanning laser sweeps top to bottom; pedestal ring pulses. |
| Mobile nav | Full screen "ignite" flicker, links jolt in one after another. |
