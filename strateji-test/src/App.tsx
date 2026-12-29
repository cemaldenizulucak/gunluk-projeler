import { Header } from './components/Header';
import { Icon } from './components/Icon';
import { ResultPage } from './components/ResultPage';
import { RulesPanel } from './components/RulesPanel';
import { TunePage } from './components/TunePage';
import { StoreContext, useApp, type AppStore, type Page } from './state/store';

function Problem() {
  const problem = useApp((s) => s.problem);
  const open = useApp((s) => s.open);
  const dismiss = useApp((s) => s.dismiss);
  if (!problem) return null;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 bg-loss-soft px-4 py-2 text-sm">
      <p className="flex-1 basis-60">{problem.text}</p>
      {problem.retry && <button className="btn" onClick={() => void open(problem.retry!)}>Try again</button>}
      <button className="btn btn-quiet btn-icon" aria-label="Dismiss" onClick={dismiss}><Icon name="close" /></button>
    </div>
  );
}

const PAGES: [Page, string][] = [['rules', 'Rules'], ['result', 'Result'], ['tune', 'Tune']];

/** On a wide screen the rules stay next to the other pages. On a narrow one they are a page of their own. */
function Layout() {
  const page = useApp((s) => s.page);
  const show = useApp((s) => s.show);
  const loading = useApp((s) => s.loading !== null);
  return (
    <div className="flex h-full flex-col">
      <Header />
      <Problem />
      <div className="flex min-h-0 flex-1">
        <aside aria-label="Rules" className={`overflow-y-auto border-line lg:block lg:w-[22rem] lg:shrink-0 lg:border-r ${page === 'rules' ? 'mb-14 w-full lg:mb-0' : 'hidden'}`}><RulesPanel /></aside>
        {/* Without a width, not hidden, on the Rules page of a phone: the page buttons are inside. */}
        <main className={`flex min-w-0 flex-col lg:w-auto lg:flex-1 ${page === 'rules' ? 'w-0' : 'flex-1'}`}>
          <nav aria-label="Pages" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-page p-2 lg:static lg:border-t-0 lg:border-b lg:px-6">
            <div className="segments lg:w-fit">
              {PAGES.map(([id, label]) => (
                <button key={id} className={`flex-1 ${id === 'rules' ? 'lg:hidden' : ''}`} aria-pressed={page === id} onClick={() => show(id)}>{label}</button>
              ))}
            </div>
          </nav>
          <div className={`min-h-0 flex-1 overflow-y-auto pb-14 transition-opacity lg:block lg:pb-0 ${page === 'rules' ? 'hidden' : ''} ${loading ? 'opacity-50' : ''}`} aria-busy={loading}>
            <div hidden={page === 'tune'}><ResultPage /></div>
            <div hidden={page !== 'tune'}><TunePage /></div>
          </div>
        </main>
      </div>
    </div>
  );
}

export default function App({ store }: { store: AppStore }) {
  return <StoreContext value={store}><Layout /></StoreContext>;
}
