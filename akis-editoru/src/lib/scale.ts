/** Round tick values that cover the range. Zero is always included, because bars start there. */
export function ticks(min: number, max: number, wanted = 3): number[] {
  const low = Math.min(0, min);
  const high = Math.max(0, max);
  if (low === high) return [0, 1];
  const rough = (high - low) / wanted;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((candidate) => candidate >= rough * 0.999) ?? rough;
  const first = Math.floor(low / step + 1e-9);
  const last = Math.ceil(high / step - 1e-9);
  return Array.from({ length: last - first + 1 }, (_, index) => Number(((first + index) * step).toPrecision(12)));
}

/** Slider position (0 to 1) to a value on the step grid, inside the limits. */
export function sliderValue(share: number, min: number, max: number, step: number): number {
  if (!(max > min) || share <= 0) return min;
  if (share >= 1) return max;
  const size = step > 0 ? step : (max - min) / 100;
  const raw = min + Math.round((share * (max - min)) / size) * size;
  return Number(Math.min(max, raw).toPrecision(10));
}
