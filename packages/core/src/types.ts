export type OutputFormat =
  | 'auto'
  | 'original'
  | 'image/jpeg'
  | 'image/webp'
  | 'image/png'
  | 'image/avif';

export type EffectiveFormat = Exclude<OutputFormat, 'auto' | 'original'>;

export type CompressMode = 'target' | 'quality';

export interface ResizeOptions {
  /** Scale until width <= maxWidth. */
  maxWidth?: number;
  /** Scale until height <= maxHeight. */
  maxHeight?: number;
  /** Scale until the longest edge <= maxEdge. 0 means no limit. */
  maxEdge?: number;
}

export interface CompressOptions {
  /** target: optimize quality/size; quality: use quality directly. */
  mode?: CompressMode;
  /** 0..1, used in quality mode and as the initial ceiling in target mode. */
  quality?: number;
  /** Target output size in bytes. */
  targetBytes?: number;
  format?: OutputFormat;
  resize?: ResizeOptions;
  /** Binary-search rounds for target-size mode. */
  iterations?: number;
  signal?: AbortSignal;
  /** Called with approximate 0..1 progress for one image. */
  onProgress?: (progress: number) => void;
}

export interface CompressResult {
  blob: Blob;
  url: string;
  name: string;
  sourceName: string;
  sourceSize: number;
  outputSize: number;
  sourceWidth: number;
  sourceHeight: number;
  width: number;
  height: number;
  type: EffectiveFormat;
  quality?: number;
  scale: number;
  warnings: string[];
  targetReached: boolean;
}

export type JobStatus = 'queued' | 'processing' | 'done' | 'error' | 'canceled';

export interface ImageJob {
  id: string;
  file: File;
  name: string;
  originalSize: number;
  previewUrl: string;
  status: JobStatus;
  progress: number;
  result?: CompressResult;
  error?: string;
  createdAt: number;
}

export interface BatchOptions extends CompressOptions {
  concurrency?: number;
  onJobUpdate?: (job: ImageJob) => void;
}

export interface ZipEntry {
  name: string;
  blob: Blob;
}
