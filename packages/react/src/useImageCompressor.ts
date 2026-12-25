import { useCallback, useMemo, useRef, useState } from 'react';
import { createJobs, summarizeJobs } from 'lite-toolkit-core';
import type { BatchOptions, CompressOptions, ImageJob } from 'lite-toolkit-core';
import { createPluginRunner } from 'lite-toolkit-plugins';
import type { LitePlugin } from 'lite-toolkit-plugins';

export interface UseImageCompressorOptions extends CompressOptions {
  plugins?: LitePlugin[];
  concurrency?: number;
}

export function useImageCompressor(options: UseImageCompressorOptions = {}) {
  const [jobs, setJobs] = useState<ImageJob[]>([]);
  const [running, setRunning] = useState(false);
  const jobsRef = useRef<ImageJob[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const runner = useMemo(() => createPluginRunner(options.plugins ?? []), [options.plugins]);

  const patch = useCallback((next: ImageJob[]) => {
    jobsRef.current = next;
    setJobs([...next]);
  }, []);

  const addFiles = useCallback(async (files: File[] | FileList) => {
    const created = createJobs(files);
    patch([...jobsRef.current, ...created]);
    return created;
  }, [patch]);

  const process = useCallback(async (override?: BatchOptions) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);

    const next = jobsRef.current.map(job => job.status === 'error' ? { ...job, status: 'queued' as const, error: undefined } : job);
    patch(next);

    const { concurrency, onJobUpdate, signal: _signal, ...compressOptions } = { ...options, ...override };
    const limit = Math.max(1, concurrency ?? 3);
    let cursor = 0;

    const worker = async () => {
      while (cursor < next.length) {
        const job = next[cursor];
        cursor += 1;
        if (job.status === 'done' && job.result) continue;
        job.status = 'processing';
        job.progress = 0;
        onJobUpdate?.(job);
        runner.handleJobUpdate(job);
        patch([...next]);

        try {
          job.result = await runner.compress(job.id, job.file, {
            ...compressOptions,
            signal: controller.signal,
            onProgress: progress => {
              job.progress = progress;
              onJobUpdate?.(job);
              patch([...next]);
            }
          });
          job.status = 'done';
          job.progress = 1;
        } catch (error) {
          job.status = controller.signal.aborted ? 'canceled' : 'error';
          job.error = error instanceof Error ? error.message : String(error);
        } finally {
          onJobUpdate?.(job);
          runner.handleJobUpdate(job);
          patch([...next]);
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(limit, next.length || 1) }, worker));
    setRunning(false);
    return next;
  }, [options, patch, runner]);

  const clear = useCallback(() => {
    abortRef.current?.abort();
    for (const job of jobsRef.current) {
      URL.revokeObjectURL(job.previewUrl);
      if (job.result) URL.revokeObjectURL(job.result.url);
    }
    patch([]);
  }, [patch]);

  return {
    jobs,
    running,
    summary: summarizeJobs(jobs),
    addFiles,
    process,
    clear,
    runner
  };
}
