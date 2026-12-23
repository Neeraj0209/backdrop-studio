# Backdrop Studio

A simple, privacy-first image background remover and background changer that runs 100% locally in your browser — no backend or API keys required.

## Features

- **Automatic Local AI Background Removal**: Powered by `@imgly/background-removal` (full-precision `isnet`) with automatic ghost-haze & edge-halo cleanup.
- **Keep Main Subject & Erase Spot**: One-click removal of disconnected extra objects/stickers, plus an easy Erase / Restore brush with Undo.
- **60+ Built-In Backdrops + Custom Upload**:
  - **None** (Transparent PNG)
  - **Plain** studio solids + custom color picker
  - **Gradient** linear & radial backdrops
  - **Abstract** procedural artworks (*Aurora Mesh*, *Pastel Mesh*, *Liquid Waves*, *Bauhaus Art*, *Prism Orbs*, etc.)
  - **Prints & Patterns** (*Terrazzo*, *Carrara & Obsidian Marble*, *Botanical Leaf*, *Stripes*, *Gingham*, *Linen*, *Grid*, *Halftone*, etc.) with adjustable pattern size
  - **Studio & Scenic** photographic and lighting backdrops
  - **My Photo** — upload any background image from your device
- **Soft Shadow, Blur & Frame Ratios**: Toggle soft shadows, blur backdrops, drag to reposition subject, and crop/fit to `Original`, `1:1`, `4:5`, `9:16`, `16:9`, or `4:3`.
- **Before / After Comparison & Export**: Interactive split slider and download in `PNG`, `JPG`, or `WebP`.

## Run Locally

```bash
npm install
npm run dev
```

## Build & Deploy

```bash
npm run build
```

Ready to deploy on **Cloudflare Pages**, **Netlify**, or **Vercel**:
- Build command: `npm run build`
- Output directory: `dist`
- Includes `public/_headers` (Cloudflare Pages / Netlify) and `vercel.json` (Vercel) for `Cross-Origin-Opener-Policy` / `Cross-Origin-Embedder-Policy` headers.
