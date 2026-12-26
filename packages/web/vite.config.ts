import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
  // Relative base so the same build works at /, /demo/ or /saynomore/demo/.
  base: './',
  define: { __DEMO__: JSON.stringify(mode === 'demo') },
  build: {
    outDir: mode === 'demo' ? process.env.DEMO_OUT_DIR || '../site/dist/demo' : 'dist',
    emptyOutDir: true,
    sourcemap: false,
  },
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:8080' },
  },
}));
