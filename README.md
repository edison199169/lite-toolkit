# Lite Image Toolkit

一个**完全本地运行**的图片压缩工具库与可嵌入 Studio。它把「拖拽 / 粘贴 / 选择、批量压缩、目标体积、质量调节、格式转换、尺寸限制、前后对比、ZIP 打包、明暗主题」沉淀为框架无关的 TypeScript Core，并提供原生 Studio UI、React 与 Vue 绑定、插件系统和三个可运行 Demo。

> 所有图片处理都发生在浏览器 Canvas / ImageBitmap 中，不上传文件、不依赖后端。

## 功能矩阵

- 输入：拖拽、剪贴板粘贴、文件选择、批量文件列表。
- 压缩：
  - 目标体积模式：二分搜索最佳画质，达不到目标时自动降尺寸。
  - 质量优先模式：10%–100% 画质滑块。
  - 智能保真：同格式、同尺寸重编码反而变大时，自动保留原始文件并提示。
- 输出：自动 WebP、原格式、JPEG、PNG、WebP、AVIF；浏览器不支持编码时自动回退。
- 尺寸：原始 / 最长边 1920 / 1280 / 800，也可通过 API 设置 `maxWidth`、`maxHeight`、`maxEdge`。
- 结果：压缩率、节省体积、进度条、失败提示、单张下载、移除、清空、按新设置重跑。
- 对比：Before / After 可拖拽对比滑块，支持 Pointer Events 和触屏。
- 导出：依赖-free 的 STORE ZIP 写入器，批量打包下载；也可逐张下载。
- 主题：深空黑 / 亮色 / 跟随系统，玻璃拟态顶栏、极光背景、Bento Grid、响应式布局。
- 扩展：`beforeCompress`、`afterCompress`、`onError`、`onJobUpdate` 插件钩子，内置文件名后缀与分析上报插件。

## 目录结构

```text
packages/
  core/      lite-toolkit-core      压缩、格式、ZIP、批处理、主题、对比数学
  plugins/   lite-toolkit-plugins   插件运行时与内置插件
  studio/    lite-toolkit-studio    框架无关的完整 UI Studio
  react/     lite-toolkit-react     <LiteStudio /> + useImageCompressor
  vue/       lite-toolkit-vue       <LiteStudio /> Vue 组件
demos/
  core/      原生 TypeScript + Studio + Plugins Demo（端口 4173）
  react/     React Demo（端口 4174）
  vue/       Vue Demo（端口 4175）
.github/workflows/
  ci.yml       测试、构建库、构建三个 Demo、上传产物
  release.yml  Tag 触发测试、构建、发布 npm、创建 GitHub Release
tests/         Vitest 单元测试
```

## 快速开始

环境要求：Node.js >= 20，npm >= 10。

```bash
npm install

# 三个 Demo 任选其一
npm run dev:core
npm run dev:react
npm run dev:vue

# 全量测试与构建
npm test
npm run build:libs
npm run build:demos
```

打开：

- Core / Plugins：http://127.0.0.1:4173
- React：http://127.0.0.1:4174
- Vue：http://127.0.0.1:4175

## 在原生 TypeScript / JavaScript 中使用

```ts
import 'lite-toolkit-studio/style.css';
import { createStudio } from 'lite-toolkit-studio';
import { analyticsPlugin, suffixPlugin } from 'lite-toolkit-plugins';

const studio = createStudio('#app', {
  theme: 'dark',
  githubUrl: 'https://github.com/edison199169/lite-toolkit',
  concurrency: 3,
  defaultOptions: {
    mode: 'target',
    targetBytes: 500 * 1024,
    format: 'auto',
    resize: { maxEdge: 1920 }
  },
  plugins: [
    suffixPlugin('-web'),
    analyticsPlugin(event => console.info('compress event', event))
  ]
});

// 也可以通过实例 API 编程式添加文件
// studio.addFiles(fileList);
// await studio.processAll();
```

只使用核心引擎，不加载 UI：

```ts
import { compressImage, createZip, downloadBlob } from 'lite-toolkit-core';

const result = await compressImage(file, {
  mode: 'target',
  targetBytes: 300 * 1024,
  format: 'image/webp',
  resize: { maxEdge: 1600 },
  onProgress: p => console.log(`${Math.round(p * 100)}%`)
});

console.log(result.outputSize, result.width, result.height, result.warnings);
downloadBlob(result.blob, result.name);

const zip = await createZip([{ name: result.name, blob: result.blob }]);
downloadBlob(zip, 'images.zip');
```

## 在 React 中使用

```tsx
import { LiteStudio } from 'lite-toolkit-react';
import 'lite-toolkit-react/style.css';

export default function App() {
  return (
    <LiteStudio
      theme="dark"
      githubUrl="https://github.com/edison199169/lite-toolkit"
      concurrency={3}
      defaultOptions={{
        mode: 'quality',
        quality: 0.82,
        format: 'image/webp',
        resize: { maxEdge: 1920 }
      }}
      onReady={studio => console.log('ready', studio)}
    />
  );
}
```

Headless Hook：

```tsx
import { useImageCompressor } from 'lite-toolkit-react';

function Panel() {
  const { jobs, summary, addFiles, process, clear } = useImageCompressor({
    mode: 'target',
    targetBytes: 500_000,
    format: 'image/webp'
  });

  return (
    <>
      <input type="file" multiple accept="image/*" onChange={e => addFiles(e.target.files!)} />
      <button onClick={() => process()}>开始</button>
      <button onClick={clear}>清空</button>
      <pre>{JSON.stringify(summary, null, 2)}</pre>
      {jobs.map(job => <div key={job.id}>{job.name} · {job.status}</div>)}
    </>
  );
}
```

## 在 Vue 中使用

```vue
<script setup lang="ts">
import { LiteStudio } from 'lite-toolkit-vue';
import 'lite-toolkit-vue/style.css';

const options = {
  mode: 'target' as const,
  targetBytes: 500 * 1024,
  format: 'auto' as const,
  resize: { maxEdge: 1920 }
};
</script>

<template>
  <LiteStudio
    theme="dark"
    github-url="https://github.com/edison199169/lite-toolkit"
    :default-options="options"
  />
</template>
```

## 插件 API

```ts
import type { LitePlugin } from 'lite-toolkit-plugins';

const watermarkAuditPlugin: LitePlugin = {
  name: 'audit',
  beforeCompress({ file, options }) {
    console.log('before', file.name, options);
    // 可以返回覆盖后的 CompressOptions
  },
  afterCompress(result, { file }) {
    console.log('after', file.name, result.name, result.outputSize);
    // 可以返回修改后的 CompressResult，例如改名
  },
  onError(error, context) {
    console.error(error, context.file.name);
  },
  onJobUpdate(job) {
    // queued / processing / done / error / canceled
  }
};
```

内置插件：

- `suffixPlugin('-lite')`：输出文件名添加后缀。
- `analyticsPlugin(report)`：上报耗时、输入/输出体积、格式、节省比例或错误；不会上报图片内容。
- `optionsPresetPlugin(preset)`：注入默认压缩参数。
- `createPluginRunner(plugins)`：在自定义 UI 或 Headless 流程中运行插件链。

## 核心 API 摘要

### `compressImage(file, options)`

```ts
interface CompressOptions {
  mode?: 'target' | 'quality';
  quality?: number;          // 0.05 - 1
  targetBytes?: number;
  format?: 'auto' | 'original' | 'image/jpeg' | 'image/webp' | 'image/png' | 'image/avif';
  resize?: { maxWidth?: number; maxHeight?: number; maxEdge?: number };
  iterations?: number;
  signal?: AbortSignal;
  onProgress?: (progress: number) => void;
}
```

返回 `CompressResult`，包含 `blob`、`url`、输出文件名、原始/输出尺寸、宽高、实际格式、质量、缩放比、警告和是否达到目标体积。

### 批处理

```ts
import { createJobs, runJobs, summarizeJobs } from 'lite-toolkit-core';

const jobs = createJobs(fileList);
await runJobs(jobs, { concurrency: 3 });
console.log(summarizeJobs(jobs));
```

### ZIP

`createZip(entries, archiveName?)` 生成标准 ZIP Blob。为避免额外依赖，当前使用 STORE 模式；图片本身通常已经是压缩格式，因此不再做 DEFLATE。

## 设计系统

Studio 的 CSS 变量位于 `.lts-root`，可在外部覆盖：

```css
.lts-root {
  --lts-brand: #7c6bff;
  --lts-brand-2: #3ddc97;
  --lts-cyan: #4cc9f0;
  --lts-warn: #ffb020;
  --lts-bg: #0b0b0f;
  --lts-card-solid: #15151c;
  --lts-line: rgba(255, 255, 255, 0.08);
}
```

亮色主题通过 `.lts-root[data-theme="light"]` 自动切换。圆角、阴影、动效曲线和 Bento 布局均在 `packages/studio/src/styles.css` 中集中维护。

## GitHub Actions

### CI：`.github/workflows/ci.yml`

在 push / PR 到 `main` 或 `master` 时执行：

1. `npm ci`
2. `npm test`
3. `npm run build:libs`
4. `npm run build:demos`
5. 上传三个 Demo 的 `dist` 为 Artifact

### npm 发布：`.github/workflows/release.yml`

触发方式：

- 推送 `v1.0.0` 形式的 Git Tag，例如：

```bash
git tag v1.0.0
git push origin v1.0.0
```

- 或在 Actions 页面手动运行 Release workflow。

发布前会：

1. 安装依赖并运行测试。
2. 构建所有库。
3. 校验 Tag 版本与 `packages/*/package.json` 版本一致。
4. 按依赖顺序发布 `core -> plugins -> studio -> react -> vue`。
5. 使用 `--provenance` 生成 npm provenance。
6. 创建 GitHub Release 并附带构建产物。

### 配置 npm Trusted Publishing / Token

当前 workflow 使用仓库 Secrets 中的 `NPM_TOKEN`：

1. 在 npmjs.com 创建有发布权限的 Automation Token。
2. GitHub 仓库 `Settings -> Secrets and variables -> Actions` 添加 `NPM_TOKEN`。
3. 当前使用无 Scope 包名 `lite-toolkit-core`、`lite-toolkit-plugins`、`lite-toolkit-studio`、`lite-toolkit-react`、`lite-toolkit-vue`；发布前请确认这些名称在 npm 上仍可用。
4. 如使用 npm Trusted Publishing，可将 `NODE_AUTH_TOKEN` 替换为 GitHub Actions OIDC 信任配置；workflow 已声明 `id-token: write`。

版本发布前统一修改五个包的版本：

```bash
npm version patch -w lite-toolkit-core -w lite-toolkit-plugins -w lite-toolkit-studio -w lite-toolkit-react -w lite-toolkit-vue
```

然后提交 `package-lock.json` 变更，再打 Tag。

## 浏览器支持

依赖 `createImageBitmap`、Canvas `toBlob`、Pointer Events、CSS `color-mix` 与 `backdrop-filter`，推荐最新版 Chrome / Edge / Firefox / Safari。AVIF 编码取决于浏览器；不支持时会在结果警告中提示并回退。PNG 是无损格式，目标体积模式不会通过降低质量破坏像素，必要时请选择 WebP/JPEG 或启用尺寸限制。

## License

MIT
