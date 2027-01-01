import { Job, plan, Progress, Result } from './engine/plan';

export type Message = Progress & { result?: Result };

addEventListener('message', ({ data }: MessageEvent<Job>) => {
  let last = 0;
  const result = plan(data, (p) => {
    // Better plans come by the hundred; the screen needs a few of them.
    const now = performance.now();
    if (p.assign && now - last < 60) return;
    last = now;
    postMessage(p satisfies Message);
  });
  postMessage({ result } satisfies Message);
});
