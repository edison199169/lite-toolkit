import 'lite-toolkit-studio/style.css';
import { createStudio } from 'lite-toolkit-studio';
import { analyticsPlugin, suffixPlugin } from 'lite-toolkit-plugins';
import * as core from 'lite-toolkit-core';

const app = document.querySelector<HTMLDivElement>('#app')!;

const studio = createStudio(app, {
  githubUrl: 'https://github.com/edison199169/lite-toolkit',
  theme: 'dark',
  concurrency: 3,
  defaultOptions: {
    mode: 'target',
    targetBytes: 500 * 1024,
    format: 'auto',
    resize: { maxEdge: 1920 }
  },
  plugins: [
    analyticsPlugin(event => {
      // Replace with your own analytics endpoint. No image bytes are reported.
      console.info('[lite-analytics]', event);
    }),
    suffixPlugin('-web')
  ]
});

Object.assign(window, { liteStudio: studio, liteCore: core });
