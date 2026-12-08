/** 12 → "12", 12.4142 → "12.41". */
export function formatCost(cost: number): string {
  return Number.isInteger(cost) ? String(cost) : cost.toFixed(2);
}

export function formatMs(ms: number): string {
  if (ms < 1) return '< 1 ms';
  return `${ms < 10 ? ms.toFixed(1) : Math.round(ms)} ms`;
}
