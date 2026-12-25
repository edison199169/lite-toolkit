import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const r = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^@lite-tool\/react\/style\.css$/, replacement: r('../../packages/studio/src/styles.css') },
      { find: /^@lite-tool\/core$/, replacement: r('../../packages/core/src/index.ts') },
      { find: /^@lite-tool\/plugins$/, replacement: r('../../packages/plugins/src/index.ts') },
      { find: /^@lite-tool\/studio$/, replacement: r('../../packages/studio/src/index.ts') },
      { find: /^@lite-tool\/react$/, replacement: r('../../packages/react/src/index.tsx') }
    ]
  }
});
