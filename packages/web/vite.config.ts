import { defineConfig } from 'vite';
import { publicMetadata } from '../public-metadata';

export default defineConfig(({ mode }) => ({
  plugins: mode === 'demo' ? [publicMetadata('demo')] : [],
  base: mode === 'demo' && process.env.SITE_BASE
    ? `${process.env.SITE_BASE.replace(/\/$/, '')}/demo/`
    : './',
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
