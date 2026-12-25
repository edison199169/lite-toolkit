import type { EffectiveFormat, OutputFormat } from './types';

export const FORMAT_EXTENSIONS: Record<EffectiveFormat, string> = {
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/png': 'png',
  'image/avif': 'avif'
};

export const FORMAT_LABELS: Record<OutputFormat, string> = {
  auto: '自动 · WebP',
  original: '原格式',
  'image/jpeg': 'JPEG',
  'image/webp': 'WebP',
  'image/png': 'PNG',
  'image/avif': 'AVIF'
};

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function uid(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return `${prefix}_${crypto.randomUUID()}`;
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function replaceExtension(filename: string, format: EffectiveFormat): string {
  const ext = FORMAT_EXTENSIONS[format];
  const base = filename.replace(/\.[^./\\]+$/, '');
  return `${base || 'image'}.${ext}`;
}

export function detectOutputFormat(file: File, requested: OutputFormat = 'auto'): EffectiveFormat {
  if (requested === 'auto') return 'image/webp';
  if (requested === 'original') {
    const lowerType = file.type.toLowerCase();
    if (lowerType === 'image/jpeg' || lowerType === 'image/png' || lowerType === 'image/webp' || lowerType === 'image/avif') {
      return lowerType as EffectiveFormat;
    }
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
    if (ext === 'png') return 'image/png';
    if (ext === 'webp') return 'image/webp';
    if (ext === 'avif') return 'image/avif';
    return 'image/jpeg';
  }
  return requested;
}

export function isLossy(format: EffectiveFormat): boolean {
  return format !== 'image/png';
}

export function canPreserveOriginal(input: {
  sourceType: string;
  outputType: EffectiveFormat;
  sourceWidth: number;
  sourceHeight: number;
  outputWidth: number;
  outputHeight: number;
  sourceSize: number;
  outputSize: number;
}): boolean {
  const sourceType = input.sourceType.toLowerCase();
  const sameFormat = sourceType === input.outputType;
  const sameDimensions = input.sourceWidth === input.outputWidth && input.sourceHeight === input.outputHeight;
  return sameFormat && sameDimensions && input.outputSize >= input.sourceSize;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function safeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]+/g, '_');
}
