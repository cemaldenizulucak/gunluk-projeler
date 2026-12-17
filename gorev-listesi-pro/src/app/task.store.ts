import { computed, effect, inject } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals';
import {
  addEntity,
  removeEntity,
  setAllEntities,
  updateEntity,
  withEntities,
} from '@ngrx/signals/entities';
import { addDays } from './lib/dates';
import { countByView, filterTasks, sortTasks, tagCounts } from './lib/filter';
import { parseQuickAdd } from './lib/quick-add';
import { seedTasks } from './lib/seed';
import { Priority, SortKey, Task, View } from './lib/types';
import { toTask } from './lib/validate';
import { TASK_STORAGE, TODAY } from './storage';

export interface TaskState {
  view: View;
  query: string;
  priorityFilter: Priority | 'any';
  tagFilter: string | null;
  sort: SortKey;
  selectedId: string | null;
  /** Snapshot taken before the last change, for one-step undo. */
  lastChange: { label: string; tasks: Task[] } | null;
  /** Message for the polite live region (screen readers) and the toast. */
  announcement: string;
}

const initialState: TaskState = {
  view: 'inbox',
  query: '',
  priorityFilter: 'any',
  tagFilter: null,
  sort: 'smart',
  selectedId: null,
  lastChange: null,
  announcement: '',
};

let counter = 0;
const newId = () => `t-${Date.now().toString(36)}-${(counter++).toString(36)}`;

export const TaskStore = signalStore(
  { providedIn: 'root' },
  withEntities<Task>(),
  withState(initialState),
  withComputed((store, today = inject(TODAY)) => ({
    today: computed(() => today()),
    visible: computed(() =>
      sortTasks(
        filterTasks(
          store.entities(),
          {
            view: store.view(),
            query: store.query(),
            priority: store.priorityFilter(),
            tag: store.tagFilter(),
          },
          today(),
        ),
        store.sort(),
      ),
    ),
    counts: computed(() => countByView(store.entities(), today())),
    tags: computed(() => tagCounts(store.entities())),
    hasFilters: computed(
      () => !!store.query().trim() || store.priorityFilter() !== 'any' || store.tagFilter() !== null,
    ),
  })),
  withComputed((store) => ({
    selected: computed(() => store.visible().find((t) => t.id === store.selectedId()) ?? null),
    progress: computed(() => {
      const total = store.entities().length;
      const done = store.counts().done;
      return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
    }),
  })),
  withMethods((store) => {
    const snapshot = (label: string) =>
      patchState(store, { lastChange: { label, tasks: structuredClone(store.entities()) } });
    const announce = (announcement: string) => patchState(store, { announcement });
    const find = (id: string) => store.entityMap()[id];

    return {
      /** Quick add: "Title !high @tomorrow #tag". Returns the new task, or null for an empty title. */
      quickAdd(text: string): Task | null {
        const parsed = parseQuickAdd(text, store.today());
        if (!parsed.title) return null;
        const task: Task = {
          id: newId(),
          ...parsed,
          title: parsed.title.slice(0, 200),
          notes: '',
          done: false,
          createdAt: Date.now(),
          completedAt: null,
        };
        snapshot(`Added “${task.title}”`);
        patchState(store, addEntity(task), { selectedId: task.id });
        announce(`Added “${task.title}”.`);
        return task;
      },

      update(id: string, changes: Partial<Omit<Task, 'id'>>) {
        const t = find(id);
        if (!t) return;
        snapshot(`Edited “${t.title}”`);
        patchState(store, updateEntity({ id, changes }));
        announce(`Saved “${changes.title ?? t.title}”.`);
      },

      toggle(id: string) {
        const t = find(id);
        if (!t) return;
        snapshot(t.done ? 'Reopened' : 'Completed');
        const done = !t.done;
        const list = store.visible();
        const i = list.findIndex((x) => x.id === id);
        patchState(store, updateEntity({ id, changes: { done, completedAt: done ? Date.now() : null } }));
        // If the task left the current view, keep the cursor on its neighbour.
        if (store.selectedId() === id && !store.visible().some((x) => x.id === id)) {
          const next = list[i + 1] ?? list[i - 1] ?? null;
          patchState(store, { selectedId: next?.id ?? null });
        }
        announce(done ? `Completed “${t.title}”.` : `Reopened “${t.title}”.`);
      },

      setPriority(id: string, priority: Priority) {
        const t = find(id);
        if (!t || t.priority === priority) return;
        snapshot('Priority changed');
        patchState(store, updateEntity({ id, changes: { priority } }));
        announce(`Priority of “${t.title}” set to ${priority}.`);
      },

      setDueIn(id: string, days: number) {
        const t = find(id);
        if (!t) return;
        snapshot('Due date changed');
        const due = addDays(store.today(), days);
        patchState(store, updateEntity({ id, changes: { due } }));
        announce(`“${t.title}” is now due ${days === 0 ? 'today' : 'tomorrow'}.`);
      },

      remove(id: string) {
        const t = find(id);
        if (!t) return;
        // Keep the keyboard cursor on a neighbour so j/k keep working after a delete.
        const list = store.visible();
        const i = list.findIndex((x) => x.id === id);
        const next = list[i + 1] ?? list[i - 1] ?? null;
        snapshot(`Deleted “${t.title}”`);
        patchState(store, removeEntity(id), { selectedId: next?.id ?? null });
        announce(`Deleted “${t.title}”. Press Z to undo.`);
      },

      clearCompleted() {
        const done = store.entities().filter((t) => t.done);
        if (!done.length) return;
        snapshot(`Cleared ${done.length} completed`);
        patchState(store, setAllEntities(store.entities().filter((t) => !t.done)));
        announce(`Cleared ${done.length} completed task${done.length === 1 ? '' : 's'}. Press Z to undo.`);
      },

      undo() {
        const u = store.lastChange();
        if (!u) {
          announce('Nothing to undo.');
          return;
        }
        patchState(store, setAllEntities(u.tasks), { lastChange: null });
        announce(`Undone: ${u.label}.`);
      },

      replaceAll(tasks: Task[]) {
        snapshot('Import');
        patchState(store, setAllEntities(tasks.map(toTask)), { selectedId: null });
        announce(`Imported ${tasks.length} task${tasks.length === 1 ? '' : 's'}.`);
      },

      setView(view: View) {
        patchState(store, { view, selectedId: null });
      },
      setQuery(query: string) {
        patchState(store, { query });
      },
      setPriorityFilter(priorityFilter: Priority | 'any') {
        patchState(store, { priorityFilter });
      },
      setTagFilter(tagFilter: string | null) {
        patchState(store, { tagFilter });
      },
      setSort(sort: SortKey) {
        patchState(store, { sort });
      },
      clearFilters() {
        patchState(store, { query: '', priorityFilter: 'any', tagFilter: null });
      },
      select(id: string | null) {
        patchState(store, { selectedId: id });
      },
      /** Move the keyboard cursor; `to` is a delta (+1/-1) or 'first' / 'last'. */
      move(to: number | 'first' | 'last') {
        const list = store.visible();
        if (!list.length) return;
        const cur = list.findIndex((t) => t.id === store.selectedId());
        let i: number;
        if (to === 'first') i = 0;
        else if (to === 'last') i = list.length - 1;
        else if (cur === -1) i = to > 0 ? 0 : list.length - 1;
        else i = Math.min(list.length - 1, Math.max(0, cur + to));
        patchState(store, { selectedId: list[i].id });
      },
      announce,
    };
  }),
  withHooks({
    onInit(store, storage = inject(TASK_STORAGE)) {
      const saved = storage.load();
      let tasks: Task[];
      if (saved === null) tasks = seedTasks(store.today());
      else {
        // Drop anything corrupted instead of failing to start.
        tasks = saved.flatMap((x, i) => {
          try {
            return [toTask(x, i)];
          } catch {
            return [];
          }
        });
      }
      patchState(store, setAllEntities(tasks));
      // Persist on every change; the effect tracks the entity list signal.
      effect(() => storage.save(store.entities()));
    },
  }),
);

export type TaskStoreType = InstanceType<typeof TaskStore>;
