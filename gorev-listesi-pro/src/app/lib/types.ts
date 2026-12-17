export type Priority = 'high' | 'medium' | 'low' | 'none';

export const PRIORITIES: readonly Priority[] = ['high', 'medium', 'low', 'none'];

/** Lower rank = more important. Used for sorting. */
export const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2, none: 3 };

export const PRIORITY_LABEL: Record<Priority, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  none: 'No priority',
};

export interface Task {
  id: string;
  title: string;
  notes: string;
  priority: Priority;
  /** Local calendar date, YYYY-MM-DD, or null when there is no deadline. */
  due: string | null;
  tags: string[];
  done: boolean;
  createdAt: number;
  completedAt: number | null;
}

export type View = 'inbox' | 'today' | 'upcoming' | 'overdue' | 'done';

export const VIEWS: readonly { id: View; label: string }[] = [
  { id: 'inbox', label: 'All open' },
  { id: 'today', label: 'Today' },
  { id: 'upcoming', label: 'Next 7 days' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'done', label: 'Completed' },
];

export type SortKey = 'smart' | 'due' | 'priority' | 'created' | 'title';

export const SORTS: readonly { id: SortKey; label: string }[] = [
  { id: 'smart', label: 'Smart (due + priority)' },
  { id: 'due', label: 'Due date' },
  { id: 'priority', label: 'Priority' },
  { id: 'created', label: 'Newest first' },
  { id: 'title', label: 'Title A–Z' },
];
