import { compressImage } from './compressor';
import { uid } from './format';
import type { BatchOptions, ImageJob } from './types';

export function createJob(file: File): ImageJob {
  return {
    id: uid('job'),
    file,
    name: file.name,
    originalSize: file.size,
    previewUrl: URL.createObjectURL(file),
    status: 'queued',
    progress: 0,
    createdAt: Date.now()
  };
}

export function createJobs(files: File[] | FileList): ImageJob[] {
  return Array.from(files)
    .filter(file => file.type.startsWith('image/') || /\.(avif|webp|png|jpe?g|gif|bmp|svg)$/i.test(file.name))
    .map(createJob);
}

export async function runJobs(jobs: ImageJob[], options: BatchOptions = {}): Promise<ImageJob[]> {
  const concurrency = Math.max(1, options.concurrency ?? Math.min(4, navigator.hardwareConcurrency || 4));
  let cursor = 0;

  const worker = async () => {
    while (cursor < jobs.length) {
      const job = jobs[cursor];
      cursor += 1;
      if (job.status === 'canceled') continue;

      job.status = 'processing';
      job.progress = 0;
      options.onJobUpdate?.(job);

      const controller = new AbortController();
      const onAbort = () => controller.abort(options.signal?.reason);
      options.signal?.addEventListener('abort', onAbort, { once: true });

      try {
        job.result = await compressImage(job.file, {
          ...options,
          signal: controller.signal,
          onProgress: progress => {
            job.progress = progress;
            options.onJobUpdate?.(job);
            options.onProgress?.(progress);
          }
        });
        job.status = 'done';
        job.progress = 1;
      } catch (error) {
        if (options.signal?.aborted || controller.signal.aborted) {
          job.status = 'canceled';
        } else {
          job.status = 'error';
          job.error = error instanceof Error ? error.message : String(error);
        }
      } finally {
        options.signal?.removeEventListener('abort', onAbort);
        options.onJobUpdate?.(job);
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length || 1) }, worker));
  return jobs;
}

export function summarizeJobs(jobs: ImageJob[]) {
  const completed = jobs.filter(job => job.status === 'done' && job.result);
  const originalBytes = completed.reduce((sum, job) => sum + job.originalSize, 0);
  const outputBytes = completed.reduce((sum, job) => sum + (job.result?.outputSize ?? 0), 0);
  const savedBytes = Math.max(0, originalBytes - outputBytes);
  const savedPercent = originalBytes > 0 ? Math.round((1 - outputBytes / originalBytes) * 100) : 0;
  const errors = jobs.filter(job => job.status === 'error').length;
  return { count: completed.length, originalBytes, outputBytes, savedBytes, savedPercent, errors };
}

export function revokeJobs(jobs: ImageJob[]) {
  for (const job of jobs) {
    URL.revokeObjectURL(job.previewUrl);
    if (job.result) URL.revokeObjectURL(job.result.url);
  }
}
