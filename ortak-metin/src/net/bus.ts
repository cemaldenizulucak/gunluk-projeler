import type { Packed } from '../engine/codec';
import type { Id, Seen } from '../engine/doc';

interface Envelope {
  site: string;
  /** Which document this is about. null: a guest that has not met the main window yet. */
  docId: string | null;
  owner: boolean;
}
export type Message = Envelope &
  (
    | { t: 'hello'; seen: Seen }
    | { t: 'ops'; seen: Seen; ops: Packed[]; sync: boolean }
    | { t: 'caret'; at: Id | null }
    | { t: 'bye' }
  );

export interface Bus {
  send(message: Message): void;
  listen(handler: (message: Message) => void): void;
  close(): void;
}
export type OpenBus = () => Bus;

/** Reaches the other pane and other browser windows in exactly the same way. */
export const openBrowserBus: OpenBus = () => {
  const channel = new BroadcastChannel('meanwhile');
  return {
    send: (message) => channel.postMessage(message),
    listen: (handler) => (channel.onmessage = (event: MessageEvent<Message>) => handler(event.data)),
    close: () => channel.close(),
  };
};
