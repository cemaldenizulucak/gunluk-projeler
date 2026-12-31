import type { Bus, Message, OpenBus } from '../net/bus';

/** Like BroadcastChannel, but messages wait until flush() is called. */
export function memoryNetwork() {
  const ends = new Set<{ handler: (message: Message) => void }>();
  let queue: { to: { handler: (message: Message) => void }; message: Message }[] = [];
  const openBus: OpenBus = (): Bus => {
    const end = { handler: (_: Message) => {} };
    ends.add(end);
    return {
      send: (message) => {
        const copy = structuredClone(message);
        for (const to of ends) if (to !== end) queue.push({ to, message: copy });
      },
      listen: (handler) => (end.handler = handler),
      close: () => ends.delete(end),
    };
  };
  const flush = () => {
    for (let rounds = 0; queue.length; rounds++) {
      if (rounds > 200) throw new Error('The peers never stop talking');
      const batch = queue;
      queue = [];
      for (const { to, message } of batch) if (ends.has(to)) to.handler(message);
    }
  };
  return { openBus, flush };
}
