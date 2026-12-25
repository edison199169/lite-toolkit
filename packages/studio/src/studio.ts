import {
  applyTheme,
  clamp,
  createZip,
  downloadBlob,
  formatBytes,
  loadTheme,
  pointerToComparePosition,
  saveTheme,
  summarizeJobs,
  uid,
  watchSystemTheme
} from 'lite-toolkit-core';
import type { CompressOptions, ImageJob, OutputFormat, ResolvedTheme, ThemeMode } from 'lite-toolkit-core';
import { createPluginRunner } from 'lite-toolkit-plugins';
import type { LitePlugin, PluginRunner } from 'lite-toolkit-plugins';

export interface StudioOptions {
  title?: string;
  subtitle?: string;
  githubUrl?: string;
  theme?: ThemeMode;
  plugins?: LitePlugin[];
  concurrency?: number;
  defaultOptions?: CompressOptions;
  showGitHub?: boolean;
  zipName?: string;
}

export interface StudioInstance {
  destroy: () => void;
  addFiles: (files: File[] | FileList) => void;
  processAll: () => Promise<void>;
  clear: () => void;
  setTheme: (mode: ThemeMode) => void;
  getJobs: () => ImageJob[];
}

interface StudioSettings extends Required<Omit<CompressOptions, 'signal' | 'onProgress' | 'resize'>> {
  targetKB: number;
  maxEdge: number;
  suffix: boolean;
  themeMode: ThemeMode;
}

const ESCAPE_MAP: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function esc(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, char => ESCAPE_MAP[char]);
}

function renameWithSuffix(name: string): string {
  return name.replace(/(\.[^./\\]+)$/, '-lite$1');
}

export function createStudio(container: HTMLElement | string, options: StudioOptions = {}): StudioInstance {
  const host = typeof container === 'string' ? document.querySelector<HTMLElement>(container) : container;
  if (!host) throw new Error('Studio container not found');

  const runner: PluginRunner = createPluginRunner(options.plugins ?? []);
  const jobs: ImageJob[] = [];
  const controllers = new Map<string, AbortController>();
  let active = 0;
  let destroyed = false;
  let compareJobId: string | null = null;
  let removeSystemThemeListener: (() => void) | null = null;

  const settings: StudioSettings = {
    mode: options.defaultOptions?.mode ?? 'target',
    quality: options.defaultOptions?.quality ?? 0.8,
    targetBytes: options.defaultOptions?.targetBytes ?? 500 * 1024,
    targetKB: Math.round((options.defaultOptions?.targetBytes ?? 500 * 1024) / 1024),
    format: options.defaultOptions?.format ?? 'auto',
    iterations: options.defaultOptions?.iterations ?? 7,
    maxEdge: options.defaultOptions?.resize?.maxEdge ?? 0,
    suffix: false,
    themeMode: options.theme ?? loadTheme('dark')
  };

  host.innerHTML = `
    <div class="lts-root" data-theme="dark">
      <div class="lts-aurora" aria-hidden="true">
        <div class="lts-orb lts-orb-a"></div>
        <div class="lts-orb lts-orb-b"></div>
        <div class="lts-orb lts-orb-c"></div>
      </div>

      <header class="lts-topbar">
        <nav class="lts-nav lts-container">
          <div class="lts-brand">
            <span class="lts-logo">◈</span>
            <span>轻图 <small>Lite Studio</small></span>
          </div>
          <div class="lts-nav-actions">
            <span class="lts-privacy"><i class="lts-dot"></i>100% 本地处理 · 无上传</span>
            ${options.showGitHub !== false && options.githubUrl ? `<a class="lts-icon-btn lts-github" href="${esc(options.githubUrl)}" target="_blank" rel="noreferrer">GitHub ↗</a>` : ''}
            <button class="lts-icon-btn" data-action="toggle-theme" title="切换主题" aria-label="切换主题">◐</button>
          </div>
        </nav>
      </header>

      <main class="lts-container">
        <section class="lts-hero">
          <div class="lts-hero-pill">拖拽 / 粘贴 / 选择 · 批量处理 · 离线可用</div>
          <h1 class="lts-title">${options.title ? esc(options.title) : '把图片 <em>压到刚刚好</em>'}</h1>
          <p class="lts-subtitle">${esc(options.subtitle ?? '支持 WebP、JPEG、PNG、AVIF，目标体积、尺寸限制、前后对比与 ZIP 打包。所有运算均在浏览器本地完成。')}</p>
        </section>

        <section class="lts-bento">
          <div class="lts-card lts-list-wrap">
            <div class="lts-drop" data-role="drop" tabindex="0" role="button" aria-label="选择或拖入图片">
              <div>
                <div class="lts-drop-icon">⬆</div>
                <h3>拖拽图片到这里</h3>
                <p>或 <button class="lts-link" data-action="pick" type="button">选择文件</button> · 也可以直接 Ctrl / ⌘ + V 粘贴</p>
                <div class="lts-format-chips"><span>JPG</span><span>PNG</span><span>WEBP</span><span>AVIF</span><span>GIF</span></div>
              </div>
              <input data-role="file-input" type="file" accept="image/*,.avif" multiple hidden>
            </div>

            <div data-role="work-area" hidden>
              <div class="lts-toolbar" style="margin-top:16px">
                <div class="lts-toolbar-title">处理队列 <span class="lts-count" data-role="count"></span></div>
                <div class="lts-toolbar-actions">
                  <button class="lts-btn" data-action="add">＋ 添加图片</button>
                  <button class="lts-btn" data-action="reprocess">↻ 按当前设置重跑</button>
                  <button class="lts-btn lts-btn-success" data-action="zip" disabled>⇩ ZIP 打包</button>
                  <button class="lts-btn lts-btn-danger lts-btn-ghost" data-action="clear">清空</button>
                </div>
              </div>
              <div data-role="summary-slot"></div>
              <div class="lts-list" data-role="list"></div>
            </div>
          </div>

          <aside class="lts-card lts-settings">
            <div class="lts-control">
              <label class="lts-control-label">压缩模式</label>
              <div class="lts-segment" data-setting="mode">
                <button type="button" data-value="target">目标大小</button>
                <button type="button" data-value="quality">质量优先</button>
              </div>
            </div>

            <div class="lts-control" data-control="target">
              <label class="lts-control-label" for="lts-target">目标体积 <span class="lts-value"><span data-role="target-value">500</span> KB / 张</span></label>
              <div class="lts-field">
                <input id="lts-target" data-role="target" type="number" min="10" max="20000" step="10" value="${settings.targetKB}">
                <span class="lts-unit">KB</span>
              </div>
            </div>

            <div class="lts-control" data-control="quality" hidden>
              <label class="lts-control-label" for="lts-quality">画质 <span class="lts-value" data-role="quality-value">80</span></label>
              <input id="lts-quality" class="lts-range" data-role="quality" type="range" min="10" max="100" value="80">
            </div>

            <div class="lts-control">
              <label class="lts-control-label">最长边限制</label>
              <div class="lts-segment is-4" data-setting="maxEdge">
                <button type="button" data-value="0">原始</button>
                <button type="button" data-value="1920">1920</button>
                <button type="button" data-value="1280">1280</button>
                <button type="button" data-value="800">800</button>
              </div>
            </div>

            <div class="lts-control">
              <label class="lts-control-label">输出格式</label>
              <div class="lts-segment is-3" data-setting="format">
                <button type="button" data-value="auto">自动</button>
                <button type="button" data-value="original">原格式</button>
                <button type="button" data-value="image/jpeg">JPG</button>
                <button type="button" data-value="image/png">PNG</button>
                <button type="button" data-value="image/webp">WebP</button>
                <button type="button" data-value="image/avif">AVIF</button>
              </div>
            </div>

            <div class="lts-switch-row">
              <span>文件名添加 -lite 后缀</span>
              <button class="lts-switch" type="button" role="switch" aria-checked="false" data-action="toggle-suffix"></button>
            </div>

            <button class="lts-btn lts-btn-primary" data-action="process" disabled>开始处理新图片</button>
            <p class="lts-settings-note">提示：目标体积模式会先搜索画质，必要时再自动缩小尺寸；PNG 为无损编码，质量参数不会生效。</p>
          </aside>
        </section>

        <footer class="lts-footer">Lite Toolkit · Core / React / Vue / Plugins · 数据不离开当前浏览器</footer>
      </main>

      <div data-role="modal-slot"></div>
      <div class="lts-toast-host" data-role="toasts" aria-live="polite"></div>
      <input data-role="add-input" type="file" accept="image/*,.avif" multiple hidden>
    </div>
  `;

  const root = host.querySelector<HTMLElement>('.lts-root')!;
  const $ = <T extends HTMLElement = HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;
  const drop = $('[data-role="drop"]');
  const fileInput = $('[data-role="file-input"]') as HTMLInputElement;
  const addInput = $('[data-role="add-input"]') as HTMLInputElement;
  const workArea = $('[data-role="work-area"]');
  const listEl = $('[data-role="list"]');
  const countEl = $('[data-role="count"]');
  const summarySlot = $('[data-role="summary-slot"]');
  const zipButton = root.querySelector<HTMLButtonElement>('[data-action="zip"]')!;
  const processButton = root.querySelector<HTMLButtonElement>('[data-action="process"]')!;

  function toast(message: string, type: 'info' | 'success' | 'error' = 'info', timeout = 3200) {
    const el = document.createElement('div');
    el.className = `lts-toast is-${type}`;
    el.textContent = message;
    $('[data-role="toasts"]').appendChild(el);
    window.setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(6px)';
      el.style.transition = 'opacity .2s, transform .2s';
      window.setTimeout(() => el.remove(), 220);
    }, timeout);
  }

  function currentOptions(): CompressOptions {
    return {
      mode: settings.mode,
      quality: settings.quality,
      targetBytes: settings.targetKB * 1024,
      format: settings.format,
      iterations: settings.iterations,
      resize: { maxEdge: settings.maxEdge || undefined }
    };
  }

  function syncControls() {
    root.querySelectorAll<HTMLButtonElement>('[data-setting]').forEach(group => {
      const key = group.dataset.setting as 'mode' | 'maxEdge' | 'format';
      const current = key === 'mode' ? settings.mode : key === 'maxEdge' ? String(settings.maxEdge) : settings.format;
      group.querySelectorAll('button').forEach(button => {
        button.classList.toggle('is-active', button.dataset.value === String(current));
      });
    });
    $('[data-control="target"]').hidden = settings.mode !== 'target';
    $('[data-control="quality"]').hidden = settings.mode !== 'quality';
    const quality = Math.round(settings.quality * 100);
    ( $('[data-role="quality"]') as HTMLInputElement).value = String(quality);
    $('[data-role="quality-value"]').textContent = String(quality);
    $('[data-role="quality"]').style.setProperty('--p', `${quality}%`);
    ( $('[data-role="target"]') as HTMLInputElement).value = String(settings.targetKB);
    $('[data-role="target-value"]').textContent = String(settings.targetKB);
    root.querySelector<HTMLButtonElement>('[data-action="toggle-suffix"]')!.setAttribute('aria-checked', String(settings.suffix));
  }

  function renderSummary() {
    const summary = summarizeJobs(jobs);
    countEl.textContent = jobs.length ? `${summary.count}/${jobs.length} 完成` : '';
    zipButton.disabled = summary.count === 0;
    processButton.disabled = !jobs.some(job => job.status === 'queued' || job.status === 'error');

    if (!summary.count) {
      summarySlot.innerHTML = jobs.some(job => job.status === 'processing')
        ? `<div class="lts-summary"><span>正在本地压缩，请稍候…</span></div>`
        : '';
      return;
    }

    summarySlot.innerHTML = `
      <div class="lts-summary">
        <span>已完成 <b>${summary.count}</b> 张 · ${formatBytes(summary.originalBytes)} → ${formatBytes(summary.outputBytes)}</span>
        <span>节省 <b>${summary.savedPercent}%</b>（${formatBytes(summary.savedBytes)}）${summary.errors ? ` · <b style="color:var(--lts-danger)">${summary.errors} 个失败</b>` : ''}</span>
        <div class="lts-summary-actions">
          <button class="lts-btn lts-btn-success" data-action="zip">⇩ 下载 ZIP</button>
        </div>
      </div>`;
  }

  function renderList() {
    workArea.hidden = jobs.length === 0;
    listEl.innerHTML = jobs.map(job => {
      const pct = job.result ? Math.round((1 - job.result.outputSize / job.originalSize) * 100) : 0;
      const status = job.status === 'queued'
        ? '<span class="lts-status">排队中…</span>'
        : job.status === 'processing'
          ? `<span class="lts-status">压缩中 ${Math.round(job.progress * 100)}%</span>`
          : job.status === 'error'
            ? `<span class="lts-status" title="${esc(job.error)}">处理失败</span>`
            : job.status === 'canceled'
              ? '<span class="lts-status">已取消</span>'
              : `<span class="lts-badge ${pct < 0 ? 'is-warn' : ''}">${pct >= 0 ? '−' : '+'}${Math.abs(pct)}%</span>`;

      const sizeLine = job.result
        ? `${formatBytes(job.originalSize)} <span class="lts-arrow">→</span> <span class="lts-new">${formatBytes(job.result.outputSize)}</span>`
        : `${formatBytes(job.originalSize)} <span class="lts-arrow">→</span> <span class="lts-new" data-role="item-status-text">${job.status === 'error' ? '失败' : job.status === 'processing' ? '压缩中…' : '等待中'}</span>`;

      return `
        <article class="lts-item ${job.status === 'error' ? 'is-error' : ''}" data-job-id="${job.id}">
          <div class="lts-thumb"><img src="${job.previewUrl}" alt=""></div>
          <div class="lts-meta">
            <div class="lts-name" title="${esc(job.name)}">${esc(job.name)}</div>
            <div class="lts-sizes" data-role="sizes">${sizeLine}</div>
            <div class="lts-progress" ${job.status === 'processing' ? '' : 'hidden'}><i data-role="progress-bar" style="width:${Math.round(job.progress * 100)}%"></i></div>
          </div>
          ${status}
          <div class="lts-item-actions">
            <button class="lts-mini-btn" data-action="compare" ${job.result ? '' : 'disabled'}>对比</button>
            <button class="lts-mini-btn" data-action="download" ${job.result ? '' : 'disabled'}>下载</button>
            <button class="lts-mini-btn" data-action="remove" title="移除">✕</button>
          </div>
        </article>`;
    }).join('');
    renderSummary();
  }

  function updateJob(job: ImageJob) {
    const item = listEl.querySelector<HTMLElement>(`[data-job-id="${job.id}"]`);
    if (!item) return;
    const bar = item.querySelector<HTMLElement>('[data-role="progress-bar"]');
    const progress = item.querySelector<HTMLElement>('.lts-progress');
    if (bar) bar.style.width = `${Math.round(job.progress * 100)}%`;
    if (progress) progress.hidden = job.status !== 'processing';

    if (job.status === 'done' && job.result) {
      renderList();
      return;
    }
    if (job.status === 'error' || job.status === 'canceled') renderList();
    renderSummary();
  }

  async function processJob(job: ImageJob) {
    const controller = new AbortController();
    controllers.set(job.id, controller);
    job.status = 'processing';
    job.progress = 0;
    updateJob(job);
    try {
      let result = await runner.compress(job.id, job.file, { ...currentOptions(), signal: controller.signal, onProgress: p => {
        job.progress = clamp(p, 0, 1);
        updateJob(job);
      } });
      if (settings.suffix) {
        result = { ...result, name: renameWithSuffix(result.name) };
      }
      job.result = result;
      job.status = 'done';
      job.progress = 1;
    } catch (error) {
      if (controller.signal.aborted) {
        job.status = 'canceled';
      } else {
        job.status = 'error';
        job.error = error instanceof Error ? error.message : String(error);
        toast(`${job.name}：${job.error}`, 'error');
      }
    } finally {
      controllers.delete(job.id);
      updateJob(job);
    }
  }

  async function pump() {
    const concurrency = Math.max(1, options.concurrency ?? Math.min(3, navigator.hardwareConcurrency || 3));
    while (!destroyed && active < concurrency) {
      const job = jobs.find(item => item.status === 'queued');
      if (!job) break;
      active += 1;
      void processJob(job).finally(() => {
        active -= 1;
        void pump();
      });
    }
    renderSummary();
  }

  function addFiles(files: File[] | FileList) {
    const accepted = Array.from(files).filter(file => file.type.startsWith('image/') || /\.(avif|webp|png|jpe?g|gif|bmp|svg)$/i.test(file.name));
    if (!accepted.length) {
      toast('请选择图片文件（JPG / PNG / WebP / AVIF / GIF 等）', 'error');
      return;
    }
    for (const file of accepted) {
      jobs.push({
        id: uid('job'),
        file,
        name: file.name,
        originalSize: file.size,
        previewUrl: URL.createObjectURL(file),
        status: 'queued',
        progress: 0,
        createdAt: Date.now()
      });
    }
    renderList();
    void pump();
  }

  async function processAll() {
    for (const job of jobs) {
      if (job.status === 'error') job.status = 'queued';
      if (job.status === 'done' && job.result) {
        URL.revokeObjectURL(job.result.url);
        job.result = undefined;
      }
      if (job.status === 'done') job.status = 'queued';
    }
    renderList();
    await pump();
  }

  function clear() {
    for (const controller of controllers.values()) controller.abort();
    for (const job of jobs) {
      URL.revokeObjectURL(job.previewUrl);
      if (job.result) URL.revokeObjectURL(job.result.url);
    }
    jobs.length = 0;
    compareJobId = null;
    closeModal();
    renderList();
  }

  function removeJob(id: string) {
    const index = jobs.findIndex(job => job.id === id);
    if (index < 0) return;
    const [job] = jobs.splice(index, 1);
    controllers.get(id)?.abort();
    URL.revokeObjectURL(job.previewUrl);
    if (job.result) URL.revokeObjectURL(job.result.url);
    if (compareJobId === id) closeModal();
    renderList();
  }

  async function downloadAllZip() {
    const done = jobs.filter(job => job.result);
    if (!done.length) return;
    try {
      const zip = await createZip(done.map(job => ({ name: job.result!.name, blob: job.result!.blob })), options.zipName ?? 'lite-images.zip');
      downloadBlob(zip, options.zipName ?? 'lite-images.zip');
      toast(`已打包 ${done.length} 张图片`, 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'ZIP 打包失败', 'error');
    }
  }

  function closeModal() {
    const slot = $('[data-role="modal-slot"]');
    slot.innerHTML = '';
    compareJobId = null;
  }

  function openCompare(job: ImageJob) {
    if (!job.result) return;
    compareJobId = job.id;
    const slot = $('[data-role="modal-slot"]');
    slot.innerHTML = `
      <div class="lts-modal" data-action="modal-backdrop">
        <section class="lts-modal-card" role="dialog" aria-modal="true" aria-label="前后对比">
          <div class="lts-modal-head">
            <div class="lts-modal-title">${esc(job.name)} · ${formatBytes(job.originalSize)} → ${formatBytes(job.result.outputSize)}</div>
            <button class="lts-icon-btn" data-action="close-modal" aria-label="关闭">✕</button>
          </div>
          <div class="lts-compare" data-role="compare">
            <img src="${job.previewUrl}" alt="原图">
            <div class="lts-compare-after" data-role="after" style="clip-path:inset(0 0 0 50%)">
              <img src="${job.result.url}" alt="压缩后">
            </div>
            <div class="lts-compare-handle" data-role="handle" style="left:50%"></div>
            <span class="lts-compare-label is-before">Before</span>
            <span class="lts-compare-label is-after">After</span>
          </div>
          <div class="lts-modal-foot">
            ${job.result.warnings.map(warning => `<span class="lts-status" style="color:var(--lts-warn)">⚠ ${esc(warning)}</span>`).join('')}
            <button class="lts-btn" data-action="close-modal">关闭</button>
            <button class="lts-btn lts-btn-primary" data-action="download">下载压缩图</button>
          </div>
        </section>
      </div>`;

    const compare = slot.querySelector<HTMLElement>('[data-role="compare"]')!;
    const after = slot.querySelector<HTMLElement>('[data-role="after"]')!;
    const handle = slot.querySelector<HTMLElement>('[data-role="handle"]')!;
    let dragging = false;

    const move = (clientX: number) => {
      const rect = compare.getBoundingClientRect();
      const position = pointerToComparePosition(clientX, rect);
      after.style.clipPath = `inset(0 0 0 ${position}%)`;
      handle.style.left = `${position}%`;
    };
    compare.addEventListener('pointerdown', event => {
      dragging = true;
      compare.setPointerCapture(event.pointerId);
      move(event.clientX);
    });
    compare.addEventListener('pointermove', event => { if (dragging) move(event.clientX); });
    compare.addEventListener('pointerup', () => { dragging = false; });
    compare.addEventListener('pointercancel', () => { dragging = false; });
  }

  function setTheme(mode: ThemeMode) {
    settings.themeMode = mode;
    saveTheme(mode);
    const resolved: ResolvedTheme = mode === 'system'
      ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
      : mode;
    applyTheme(resolved, root);
  }

  function onDocumentPaste(event: ClipboardEvent) {
    if (!event.clipboardData) return;
    const files = Array.from(event.clipboardData.files);
    if (files.length) {
      event.preventDefault();
      addFiles(files);
    }
  }

  function onWindowDragOver(event: DragEvent) { event.preventDefault(); }
  function onWindowDrop(event: DragEvent) { event.preventDefault(); }

  function onDropClick(event: MouseEvent) {
    const target = event.target as HTMLElement;
    if (target.closest('button, input, a')) return;
    if (event.target === drop || target.closest('.lts-drop > div')) {
      fileInput.click();
    }
  }

  function onRootClick(event: MouseEvent) {
    const actionEl = (event.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if (!actionEl || !root.contains(actionEl)) return;
    const action = actionEl.dataset.action;

    if (action === 'pick') fileInput.click();
    if (action === 'add') addInput.click();
    if (action === 'clear') clear();
    if (action === 'zip') void downloadAllZip();
    if (action === 'process') void processAll();
    if (action === 'reprocess') void processAll();
    if (action === 'toggle-theme') setTheme(settings.themeMode === 'dark' ? 'light' : settings.themeMode === 'light' ? 'system' : 'dark');
    if (action === 'toggle-suffix') {
      settings.suffix = !settings.suffix;
      syncControls();
    }
    if (action === 'close-modal' || action === 'modal-backdrop') {
      if (action === 'modal-backdrop' && event.target !== actionEl) return;
      closeModal();
    }

    const item = actionEl.closest<HTMLElement>('[data-job-id]');
    if (item) {
      const job = jobs.find(candidate => candidate.id === item.dataset.jobId);
      if (!job) return;
      if (action === 'remove') removeJob(job.id);
      if (action === 'download' && job.result) downloadBlob(job.result.blob, job.result.name);
      if (action === 'compare') openCompare(job);
    }
  }

  function onRootInput(event: Event) {
    const target = event.target as HTMLInputElement;
    if (target.dataset.role === 'target') {
      settings.targetKB = clamp(Number(target.value) || 500, 10, 20000);
      syncControls();
    }
    if (target.dataset.role === 'quality') {
      settings.quality = clamp(Number(target.value) / 100, 0.1, 1);
      syncControls();
    }
  }

  function onSettingClick(event: MouseEvent) {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-value]');
    const group = button?.parentElement;
    if (!button || !group?.hasAttribute('data-setting')) return;
    const key = group.dataset.setting as 'mode' | 'maxEdge' | 'format';
    const value = button.dataset.value!;
    if (key === 'mode') settings.mode = value as StudioSettings['mode'];
    if (key === 'maxEdge') settings.maxEdge = Number(value);
    if (key === 'format') settings.format = value as OutputFormat;
    syncControls();
  }

  function onFileChange(input: HTMLInputElement) {
    if (input.files?.length) addFiles(input.files);
    input.value = '';
  }

  fileInput.addEventListener('click', event => event.stopPropagation());
  fileInput.addEventListener('change', () => onFileChange(fileInput));
  addInput.addEventListener('change', () => onFileChange(addInput));
  drop.addEventListener('click', onDropClick);
  drop.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') fileInput.click(); });

  ['dragenter', 'dragover'].forEach(type => drop.addEventListener(type, event => {
    event.preventDefault();
    drop.classList.add('is-over');
  }));
  ['dragleave', 'drop'].forEach(type => drop.addEventListener(type, event => {
    event.preventDefault();
    drop.classList.remove('is-over');
  }));
  drop.addEventListener('drop', event => {
    event.preventDefault();
    if (event.dataTransfer?.files.length) addFiles(event.dataTransfer.files);
  });

  root.addEventListener('click', onRootClick);
  root.addEventListener('input', onRootInput);
  root.addEventListener('click', onSettingClick);
  document.addEventListener('paste', onDocumentPaste);
  window.addEventListener('dragover', onWindowDragOver);
  window.addEventListener('drop', onWindowDrop);
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && compareJobId) closeModal(); });

  removeSystemThemeListener = watchSystemTheme(theme => {
    if (settings.themeMode === 'system') applyTheme(theme, root);
  });

  setTheme(settings.themeMode);
  syncControls();
  renderList();

  return {
    destroy() {
      destroyed = true;
      for (const controller of controllers.values()) controller.abort();
      document.removeEventListener('paste', onDocumentPaste);
      window.removeEventListener('dragover', onWindowDragOver);
      window.removeEventListener('drop', onWindowDrop);
      removeSystemThemeListener?.();
      host.innerHTML = '';
    },
    addFiles,
    processAll,
    clear,
    setTheme,
    getJobs: () => jobs
  };
}
