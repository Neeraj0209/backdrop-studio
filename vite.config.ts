import { readdirSync, rmSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/** Remove huge bundled .wasm (>20MB) from dist/assets because bgRemoval.ts loads it via CDN. */
const stripOversizedWasm = () => ({
  name: 'strip-oversized-wasm',
  closeBundle() {
    const dir = resolve(process.cwd(), 'dist/assets')
    try {
      for (const file of readdirSync(dir)) {
        if (!file.endsWith('.wasm')) continue
        const full = resolve(dir, file)
        if (statSync(full).size > 20 * 1024 * 1024) {
          rmSync(full)
        }
      }
    } catch {
      // ignore when dist/assets doesn't exist
    }
  },
})

export default defineConfig({
  plugins: [react(), tailwindcss(), stripOversizedWasm()],
  optimizeDeps: {
    exclude: ['@huggingface/transformers'],
  },
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'credentialless',
    },
  },
  preview: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'credentialless',
    },
  },
})
