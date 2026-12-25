import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const r = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      { find: /^lite-toolkit-studio\/style\.css$/, replacement: r('../../packages/studio/src/styles.css') },
      { find: /^lite-toolkit-core$/, replacement: r('../../packages/core/src/index.ts') },
      { find: /^lite-toolkit-plugins$/, replacement: r('../../packages/plugins/src/index.ts') },
      { find: /^lite-toolkit-studio$/, replacement: r('../../packages/studio/src/index.ts') }
    ]
  }
});
