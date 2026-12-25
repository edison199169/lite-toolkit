import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'node:url';

const r = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: [
      { find: /^@lite-tool\/vue\/style\.css$/, replacement: r('../../packages/studio/src/styles.css') },
      { find: /^@lite-tool\/core$/, replacement: r('../../packages/core/src/index.ts') },
      { find: /^@lite-tool\/plugins$/, replacement: r('../../packages/plugins/src/index.ts') },
      { find: /^@lite-tool\/studio$/, replacement: r('../../packages/studio/src/index.ts') },
      { find: /^@lite-tool\/vue$/, replacement: r('../../packages/vue/src/index.ts') }
    ]
  }
});
