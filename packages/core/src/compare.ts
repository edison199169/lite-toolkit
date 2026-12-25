/** Clamp a comparison slider position to 0..100. */
export function clampComparePosition(value: number): number {
  return Math.max(0, Math.min(100, value));
}

/** Convert pointer X relative to a compare surface into a percentage. */
export function pointerToComparePosition(clientX: number, rect: Pick<DOMRect, 'left' | 'width'>): number {
  if (!rect.width) return 50;
  return clampComparePosition(((clientX - rect.left) / rect.width) * 100);
}
