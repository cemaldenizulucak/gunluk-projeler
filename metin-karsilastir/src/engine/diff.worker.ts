import { diffLines, type Options } from './diff';
import { splitLines } from './text';

export interface Request {
  a: string;
  b: string;
  options: Options;
}

self.onmessage = ({ data }: MessageEvent<Request>) => {
  self.postMessage(diffLines(splitLines(data.a), splitLines(data.b), data.options));
};
