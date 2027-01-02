import { z } from 'zod';
import { circuitOf, dropLooseWires, isGate, KINDS, LIMITS, MAIN, partsInside, type Design } from '../engine/circuit';
import { compile, TooLargeError } from '../engine/netlist';

const coordinate = z.number().min(-100_000).max(100_000);
const pin = z.object({ node: z.string().max(60), port: z.string().max(60) });
const node = z.object({
  id: z
    .string()
    .min(1)
    .max(60)
    .regex(/^[\w-]+$/),
  kind: z.enum(KINDS),
  x: coordinate,
  y: coordinate,
  name: z.string().max(40).optional(),
  inputs: z.number().int().min(2).max(LIMITS.inputs).optional(),
  delay: z.number().int().min(1).max(LIMITS.delay).optional(),
  on: z.boolean().optional(),
  half: z.number().int().min(1).max(LIMITS.half).optional(),
  part: z.string().max(60).optional(),
});
const circuit = z.object({
  id: z.string().min(1).max(60),
  name: z.string().max(60),
  nodes: z.array(node).max(LIMITS.nodes),
  wires: z.array(z.object({ from: pin, to: pin })).max(LIMITS.nodes * 4),
});
const file = z.object({ app: z.literal('latchwork'), version: z.literal(1), circuits: z.array(circuit).min(1).max(100) });

export class FileError extends Error {}

/** Reads a design from outside. Anything that could break the simulator is refused here. */
export function parseDesign(text: string): Design {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new FileError('This file is not JSON.');
  }
  const result = file.safeParse(json);
  if (!result.success) throw new FileError('This is not a Latchwork circuit, or it is damaged.');
  const circuits = Object.fromEntries(result.data.circuits.map((entry) => [entry.id, entry]));
  const design: Design = { circuits };
  if (!Object.hasOwn(circuits, MAIN)) throw new FileError('This file has no main circuit.');
  for (const { nodes, wires } of result.data.circuits) {
    if (new Set(nodes.map(({ id }) => id)).size < nodes.length || new Set(wires.map(({ to }) => `${to.node}:${to.port}`)).size < wires.length)
      throw new FileError('This circuit has the same item twice.');
    for (const { kind, part } of nodes) if (kind === 'part' ? !part || part === MAIN || !Object.hasOwn(circuits, part) : part !== undefined) throw new FileError('A part is missing from this file.');
  }
  for (const id of Object.keys(circuits))
    for (const inner of circuitOf(design, id).nodes) if (inner.part && partsInside(design, inner.part).has(id)) throw new FileError('A part in this file contains itself.');
  if (flatSize(design, MAIN) > LIMITS.flat) throw new FileError('This design is too large.');
  try {
    compile(design, MAIN);
  } catch (error) {
    if (error instanceof TooLargeError) throw new FileError(error.message);
    throw error;
  }
  return dropLooseWires(design);
}

/** Nodes after opening every part. Counted without opening them, because a small file can describe billions. */
export function flatSize(design: Design, id: string, known = new Map<string, number>()): number {
  const seen = known.get(id);
  if (seen !== undefined) return seen;
  const size = circuitOf(design, id).nodes.reduce((sum, inner) => sum + (inner.part ? 1 + flatSize(design, inner.part, known) : isGate(inner.kind) ? 1 : 0), 0);
  known.set(id, size);
  return size;
}

/** Only circuits that are used go into the file. */
export function formatDesign(design: Design, space?: number): string {
  const circuits = [...partsInside(design, MAIN)].map((id) => circuitOf(design, id));
  return JSON.stringify({ app: 'latchwork', version: 1, circuits }, null, space);
}

/** The design in the address, so a link needs no server. The part after "#" is never sent anywhere. */
export async function toLink(design: Design, base: string): Promise<string> {
  const packed = await pipe(new TextEncoder().encode(formatDesign(design)), new CompressionStream('deflate-raw'));
  return `${base}#c=${btoa(Array.from(packed, (byte) => String.fromCharCode(byte)).join(''))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')}`;
}

export async function fromLink(hash: string): Promise<Design | null> {
  const packed = /^#c=([\w-]+)$/.exec(hash)?.[1];
  if (!packed) return null;
  let text: string;
  try {
    const bytes = Uint8Array.from(atob(packed.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0));
    text = new TextDecoder().decode(await pipe(bytes, new DecompressionStream('deflate-raw'), 2_000_000));
  } catch {
    throw new FileError('This link is incomplete, so the circuit could not be opened.');
  }
  return parseDesign(text);
}

async function pipe(bytes: Uint8Array<ArrayBuffer>, through: CompressionStream | DecompressionStream, limit = Infinity): Promise<Uint8Array> {
  const reader = new Response(bytes).body!.pipeThrough(through).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (let next = await reader.read(); !next.done; next = await reader.read()) {
    size += next.value.length;
    if (size > limit) {
      await reader.cancel();
      throw new Error('Too much data');
    }
    chunks.push(next.value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.length;
  }
  return all;
}
