import { compressImage } from 'lite-toolkit-core';
import type { CompressOptions, CompressResult, ImageJob } from 'lite-toolkit-core';

export interface LitePluginContext {
  file: File;
  id: string;
  options: CompressOptions;
}

export interface LitePlugin {
  name: string;
  /** Mutate or replace compression options before encoding. */
  beforeCompress?: (context: LitePluginContext) => CompressOptions | void | Promise<CompressOptions | void>;
  /** Mutate/replace the result after encoding. Useful for rename/audit plugins. */
  afterCompress?: (result: CompressResult, context: LitePluginContext) => CompressResult | void | Promise<CompressResult | void>;
  onError?: (error: unknown, context: LitePluginContext) => void;
  onJobUpdate?: (job: ImageJob) => void;
}

export interface PluginRunner {
  compress: (id: string, file: File, options: CompressOptions) => Promise<CompressResult>;
  handleJobUpdate: (job: ImageJob) => void;
}

export function createPluginRunner(plugins: LitePlugin[] = []): PluginRunner {
  return {
    async compress(id, file, initialOptions) {
      const context: LitePluginContext = { id, file, options: { ...initialOptions } };
      let options = context.options;

      for (const plugin of plugins) {
        const next = await plugin.beforeCompress?.({ ...context, options });
        if (next) options = { ...options, ...next };
      }

      try {
        let result = await compressImage(file, options);
        for (const plugin of plugins) {
          const next = await plugin.afterCompress?.(result, { ...context, options });
          if (next) result = next;
        }
        return result;
      } catch (error) {
        for (const plugin of plugins) plugin.onError?.(error, { ...context, options });
        throw error;
      }
    },
    handleJobUpdate(job) {
      for (const plugin of plugins) plugin.onJobUpdate?.(job);
    }
  };
}

export function suffixPlugin(suffix = '-lite'): LitePlugin {
  return {
    name: 'filename-suffix',
    afterCompress(result) {
      const dot = result.name.lastIndexOf('.');
      result.name = dot > 0 ? `${result.name.slice(0, dot)}${suffix}${result.name.slice(dot)}` : `${result.name}${suffix}`;
      return result;
    }
  };
}

export interface AnalyticsEvent {
  id: string;
  name: string;
  originalSize: number;
  outputSize?: number;
  savedBytes?: number;
  savedPercent?: number;
  format?: string;
  error?: string;
  durationMs: number;
}

export function analyticsPlugin(report: (event: AnalyticsEvent) => void): LitePlugin {
  const started = new Map<string, number>();
  return {
    name: 'analytics',
    beforeCompress({ id }) {
      started.set(id, performance.now());
    },
    afterCompress(result, { id }) {
      const originalSize = result.sourceSize;
      const outputSize = result.outputSize;
      report({
        id,
        name: result.name,
        originalSize,
        outputSize,
        savedBytes: originalSize - outputSize,
        savedPercent: Math.round((1 - outputSize / originalSize) * 100),
        format: result.type,
        durationMs: performance.now() - (started.get(id) ?? performance.now())
      });
      started.delete(id);
    },
    onError(error, { id, file }) {
      report({
        id,
        name: file.name,
        originalSize: file.size,
        error: error instanceof Error ? error.message : String(error),
        durationMs: performance.now() - (started.get(id) ?? performance.now())
      });
      started.delete(id);
    }
  };
}

export function optionsPresetPlugin(preset: CompressOptions): LitePlugin {
  return {
    name: 'options-preset',
    beforeCompress({ options }) {
      return { ...preset, ...options, resize: { ...preset.resize, ...options.resize } };
    }
  };
}

export function createLitePlugin(plugin: LitePlugin): LitePlugin {
  return plugin;
}
