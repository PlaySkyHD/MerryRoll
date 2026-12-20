import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

// ASP.NET Core server (src/MerryRoll.Server) during development.
const backend = 'http://localhost:5080'

export default defineConfig({
  plugins: [vue()],
  server: {
    host: true,
    proxy: {
      '/api': backend,
      '/hub': { target: backend, ws: true },
      '/health': backend,
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    // three.js alone is ~500 kB minified; it lives in its own lazy chunk.
    chunkSizeWarningLimit: 800,
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
