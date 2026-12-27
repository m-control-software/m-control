import react from '@vitejs/plugin-react';
import { type Plugin, defineConfig } from 'vite';

/** `--mode own`: the board with an own drag, the same as in Angular. */
const ownDrag: Plugin = {
  name: 'own-drag',
  enforce: 'pre',
  resolveId(id, from) {
    return id === './board' ? this.resolve('./board-own', from) : null;
  },
};

export default defineConfig(({ mode }) => ({
  plugins: [mode === 'own' && ownDrag, react()],
  define: { PHONE: JSON.stringify(mode === 'phone') },
  build: {
    outDir: mode === 'production' ? 'dist' : `dist-${mode}`,
    ...(mode === 'phone'
      ? { rolldownOptions: { output: { codeSplitting: false } } }
      : {}),
  },
}));
