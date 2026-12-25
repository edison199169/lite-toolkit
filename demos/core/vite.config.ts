import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const r = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@lite-tool\/studio\/style\.css$/, replacement: r('../../packages/studio/src/styles.css') },
      { find: /^@lite-tool\/core$/, replacement: r('../../packages/core/src/index.ts') },
      { find: /^@lite-tool\/plugins$/, replacement: r('../../packages/plugins/src/index.ts') },
      { find: /^@lite-tool\/studio$/, replacement: r('../../packages/studio/src/index.ts') }
    ]
  }
});
