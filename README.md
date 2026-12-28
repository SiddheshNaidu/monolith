# Monolith

Interactive portfolio and security lab for Siddhesh Naidu — built with **Next.js 16 (App Router, SSG)**, a raw **WebGL2 2-pass ASCII rendering engine**, and a **pure procedural Web Audio API synthesizer**.

## Architecture

- **Framework:** Next.js 16 (App Router, Turbopack, static generation), React 19, strict TypeScript (`strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`), Tailwind CSS v4.
- **Motion:** Unified `gsap.ticker` driving Lenis smooth scrolling, `ScrollTrigger` morph choreography, and the persistent root `<canvas>` render loop with zero WebGL context reloads across routes.
- **WebGL2 ASCII Engine (`src/lib/ascii/`):**
  - 2-pass offscreen FBO pipeline (`RGBA8` cell buffer + integer `texelFetch` against a supersampled glyph atlas) with a 2D Canvas fallback — **no Three.js**.
  - 8 procedural morph fields (`shield`, `wave`, `nexus`, `saarthirx`, `kdg`, `packet-flow`, `lab-grid`, `wordmark`) with 4×4 Bayer ordered dithering, liquid curl-advection transitions, and per-cell crimson rim highlights.
  - Multi-act shader intro: elliptical ASCII worm swarm → organic letter fill → central spring bulge → crimson sweep → Keplerian black-hole spiral infall → white-hole burst → dipole iron-filings crystal lock.
- **Procedural Web Audio Engine (`src/lib/audio/`):**
  - Zero external `.mp3`/`.wav` assets. Synthesized entirely through the Web Audio API (`45Hz` high-pass → `DynamicsCompressorNode` limiter → master gain).
  - User-gesture entry slate (`[ENTER WITH SOUND]` / `[ENTER SILENT]`), nav toggle (`[SND: OFF/ON]`), continuous scroll-morph sweeps, per-section lock detents, tactile hover/click cues, and auto-suspend on `/lab/[slug]` reading pages and hidden tabs.
- **Content (`content/`):** Typed MDX with `gray-matter`, Zod schema validation, `remark-gfm`, and build-time Shiki syntax highlighting (`rehype-pretty-code`, `vesper` theme).

## Typography

- **Display / Chrome / ASCII:** IBM Plex Mono (`next/font/google`)
- **Body Prose:** Switzer (self-hosted `.woff2` in `src/app/fonts/`)

## Local Development

```bash
npm install
npm run dev
```

Dev-only ASCII debugger: append `?debug=ascii` to the URL in development mode.

## Scripts

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint .
npm run build       # next build (SSG)
npm run start       # next start
```

## License

All rights reserved © 2026 Siddhesh Naidu.
