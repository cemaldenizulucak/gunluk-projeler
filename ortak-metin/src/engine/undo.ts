import { keyOf, type CharNode, type Id, type Op, type TextDoc } from './doc';

interface Step {
  inserted: Id[];
  deleted: Id[];
}

const PAUSE = 900;

/** Undo for one person. It takes back that person's changes and leaves everyone else's alone. */
export class UndoStack {
  private done: Step[] = [];
  private undone: Step[] = [];
  private lastEdit = 0;
  /** An undone deletion brings characters back under new ids. Older steps still name the old ones. */
  private revived = new Map<string, Id>();
  private doc: TextDoc;

  constructor(doc: TextDoc) {
    this.doc = doc;
  }

  get canUndo() {
    return this.done.length > 0;
  }
  get canRedo() {
    return this.undone.length > 0;
  }

  record(ops: readonly Op[], time: number) {
    if (!ops.length) return;
    const step = toStep(ops);
    const previous = this.done.at(-1);
    if (previous && ops.length === 1 && time - this.lastEdit < PAUSE) {
      previous.inserted.push(...step.inserted);
      previous.deleted.push(...step.deleted);
    } else this.done.push(step);
    this.lastEdit = time;
    this.undone = [];
  }

  undo() {
    return this.move(this.done, this.undone);
  }
  redo() {
    return this.move(this.undone, this.done);
  }

  private move(from: Step[], to: Step[]): { ops: Op[]; last: Id | null } | null {
    this.lastEdit = 0;
    for (;;) {
      const step = from.pop();
      if (!step) return null;
      const ops: Op[] = this.doc.remove(
        step.inserted.map((id) => this.current(id)).filter((node) => !node.deletedBy.length),
      );
      const inserted = new Set(step.inserted.map(keyOf));
      const back = new Set(
        step.deleted
          // Typed and deleted within the same step: nothing to bring back.
          .filter((id) => !inserted.has(keyOf(id)))
          .map((id) => this.current(id))
          // Someone else deleted it too, so it stays deleted.
          .filter((node) => node.deletedBy.length && node.deletedBy.every((by) => by.site === this.doc.site)),
      );
      for (const node of back) {
        const [op] = this.doc.insertAfter(node, node.ch);
        this.revived.set(keyOf(node.id), op!.id);
        ops.push(op!);
      }
      if (!ops.length) continue;
      to.push(toStep(ops));
      const last = ops.at(-1)!;
      return { ops, last: last.k === 'i' ? last.id : last.target };
    }
  }

  private current(id: Id): CharNode {
    let next: Id | undefined = id;
    let latest = id;
    while ((next = this.revived.get(keyOf(latest)))) latest = next;
    return this.doc.find(latest)!;
  }
}

function toStep(ops: readonly Op[]): Step {
  const step: Step = { inserted: [], deleted: [] };
  for (const op of ops) {
    if (op.k === 'i') step.inserted.push(op.id);
    else step.deleted.push(op.target);
  }
  return step;
}
