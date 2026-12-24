import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * Transformers.js loads the ONNX Runtime WASM from the jsDelivr CDN at runtime, but the bundler
 * also emits an unused copy that is larger than the Cloudflare Pages 25 MiB file limit.
 */
const dropUnusedOrtWasm: Plugin = {
  name: 'drop-unused-ort-wasm',
  generateBundle(_options, bundle) {
    for (const file of Object.keys(bundle)) {
      if (/ort-wasm.*\.wasm$/.test(file)) delete bundle[file]
    }
  },
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  worker: { format: 'es', plugins: () => [dropUnusedOrtWasm] },
  build: { chunkSizeWarningLimit: 1200 },
})
