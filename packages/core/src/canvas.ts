import type { EffectiveFormat, ResizeOptions } from './types';

export interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  close?: () => void;
}

export async function decodeImage(file: File | Blob): Promise<DecodedImage> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      close: () => bitmap.close()
    };
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('图片解码失败'));
        img.src = url;
      });
      return { source: image, width: image.naturalWidth, height: image.naturalHeight };
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

export function resolveDimensions(
  sourceWidth: number,
  sourceHeight: number,
  resize: ResizeOptions = {},
  extraScale = 1
): { width: number; height: number; scale: number } {
  let scale = 1;
  const limits: number[] = [];
  if (resize.maxEdge && resize.maxEdge > 0) limits.push(resize.maxEdge / Math.max(sourceWidth, sourceHeight));
  if (resize.maxWidth && resize.maxWidth > 0) limits.push(resize.maxWidth / sourceWidth);
  if (resize.maxHeight && resize.maxHeight > 0) limits.push(resize.maxHeight / sourceHeight);
  if (limits.length) scale = Math.min(1, ...limits);
  scale *= Math.min(1, extraScale);

  return {
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
    scale
  };
}

export function encodeCanvas(
  source: CanvasImageSource,
  width: number,
  height: number,
  type: EffectiveFormat,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { alpha: type === 'image/png' || type === 'image/webp' || type === 'image/avif' });
    if (!context) {
      reject(new Error('当前浏览器不支持 Canvas 2D'));
      return;
    }
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    if (type === 'image/jpeg') {
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, width, height);
    }
    context.drawImage(source, 0, 0, width, height);
    canvas.toBlob(
      blob => {
        if (blob) resolve(blob);
        else reject(new Error(`${type} 编码失败，浏览器可能不支持该格式`));
      },
      type,
      quality
    );
  });
}

const supportCache = new Map<EffectiveFormat, boolean>();

export async function isFormatSupported(format: EffectiveFormat): Promise<boolean> {
  const cached = supportCache.get(format);
  if (cached !== undefined) return cached;
  const supported = await new Promise<boolean>(resolve => {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 2;
    const dataUrl = canvas.toDataURL(format, 0.8);
    resolve(dataUrl.startsWith(format));
  });
  supportCache.set(format, supported);
  return supported;
}
