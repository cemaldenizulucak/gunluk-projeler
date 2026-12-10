import { useRateLimit } from '../hooks/useRateLimit';
import { relativeTime } from '../lib/format';

export function RateLimitBadge() {
  const rl = useRateLimit();
  if (!rl) return null;
  const low = rl.remaining <= 5;
  return (
    <span
      className={`pill tabular hidden md:inline ${low ? 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200' : ''}`}
      title={`GitHub API quota resets ${relativeTime(rl.resetAt)}`}
    >
      API {rl.remaining}/{rl.limit}
    </span>
  );
}
