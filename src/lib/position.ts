/** Next manual-ordering position: append after the current maximum. */
export function nextPosition(currentMax: number | null): number {
  return (currentMax ?? 0) + 1;
}
