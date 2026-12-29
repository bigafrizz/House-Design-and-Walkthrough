# AtelierPlan — 2D-to-3D Home & Landscape Designer

Browser-only, client-side **2D-to-3D floor plan and landscape designer** built with **Vite, React, TypeScript, Tailwind CSS, Zustand, and Three.js**. Designed for offline static hosting on **GitHub Pages** with zero backend dependencies or external CDN assets.

## Features (Phase 1)

- **Single Source of Truth (`src/types/project.ts`)** — Walls, parametric openings (doors/windows), rooms, landscape parcel/hardscapes/foliage, custom materials, and decor live in one serializable JSON schema (internally stored in meters, toggleable between **Imperial FT/IN** and **Metric**).
- **2D Top-Down Drafting Editor (`src/components/Editor2D.tsx`)** — High-DPI HTML5 Canvas with zoom/pan, grid snap (6"/12" or 25cm/50cm), magnetic wall-corner snapping, chained wall drawing, draggable wall endpoints, door/window wall placement & sliding, room & patio polygons, CAD furniture/foliage symbols, and live dimension labels.
- **Real-Time 3D Viewer & First-Person Walkthrough (`src/components/Scene3D.tsx`)** — Procedural Three.js scene synchronized directly from the 2D schema:
  - Solid-segment wall extrusion with true cutouts (no `THREE.Path` earcut artifacts), deterministic butt-joint corners, baseboards, casing frames, slightly ajar hinged doors, and translucent glazing windows.
  - **Orbit Mode** with smooth damping, ceiling toggle, click-to-select raycasting, and dynamic **Sun Time-of-Day** sky & shadow lighting.
  - **Walkthrough Mode** (`WASD` / Arrow keys, `Shift` sprint, `Q`/`E` eye-height adjust, `N` noclip toggle, wall collision with doorway passage, drag-to-look + optional Pointer Lock).
- **Paint Colors & Finishes** — Select any wall side (`Interior` / `Exterior` / `Trim`), room floor, or hardscape in 2D or 3D to apply curated presets or custom hex colors with finish roughness (`Matte`, `Eggshell`, `Satin`, `Semi-Gloss`).
- **Starter Decor & Landscape Primitives** — Procedural 3D furniture (sofa, dining table, coffee table, queen bed, kitchen island, accent chair, work desk, area rug) and landscaping (maple tree, Italian cypress, boxwood shrub, olive planter, patio stepping slab).
- **Persistence** — Debounced auto-save to `localStorage`, 50-step Undo/Redo history, plus **Import / Export JSON**.

## Architecture

```text
src/
├── types/project.ts           # Single-source-of-truth JSON schema & UI types
├── utils/
│   ├── units.ts               # Imperial/metric conversion, formatting, grid presets
│   ├── geometry.ts            # Pure 2D CAD math, wall splitting, corner joins, collision
│   └── projectIO.ts           # JSON validation, localStorage sync, download export
├── data/
│   ├── catalog.ts             # Paint, floor, hardscape, ground, decor, foliage presets
│   └── samplePlan.ts          # Starter California-modern 42' × 30' home + blank plan
├── state/useProjectStore.ts   # Zustand store with undo/redo & auto-save
├── three/
│   ├── proceduralTextures.ts  # Cached CanvasTexture albedo + bump maps
│   ├── wallBuilder.ts         # Parametric wall/opening 3D mesh generator
│   └── proceduralAssets.ts    # Furniture & foliage procedural geometry + disposal
├── components/
│   ├── TopToolbar.tsx         # View switcher, sun slider, history, import/export
│   ├── Editor2D.tsx           # HTML5 Canvas top-down drafting editor
│   ├── Scene3D.tsx            # Three.js orbit & walkthrough viewer
│   └── ControlsPanel.tsx      # Right studio inspector, decor, and landscape tabs
└── App.tsx                    # Responsive shell & keyboard shortcuts
```

## Local Development

```bash
npm install
npm run dev
```

Run the core geometry & schema tests (Node.js 22+):

```bash
npm test
```

Build the production static bundle:

```bash
npm run build
npm run preview
```

## Deploy to GitHub Pages

`vite.config.ts` is configured with a relative `base: './'`, and `.github/workflows/deploy.yml` is ready for automatic deployment:

1. Push this repository to GitHub on the `main` branch.
2. In your GitHub repo go to **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
3. Every push to `main` runs `npm install && npm run build` and deploys `./dist` to GitHub Pages automatically.

Alternatively, deploy `./dist` manually to any static host (`gh-pages`, Netlify, Cloudflare Pages, S3, etc.) after running `npm run build`.
