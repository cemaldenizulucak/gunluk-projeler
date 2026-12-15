import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { RecipeStore } from './recipe.store';

const THEME_KEY = 'tarif-defteri:theme';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <a
      href="#main"
      class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2"
      (click)="$event.preventDefault(); skip()"
      >Skip to content</a
    >
    <header
      class="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur print:hidden dark:border-slate-800 dark:bg-slate-900/90"
    >
      <div class="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-3">
        <a routerLink="/" class="mr-auto flex items-center gap-2 font-bold tracking-tight">
          <span
            aria-hidden="true"
            class="grid size-8 place-items-center rounded-lg bg-emerald-600 text-white"
            >RB</span
          >
          <span class="text-lg">Recipe Box</span>
        </a>
        <nav
          aria-label="Main"
          class="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
        >
          <a
            routerLink="/"
            routerLinkActive="tab-on"
            [routerLinkActiveOptions]="{ exact: true }"
            ariaCurrentWhenActive="page"
            class="tab"
            >Recipes</a
          >
          <a
            routerLink="/shopping"
            routerLinkActive="tab-on"
            ariaCurrentWhenActive="page"
            class="tab"
          >
            Shopping list
            @if (store.toBuy()) {
              <span
                class="ml-1 rounded-full bg-emerald-600 px-1.5 text-xs text-white"
                [attr.aria-label]="store.toBuy() + ' to buy'"
                >{{ store.toBuy() }}</span
              >
            }
          </a>
        </nav>
        <a routerLink="/new" class="btn btn-primary">+ New recipe</a>
        <button
          type="button"
          class="btn"
          (click)="toggleTheme()"
          [attr.aria-label]="dark() ? 'Switch to light theme' : 'Switch to dark theme'"
          [attr.aria-pressed]="dark()"
        >
          {{ dark() ? '☀' : '☾' }}
        </button>
      </div>
    </header>

    @if (store.warning(); as w) {
      <div
        role="alert"
        class="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900 dark:bg-amber-900/40 dark:text-amber-100"
      >
        {{ w }}
      </div>
    }

    <main id="main" tabindex="-1" class="mx-auto max-w-6xl px-4 py-6 outline-none">
      @if (store.status() === 'loading') {
        <p class="py-20 text-center text-slate-500" role="status">Opening your recipe box…</p>
      } @else {
        <router-outlet />
      }
    </main>

    <div
      aria-live="polite"
      class="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center px-4 print:hidden"
    >
      @if (store.toast(); as t) {
        <div
          class="pointer-events-auto flex items-center gap-3 rounded-xl bg-slate-900 px-4 py-2.5 text-sm text-white shadow-lg dark:bg-white dark:text-slate-900"
        >
          <span>{{ t.message }}</span>
          @if (t.undo) {
            <button
              type="button"
              class="font-semibold text-emerald-300 underline dark:text-emerald-700"
              (click)="t.undo()"
            >
              Undo
            </button>
          }
        </div>
      }
    </div>

    <footer class="mx-auto max-w-6xl px-4 pb-10 text-xs text-slate-500 print:hidden">
      Your recipes are saved in this browser (IndexedDB), no account needed ·
      <kbd class="kbd">/</kbd> search
    </footer>
  `,
})
export class App {
  protected readonly store = inject(RecipeStore);
  protected readonly dark = signal(document.documentElement.classList.contains('dark'));

  toggleTheme(): void {
    const next = !this.dark();
    this.dark.set(next);
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem(THEME_KEY, next ? 'dark' : 'light');
    } catch {
      /* private mode: theme just isn't remembered */
    }
  }

  skip(): void {
    document.getElementById('main')?.focus();
  }
}
