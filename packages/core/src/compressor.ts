import { decodeImage, encodeCanvas, isFormatSupported, resolveDimensions } from './canvas';
import { canPreserveOriginal, clamp, detectOutputFormat, replaceExtension } from './format';
import type { CompressOptions, CompressResult, EffectiveFormat } from './types';

const DEFAULT_TARGET_BYTES = 500 * 1024;

async function ensureFormat(format: EffectiveFormat, warnings: string[]): Promise<EffectiveFormat> {
  if (await isFormatSupported(format)) return format;
  if (format === 'image/avif') {
    warnings.push('当前浏览器不支持 AVIF 编码，已回退到 WebP');
    return 'image/webp';
  }
  if (format === 'image/webp') {
    warnings.push('当前浏览器不支持 WebP 编码，已回退到 JPEG');
    return 'image/jpeg';
  }
  return format;
}

/**
 * Compress one image entirely in the browser.
 *
 * target mode first searches quality, then dimensions if the target cannot be
 * reached. quality mode performs one canvas encode with the supplied quality.
 */
export async function compressImage(file: File | Blob, options: CompressOptions = {}): Promise<CompressResult> {
  const startedAt = Date.now();
  const warnings: string[] = [];
  const mode = options.mode ?? 'target';
  const requestedQuality = clamp(options.quality ?? 0.8, 0.05, 1);
  const targetBytes = Math.max(1024, options.targetBytes ?? DEFAULT_TARGET_BYTES);
  const iterations = clamp(options.iterations ?? 7, 3, 10);

  options.signal?.throwIfAborted();
  options.onProgress?.(0.04);

  const decoded = await decodeImage(file);
  try {
    options.signal?.throwIfAborted();
    options.onProgress?.(0.16);

    const sourceName = file instanceof File ? file.name : 'image';
    const sourceSize = file.size;
    const format = await ensureFormat(detectOutputFormat(file as File, options.format ?? 'auto'), warnings);
    const lossy = format !== 'image/png';
    const base = resolveDimensions(decoded.width, decoded.height, options.resize);

    const encodeAt = async (scale: number, quality?: number) => {
      const dims = resolveDimensions(decoded.width, decoded.height, options.resize, scale);
      options.signal?.throwIfAborted();
      const blob = await encodeCanvas(decoded.source, dims.width, dims.height, format, quality);
      return { blob, ...dims };
    };

    let output: { blob: Blob; width: number; height: number; scale: number; quality?: number };

    if (mode === 'quality') {
      output = await encodeAt(1, lossy ? requestedQuality : undefined);
      output.quality = lossy ? requestedQuality : undefined;
      options.onProgress?.(0.9);
    } else if (!lossy) {
      output = await encodeAt(1);
      if (output.blob.size > targetBytes) {
        warnings.push('PNG 为无损格式，无法通过画质逼近目标；已保留最高质量，可改用 WebP/JPEG 或开启尺寸限制');
      }
      options.onProgress?.(0.9);
    } else {
      const qualityCeiling = lossy ? Math.max(requestedQuality, 0.92) : undefined;
      let first = await encodeAt(1, qualityCeiling);
      options.onProgress?.(0.28);

      if (first.blob.size <= targetBytes || !lossy) {
        output = { ...first, quality: qualityCeiling };
      } else {
        let low = 0.04;
        let high = qualityCeiling ?? 0.92;
        let bestUnderTarget: typeof first | null = null;
        let smallest: typeof first = first;
        let bestQuality = high;

        for (let i = 0; i < iterations; i += 1) {
          const mid = (low + high) / 2;
          const candidate = await encodeAt(1, mid);
          options.onProgress?.(0.28 + ((i + 1) / iterations) * 0.42);
          if (candidate.blob.size < smallest.blob.size) smallest = candidate;

          if (candidate.blob.size <= targetBytes) {
            bestUnderTarget = candidate;
            bestQuality = mid;
            low = mid;
          } else {
            high = mid;
          }
        }

        if (bestUnderTarget) {
          output = { ...bestUnderTarget, quality: bestQuality };
        } else {
          // Some images still cannot hit the target at low quality. Downscale in
          // predictable steps rather than producing an ever-larger binary search.
          const scales = [0.86, 0.74, 0.62, 0.52, 0.42, 0.34];
          let dimensionResult: typeof first | null = null;
          for (let i = 0; i < scales.length; i += 1) {
            const candidate = await encodeAt(scales[i], 0.72);
            options.onProgress?.(0.72 + ((i + 1) / scales.length) * 0.18);
            if (candidate.blob.size < smallest.blob.size) smallest = candidate;
            if (candidate.blob.size <= targetBytes) {
              dimensionResult = candidate;
              break;
            }
          }
          output = dimensionResult ? { ...dimensionResult, quality: 0.72 } : { ...smallest, quality: bestQuality };
          if (!dimensionResult) warnings.push('已尽可能压缩，但仍高于目标体积');
        }
      }
    }

    if (
      canPreserveOriginal({
        sourceType: file.type,
        outputType: format,
        sourceWidth: decoded.width,
        sourceHeight: decoded.height,
        outputWidth: output.width,
        outputHeight: output.height,
        sourceSize,
        outputSize: output.blob.size
      })
    ) {
      warnings.push('重新编码没有减小体积，已自动保留原始文件');
      output = {
        blob: file,
        width: decoded.width,
        height: decoded.height,
        scale: 1,
        quality: undefined
      };
    }

    options.signal?.throwIfAborted();
    const name = file.type === format ? sourceName : replaceExtension(sourceName, format);
    const result: CompressResult = {
      blob: output.blob,
      url: URL.createObjectURL(output.blob),
      name,
      sourceName,
      sourceSize,
      outputSize: output.blob.size,
      sourceWidth: decoded.width,
      sourceHeight: decoded.height,
      width: output.width,
      height: output.height,
      type: format,
      quality: output.quality,
      scale: output.scale,
      warnings,
      targetReached: output.blob.size <= targetBytes
    };

    options.onProgress?.(1);
    if (Date.now() - startedAt > 1000) {
      // Timing is intentionally not exposed; hook authors can measure themselves.
    }
    return result;
  } finally {
    decoded.close?.();
  }
}

export function createImageFilter() {
  return (file: File): boolean => {
    if (file.type.startsWith('image/')) return true;
    return /\.(avif|webp|png|jpe?g|gif|bmp|svg)$/i.test(file.name);
  };
}
