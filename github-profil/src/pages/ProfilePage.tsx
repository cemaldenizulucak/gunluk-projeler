import { useEffect, useMemo } from 'react';
import { useParams } from 'react-router';
import { ErrorState } from '../components/ErrorState';
import { LanguageChart } from '../components/LanguageChart';
import { ProfileCard } from '../components/ProfileCard';
import { RepoList } from '../components/RepoList';
import { BlockSkeleton, ProfileSkeleton } from '../components/Skeleton';
import { StatTiles } from '../components/StatTiles';
import { TopRepos } from '../components/TopRepos';
import { YearChart } from '../components/YearChart';
import { useRepos, useUser } from '../hooks/useProfile';
import { useRepoFilter } from '../hooks/useRepoFilter';
import { addRecent } from '../lib/recent';
import { totals } from '../lib/stats';

export function ProfilePage() {
  const { login = '' } = useParams();
  const user = useUser(login);
  const repos = useRepos(login, user.isSuccess);
  const [, updateFilter] = useRepoFilter();
  const sums = useMemo(() => totals(repos.data?.repos ?? []), [repos.data]);

  useEffect(() => {
    document.title = user.data ? `${user.data.name ?? user.data.login} (@${user.data.login}) · GitHub Profile Viewer` : 'GitHub Profile Viewer';
  }, [user.data]);

  useEffect(() => {
    if (user.data) addRecent(user.data.login);
  }, [user.data]);

  if (user.isPending) return <ProfileSkeleton />;
  if (user.isError) return <ErrorState error={user.error} login={login} onRetry={() => void user.refetch()} />;

  const pickLanguage = (language: string) => {
    updateFilter({ language });
    document.getElementById('repos-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
      <aside>
        <ProfileCard user={user.data} />
      </aside>
      <div className="min-w-0 space-y-6">
        {repos.isPending ? (
          <>
            <BlockSkeleton label="Loading repositories" h="h-24" />
            <BlockSkeleton label="Loading charts" />
          </>
        ) : repos.isError ? (
          <ErrorState error={repos.error} login={login} onRetry={() => void repos.refetch()} />
        ) : (
          <>
            <StatTiles totals={sums} publicRepos={user.data.public_repos} />
            <div className="grid gap-4 xl:grid-cols-2">
              <LanguageChart repos={repos.data.repos} onPick={pickLanguage} />
              <TopRepos repos={repos.data.repos} />
            </div>
            <YearChart repos={repos.data.repos} />
            <RepoList repos={repos.data.repos} truncated={repos.data.truncated} />
          </>
        )}
      </div>
    </div>
  );
}
