import { describe, expect, it } from 'vitest';
import { canPreserveOriginal, clampComparePosition, detectOutputFormat, formatBytes, replaceExtension, summarizeJobs } from '../packages/core/src/index';
import type { ImageJob } from '../packages/core/src/index';
import { createZip } from '../packages/core/src/zip';

describe('format helpers', () => {
  it('formats byte sizes', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1024)).toBe('1.0 KB');
    expect(formatBytes(1024 * 1024 * 2.5)).toBe('2.50 MB');
  });

  it('replaces extensions', () => {
    expect(replaceExtension('photo.final.JPG', 'image/webp')).toBe('photo.final.webp');
    expect(replaceExtension('noext', 'image/png')).toBe('noext.png');
  });

  it('resolves output format', () => {
    const jpg = new File([], 'a.jpg', { type: 'image/jpeg' });
    expect(detectOutputFormat(jpg, 'auto')).toBe('image/webp');
    expect(detectOutputFormat(jpg, 'original')).toBe('image/jpeg');
    expect(detectOutputFormat(jpg, 'image/avif')).toBe('image/avif');
  });

  it('clamps compare position', () => {
    expect(clampComparePosition(-10)).toBe(0);
    expect(clampComparePosition(120)).toBe(100);
    expect(clampComparePosition(42)).toBe(42);
  });

  it('only preserves originals when format and dimensions are unchanged', () => {
    const base = {
      sourceType: 'image/jpeg',
      outputType: 'image/jpeg' as const,
      sourceWidth: 100,
      sourceHeight: 80,
      outputWidth: 100,
      outputHeight: 80,
      sourceSize: 1000
    };
    expect(canPreserveOriginal({ ...base, outputSize: 1200 })).toBe(true);
    expect(canPreserveOriginal({ ...base, outputSize: 800 })).toBe(false);
    expect(canPreserveOriginal({ ...base, outputType: 'image/webp', outputSize: 1200 })).toBe(false);
    expect(canPreserveOriginal({ ...base, outputWidth: 90, outputSize: 1200 })).toBe(false);
  });
});

describe('summarizeJobs', () => {
  it('aggregates completed jobs only', () => {
    const jobs = [
      { status: 'done', originalSize: 1000, result: { outputSize: 400 } },
      { status: 'error', originalSize: 1000, error: 'x' },
      { status: 'queued', originalSize: 1000 }
    ] as unknown as ImageJob[];
    const summary = summarizeJobs(jobs);
    expect(summary.count).toBe(1);
    expect(summary.originalBytes).toBe(1000);
    expect(summary.outputBytes).toBe(400);
    expect(summary.savedPercent).toBe(60);
    expect(summary.errors).toBe(1);
  });
});

describe('zip writer', () => {
  it('creates a zip with local and central signatures', async () => {
    const zip = await createZip([{ name: 'a.txt', blob: new Blob(['hello'], { type: 'text/plain' }) }], 'test.zip');
    const bytes = await new Promise<Uint8Array>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(zip);
    });
    expect(zip.type).toBe('application/zip');
    expect(bytes.length).toBeGreaterThan(60);
    expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    expect([...bytes.slice(-22, -18)]).toEqual([0x50, 0x4b, 0x05, 0x06]);
  });
});
