import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  define: { PHONE: JSON.stringify(mode === 'phone') },
  build: {
    outDir: mode === 'phone' ? 'dist-phone' : 'dist',
    ...(mode === 'phone'
      ? { rolldownOptions: { output: { codeSplitting: false } } }
      : {}),
  },
}));
