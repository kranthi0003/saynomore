import { defineConfig } from 'vite';
import { publicMetadata } from '../public-metadata';

export default defineConfig({
  base: process.env.SITE_BASE || './',
  plugins: [publicMetadata('home')],
  build: { outDir: 'dist', emptyOutDir: true },
});
