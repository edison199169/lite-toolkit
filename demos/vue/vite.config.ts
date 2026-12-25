import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'node:url';

const r = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: [
      { find: /^lite-toolkit-vue\/style\.css$/, replacement: r('../../packages/studio/src/styles.css') },
      { find: /^lite-toolkit-core$/, replacement: r('../../packages/core/src/index.ts') },
      { find: /^lite-toolkit-plugins$/, replacement: r('../../packages/plugins/src/index.ts') },
      { find: /^lite-toolkit-studio$/, replacement: r('../../packages/studio/src/index.ts') },
      { find: /^lite-toolkit-vue$/, replacement: r('../../packages/vue/src/index.ts') }
    ]
  }
});
