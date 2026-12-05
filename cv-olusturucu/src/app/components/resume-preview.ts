import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, signal } from '@angular/core';
import { Resume, Settings, dateRange, splitBullets, toHref } from '../lib/resume';

/**
 * The printable "paper". Always light (a resume is printed on white paper),
 * three layouts switched with @switch, accent colour passed as a CSS variable.
 */
@Component({
  selector: 'app-resume-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <article
      id="paper"
      class="paper"
      [style.--accent]="settings().accent"
      [attr.data-template]="settings().template"
      [style.zoom]="scale()"
      aria-label="Resume preview"
    >
      @if (isEmpty()) {
        <div class="grid min-h-[60vh] place-items-center p-10 text-center text-slate-400" data-testid="paper-empty">
          <div>
            <p class="text-lg font-semibold text-slate-500">Your resume will appear here</p>
            <p class="mt-1 text-sm">Start with your name on the left, or import a saved JSON file.</p>
          </div>
        </div>
      } @else {
        @switch (settings().template) {
          @case ('modern') {
            <div class="grid min-h-[inherit] grid-cols-[34%_1fr]">
              <aside class="space-y-5 bg-(--accent)/8 p-6 print:bg-(--accent)/8">
                <div>
                  <h1 class="text-[22px] leading-tight font-bold text-(--accent)">{{ r().name }}</h1>
                  @if (r().title) {
                    <p class="mt-1 text-[13px] font-medium text-slate-600">{{ r().title }}</p>
                  }
                </div>
                <ng-container *ngTemplateOutlet="contact" />
                @if (r().skills.length) {
                  <section>
                    <h2 class="h2">Skills</h2>
                    <ul class="flex flex-wrap gap-1.5">
                      @for (s of r().skills; track s) {
                        <li class="rounded bg-white px-1.5 py-0.5 text-[11px] text-slate-700 ring-1 ring-(--accent)/25">{{ s }}</li>
                      }
                    </ul>
                  </section>
                }
                @if (r().languages.length) {
                  <section>
                    <h2 class="h2">Languages</h2>
                    <ul class="space-y-0.5 text-[12px]">
                      @for (l of r().languages; track l) {
                        <li>{{ l }}</li>
                      }
                    </ul>
                  </section>
                }
                @if (education().length) {
                  <section>
                    <h2 class="h2">Education</h2>
                    <ng-container *ngTemplateOutlet="edu" />
                  </section>
                }
              </aside>
              <div class="space-y-5 p-6">
                @if (r().summary) {
                  <section>
                    <h2 class="h2">Profile</h2>
                    <p class="text-[12.5px] leading-relaxed">{{ r().summary }}</p>
                  </section>
                }
                @if (experience().length) {
                  <section>
                    <h2 class="h2">Experience</h2>
                    <ng-container *ngTemplateOutlet="exp" />
                  </section>
                }
              </div>
            </div>
          }
          @case ('compact') {
            <div class="space-y-3.5 p-7">
              <header class="flex flex-wrap items-end justify-between gap-2 border-b-2 border-(--accent) pb-2">
                <div>
                  <h1 class="text-[22px] leading-tight font-bold">{{ r().name }}</h1>
                  @if (r().title) {
                    <p class="text-[13px] font-medium text-(--accent)">{{ r().title }}</p>
                  }
                </div>
                <p class="text-right text-[11px] leading-snug text-slate-600">
                  @for (item of contactItems(); track item.text; let last = $last) {
                    @if (item.href) {
                      <a [href]="item.href" class="hover:underline">{{ item.text }}</a>
                    } @else {
                      <span>{{ item.text }}</span>
                    }
                    @if (!last) {
                      <span class="px-1 text-slate-300">|</span>
                    }
                  }
                </p>
              </header>
              @if (r().summary) {
                <p class="text-[12px] leading-snug">{{ r().summary }}</p>
              }
              @if (experience().length) {
                <section>
                  <h2 class="h2">Experience</h2>
                  <ng-container *ngTemplateOutlet="exp; context: { $implicit: true }" />
                </section>
              }
              <div class="grid grid-cols-2 gap-5">
                @if (education().length) {
                  <section>
                    <h2 class="h2">Education</h2>
                    <ng-container *ngTemplateOutlet="edu" />
                  </section>
                }
                <section>
                  @if (r().skills.length) {
                    <h2 class="h2">Skills</h2>
                    <p class="text-[12px]">{{ r().skills.join(' · ') }}</p>
                  }
                  @if (r().languages.length) {
                    <h2 class="h2 mt-3">Languages</h2>
                    <p class="text-[12px]">{{ r().languages.join(' · ') }}</p>
                  }
                </section>
              </div>
            </div>
          }
          @default {
            <div class="space-y-5 px-10 py-9">
              <header class="text-center">
                <h1 class="text-[26px] font-bold tracking-tight">{{ r().name }}</h1>
                @if (r().title) {
                  <p class="mt-0.5 text-[14px] font-medium text-(--accent)">{{ r().title }}</p>
                }
                <p class="mt-2 text-[11.5px] text-slate-600">
                  @for (item of contactItems(); track item.text; let last = $last) {
                    @if (item.href) {
                      <a [href]="item.href" class="hover:underline">{{ item.text }}</a>
                    } @else {
                      <span>{{ item.text }}</span>
                    }
                    @if (!last) {
                      <span class="px-1.5 text-slate-300">•</span>
                    }
                  }
                </p>
              </header>
              @if (r().summary) {
                <section>
                  <h2 class="h2 rule">Summary</h2>
                  <p class="text-[12.5px] leading-relaxed">{{ r().summary }}</p>
                </section>
              }
              @if (experience().length) {
                <section>
                  <h2 class="h2 rule">Experience</h2>
                  <ng-container *ngTemplateOutlet="exp" />
                </section>
              }
              @if (education().length) {
                <section>
                  <h2 class="h2 rule">Education</h2>
                  <ng-container *ngTemplateOutlet="edu" />
                </section>
              }
              @if (r().skills.length || r().languages.length) {
                <section>
                  <h2 class="h2 rule">Skills</h2>
                  <p class="text-[12.5px]">{{ r().skills.join(', ') }}</p>
                  @if (r().languages.length) {
                    <p class="mt-1 text-[12.5px]"><span class="font-semibold">Languages:</span> {{ r().languages.join(', ') }}</p>
                  }
                </section>
              }
            </div>
          }
        }
      }
    </article>

    <ng-template #contact>
      <ul class="space-y-1 text-[12px] break-words text-slate-700">
        @for (item of contactItems(); track item.text) {
          <li>
            @if (item.href) {
              <a [href]="item.href" class="hover:underline">{{ item.text }}</a>
            } @else {
              {{ item.text }}
            }
          </li>
        }
      </ul>
    </ng-template>

    <ng-template #exp let-dense>
      <div [class]="dense ? 'space-y-2.5' : 'space-y-4'">
        @for (e of experience(); track $index) {
          <div class="break-inside-avoid" data-testid="paper-exp">
            <div class="flex flex-wrap items-baseline justify-between gap-x-3">
              <h3 class="text-[13.5px] font-semibold">
                {{ e.role }}@if (e.company) {<span class="font-normal text-slate-600"> · {{ e.company }}</span>}
              </h3>
              <span class="text-[11px] whitespace-nowrap text-slate-500 tabular-nums">{{ e.dates }}{{ e.location ? ' · ' + e.location : '' }}</span>
            </div>
            @if (e.bullets.length) {
              <ul class="mt-1 list-disc space-y-0.5 pl-4 text-[12px] leading-snug marker:text-(--accent)">
                @for (b of e.bullets; track $index) {
                  <li>{{ b }}</li>
                }
              </ul>
            }
          </div>
        }
      </div>
    </ng-template>

    <ng-template #edu>
      <div class="space-y-2.5">
        @for (e of education(); track $index) {
          <div class="break-inside-avoid text-[12px]">
            <p class="font-semibold">{{ e.degree || e.school }}</p>
            @if (e.degree && e.school) {
              <p class="text-slate-600">{{ e.school }}</p>
            }
            @if (e.dates) {
              <p class="text-[11px] text-slate-500 tabular-nums">{{ e.dates }}</p>
            }
            @if (e.note) {
              <p class="text-[11px] text-slate-500 italic">{{ e.note }}</p>
            }
          </div>
        }
      </div>
    </ng-template>
  `,
  imports: [NgTemplateOutlet],
})
export class ResumePreview {
  readonly resume = input.required<Resume>();
  readonly settings = input.required<Settings>();

  readonly r = this.resume;
  /** Fits the 210 mm page into narrow screens (CSS zoom keeps text crisp and print unaffected). */
  readonly scale = signal(1);

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return;
      const A4_PX = 794; // 210 mm at 96 dpi
      const ro = new ResizeObserver(([entry]) => this.scale.set(Math.min(1, entry.contentRect.width / A4_PX)));
      ro.observe(host);
      destroyRef.onDestroy(() => ro.disconnect());
    });
  }

  readonly isEmpty = computed(() => {
    const r = this.r();
    return !r.name.trim() && !r.title.trim() && !r.summary.trim() && !r.experience.length && !r.education.length && !r.skills.length;
  });

  readonly contactItems = computed(() => {
    const r = this.r();
    return [
      { text: r.email.trim(), href: r.email.trim() ? `mailto:${r.email.trim()}` : '' },
      { text: r.phone.trim(), href: '' },
      { text: r.location.trim(), href: '' },
      { text: r.website.trim().replace(/^https?:\/\//i, ''), href: toHref(r.website) },
    ].filter((x) => x.text);
  });

  /** Entries with no content are hidden from the paper but stay in the form. */
  readonly experience = computed(() =>
    this.r()
      .experience.filter((e) => e.role.trim() || e.company.trim() || e.bullets.trim())
      .map((e) => ({ ...e, dates: dateRange(e.start, e.end, e.current), bullets: splitBullets(e.bullets) })),
  );

  readonly education = computed(() =>
    this.r()
      .education.filter((e) => e.degree.trim() || e.school.trim())
      .map((e) => ({ ...e, dates: dateRange(e.start, e.end) })),
  );
}

