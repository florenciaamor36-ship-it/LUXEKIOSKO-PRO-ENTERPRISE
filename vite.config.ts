import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // GitHub Pages serves this project below /LUXEKIOSKO-PRO-ENTERPRISE/.
  // Relative asset URLs keep scripts/styles inside that project path.
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
