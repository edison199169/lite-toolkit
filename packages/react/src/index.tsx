import { useEffect, useRef } from 'react';
import { createStudio } from 'lite-toolkit-studio';
import type { StudioInstance, StudioOptions } from 'lite-toolkit-studio';

export interface LiteStudioReactProps extends StudioOptions {
  className?: string;
  onReady?: (studio: StudioInstance) => void;
}

export function LiteStudio({ className, onReady, ...options }: LiteStudioReactProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const studioRef = useRef<StudioInstance | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    if (!hostRef.current) return undefined;
    const studio = createStudio(hostRef.current, optionsRef.current);
    studioRef.current = studio;
    onReady?.(studio);
    return () => {
      studio.destroy();
      studioRef.current = null;
    };
    // Studio owns state; options are read at mount. Use the ref/instance API for changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={hostRef} className={className} style={{ minHeight: '100vh' }} />;
}

export { useImageCompressor } from './useImageCompressor';
export * from 'lite-toolkit-studio';
