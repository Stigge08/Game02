# Blockout — FPS Prototype

A small, single-player first-person shooter sandbox that runs in a desktop browser. It uses **Three.js** for WebGL rendering and **Vite** for a lightweight local development server and production build. Plain JavaScript keeps the prototype easy to tune without introducing a UI framework.

## Run locally

Requires Node.js 20 or newer.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite (normally `http://127.0.0.1:5173/`). Click **Enter Range** to capture the mouse. Press `Esc` to release it; click the scene to resume. To create a production build, run `npm run build`.

## Controls

| Input | Action |
| --- | --- |
| `W A S D` | Move |
| `Shift` | Sprint |
| `Ctrl` | Crouch |
| `Space` | Jump |
| Mouse | Look |
| Right mouse button | Aim |
| Left mouse button | Fire |
| `R` | Reload |
| `1` / `2` | Switch weapons |
| `Esc` | Release mouse / pause |

Movement and weapon tuning values are grouped in `TUNING` near the top of `src/main.js`.

## Prototype notes

- The arena and target bodies use procedural blockout geometry. Kenney CC0 blaster, target-plate, and crate models are bundled locally and adapted with cel shading and geometric outlines.
- Shooting uses Three.js raycasting; the small fixed arena uses lightweight axis-aligned collision checks rather than a physics engine.
- Health is a static HUD readout. Targets register hits and briefly reset, but there are no enemies, damage, scoring, or ragdolls.
- Pointer lock requires a user gesture and works best in a desktop browser. This prototype does not target touch input.
- Asset research and licensing notes are in [`ASSETS.md`](./ASSETS.md).
