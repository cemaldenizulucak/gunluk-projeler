import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { createHashRouter, Outlet, RouterProvider, useNavigation, useParams, type RouteObject } from 'react-router';
import { Header } from './components/Header';
import { ProfileSkeleton } from './components/Skeleton';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';

function Layout() {
  const { login } = useParams();
  const loading = useNavigation().state === 'loading';
  return (
    <div className="flex min-h-dvh flex-col">
      {loading && <div role="progressbar" aria-label="Loading page" className="fixed inset-x-0 top-0 z-30 h-0.5 animate-pulse bg-indigo-500" />}
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-20 focus:rounded focus:bg-white focus:px-3 focus:py-1 focus:shadow" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>
        Skip to content
      </a>
      <Header login={login} />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 outline-none">
        <Outlet />
      </main>
      <footer className="py-6 text-center text-xs text-slate-500">
        Data from the public GitHub REST API · Built by Cemal Deniz Ulucak
      </footer>
    </div>
  );
}

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { path: '/', element: <HomePage /> },
      {
        path: '/u/:login',
        // The profile page carries the charting library: load it only when a profile is opened.
        lazy: () => import('./pages/ProfilePage').then((m) => ({ Component: m.ProfilePage })),
        HydrateFallback: ProfileSkeleton,
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export function makeQueryClient() {
  // Profiles change slowly and the API quota is small: keep results fresh for 5 minutes.
  return new QueryClient({ defaultOptions: { queries: { staleTime: 5 * 60_000, gcTime: 30 * 60_000, refetchOnWindowFocus: false } } });
}

export default function App() {
  // Hash routing so deep links (/#/u/name) survive a refresh on GitHub Pages.
  const [router] = useState(() => createHashRouter(routes));
  const [client] = useState(makeQueryClient);
  return (
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
