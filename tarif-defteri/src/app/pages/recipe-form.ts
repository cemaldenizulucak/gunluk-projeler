import { Component, ElementRef, OnInit, inject, input, signal } from '@angular/core';
import {
  AbstractControl,
  FormArray,
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { formatAmount, parseIngredient } from '../lib/quantity';
import { Ingredient, RecipeDraft } from '../lib/types';
import { RecipeStore } from '../recipe.store';
import { NotFoundPage } from './not-found';

/** A list needs at least one line with text in it. */
function atLeastOne(ctrl: AbstractControl): ValidationErrors | null {
  const values = (ctrl as FormArray<FormControl<string>>).value;
  return values.some((v) => v.trim()) ? null : { empty: true };
}

@Component({
  selector: 'app-recipe-form',
  imports: [ReactiveFormsModule, RouterLink, NotFoundPage],
  template: `
    @if (missing()) {
      <app-not-found what="recipe" />
    } @else {
      <form [formGroup]="form" (ngSubmit)="submit()" class="mx-auto max-w-3xl space-y-5" novalidate>
        <div class="flex flex-wrap items-center gap-2">
          <h1 class="mr-auto text-2xl font-bold tracking-tight">
            {{ id() ? 'Edit recipe' : 'New recipe' }}
          </h1>
          <a [routerLink]="id() ? ['/recipe', id()] : ['/']" class="btn">Cancel</a>
          <button type="submit" class="btn btn-primary">Save recipe</button>
        </div>

        <section class="card grid gap-4 sm:grid-cols-2">
          <label class="block sm:col-span-2">
            <span class="text-sm font-medium">Title</span>
            <input
              formControlName="title"
              class="field mt-1 w-full"
              [attr.aria-invalid]="bad('title')"
              aria-describedby="title-err"
            />
            @if (bad('title')) {
              <p id="title-err" class="error">Give the recipe a title (80 characters max).</p>
            }
          </label>
          <label class="block sm:col-span-2">
            <span class="text-sm font-medium">Short description</span>
            <textarea formControlName="description" rows="2" class="field mt-1 w-full"></textarea>
          </label>
          <label class="block">
            <span class="text-sm font-medium">Servings</span>
            <input
              type="number"
              formControlName="servings"
              min="1"
              max="99"
              class="field mt-1 w-full"
              [attr.aria-invalid]="bad('servings')"
              aria-describedby="servings-err"
            />
            @if (bad('servings')) {
              <p id="servings-err" class="error">Between 1 and 99.</p>
            }
          </label>
          <label class="block">
            <span class="text-sm font-medium">Total time (minutes)</span>
            <input
              type="number"
              formControlName="minutes"
              min="0"
              max="1440"
              class="field mt-1 w-full"
              [attr.aria-invalid]="bad('minutes')"
              aria-describedby="minutes-err"
            />
            @if (bad('minutes')) {
              <p id="minutes-err" class="error">Between 0 and 1440.</p>
            }
          </label>
          <label class="block sm:col-span-2">
            <span class="text-sm font-medium">Tags</span>
            <input
              formControlName="tags"
              class="field mt-1 w-full"
              placeholder="dinner, vegetarian, quick"
            />
            <span class="mt-1 block text-xs text-slate-500">Separate with commas.</span>
          </label>
        </section>

        <section class="card" aria-labelledby="ing-h">
          <h2 id="ing-h" class="card-title">Ingredients</h2>
          <p class="mb-3 text-xs text-slate-500">
            One per line, amount first: <em>1 1/2 cups flour</em>, <em>200 g sugar</em>,
            <em>2 eggs</em>. Enter adds a line; pasting a list splits it.
          </p>
          <ol formArrayName="ingredients" class="space-y-2">
            @for (c of ingredients.controls; track c; let i = $index, last = $last) {
              <li class="flex flex-wrap items-center gap-2">
                <input
                  [formControlName]="i"
                  class="field min-w-0 flex-1"
                  data-ing
                  [attr.aria-label]="'Ingredient ' + (i + 1)"
                  (keydown.enter)="$event.preventDefault(); insertIngredient(i + 1)"
                  (paste)="pasteLines($event, i)"
                />
                <span
                  class="w-full text-xs text-slate-500 sm:order-last sm:pl-1"
                  aria-hidden="true"
                  >{{ preview(c.value) }}</span
                >
                <span class="flex gap-1">
                  <button
                    type="button"
                    class="btn px-2"
                    (click)="move(ingredients, i, -1)"
                    [disabled]="i === 0"
                    [attr.aria-label]="'Move ingredient ' + (i + 1) + ' up'"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    class="btn px-2"
                    (click)="move(ingredients, i, 1)"
                    [disabled]="last"
                    [attr.aria-label]="'Move ingredient ' + (i + 1) + ' down'"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    class="btn btn-danger px-2"
                    (click)="removeAt(ingredients, i)"
                    [attr.aria-label]="'Remove ingredient ' + (i + 1)"
                  >
                    ×
                  </button>
                </span>
              </li>
            }
          </ol>
          @if (submitted() && ingredients.invalid) {
            <p class="error" role="alert">Add at least one ingredient.</p>
          }
          <button type="button" class="btn mt-3" (click)="insertIngredient(ingredients.length)">
            + Ingredient
          </button>
        </section>

        <section class="card" aria-labelledby="steps-h">
          <h2 id="steps-h" class="card-title">Method</h2>
          <ol formArrayName="steps" class="space-y-2">
            @for (c of steps.controls; track c; let i = $index, last = $last) {
              <li class="flex items-start gap-2">
                <span class="mt-2 w-5 text-right text-sm text-slate-500">{{ i + 1 }}.</span>
                <textarea
                  [formControlName]="i"
                  rows="2"
                  data-step
                  class="field min-w-0 flex-1"
                  [attr.aria-label]="'Step ' + (i + 1)"
                ></textarea>
                <span class="flex flex-col gap-1 sm:flex-row">
                  <button
                    type="button"
                    class="btn px-2"
                    (click)="move(steps, i, -1)"
                    [disabled]="i === 0"
                    [attr.aria-label]="'Move step ' + (i + 1) + ' up'"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    class="btn px-2"
                    (click)="move(steps, i, 1)"
                    [disabled]="last"
                    [attr.aria-label]="'Move step ' + (i + 1) + ' down'"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    class="btn btn-danger px-2"
                    (click)="removeAt(steps, i)"
                    [attr.aria-label]="'Remove step ' + (i + 1)"
                  >
                    ×
                  </button>
                </span>
              </li>
            }
          </ol>
          <button type="button" class="btn mt-3" (click)="addStep()">+ Step</button>
        </section>

        <div class="flex justify-end gap-2">
          <a [routerLink]="id() ? ['/recipe', id()] : ['/']" class="btn">Cancel</a>
          <button type="submit" class="btn btn-primary">Save recipe</button>
        </div>
      </form>
    }
  `,
})
export class RecipeFormPage implements OnInit {
  readonly id = input<string>();
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly store = inject(RecipeStore);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly missing = signal(false);
  protected readonly submitted = signal(false);

  protected readonly form = this.fb.group({
    title: ['', [Validators.required, Validators.maxLength(80), Validators.pattern(/\S/)]],
    description: ['', Validators.maxLength(300)],
    servings: [4, [Validators.required, Validators.min(1), Validators.max(99)]],
    minutes: [30, [Validators.required, Validators.min(0), Validators.max(1440)]],
    tags: [''],
    ingredients: this.fb.array([this.fb.control('')], atLeastOne),
    steps: this.fb.array([this.fb.control('')]),
  });
  protected readonly ingredients = this.form.controls.ingredients;
  protected readonly steps = this.form.controls.steps;

  ngOnInit(): void {
    const id = this.id();
    if (!id) return;
    const r = this.store.byId().get(id);
    if (!r) {
      this.missing.set(true);
      return;
    }
    this.setLines(this.ingredients, r.ingredients.map(ingredientText));
    this.setLines(this.steps, r.steps);
    this.form.patchValue({
      title: r.title,
      description: r.description,
      servings: r.servings,
      minutes: r.minutes,
      tags: r.tags.join(', '),
    });
  }

  bad(name: 'title' | 'servings' | 'minutes'): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || this.submitted());
  }

  preview(line: string): string {
    const p = parseIngredient(line);
    if (!p) return '';
    if (p.amount === null) return `→ ${p.name} (no amount)`;
    return `→ ${formatAmount(p.amount, p.unit)}${p.unit ? ' ' + p.unit : ''} · ${p.name}`;
  }

  insertIngredient(at: number, value = ''): void {
    this.ingredients.insert(at, this.fb.control(value));
    this.focus('[data-ing]', at);
  }

  addStep(): void {
    this.steps.push(this.fb.control(''));
    this.focus('[data-step]', this.steps.length - 1);
  }

  /** Pasting several lines into one ingredient box spreads them over new rows. */
  pasteLines(e: ClipboardEvent, i: number): void {
    const text = e.clipboardData?.getData('text') ?? '';
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.replace(/^[-*•\d.)\s]+(?=\D)/, '').trim())
      .filter(Boolean);
    if (lines.length < 2) return;
    e.preventDefault();
    const current = this.ingredients.at(i);
    const start = current.value.trim() ? i + 1 : i;
    if (!current.value.trim()) this.ingredients.removeAt(i);
    lines.forEach((l, k) => this.ingredients.insert(start + k, this.fb.control(l)));
  }

  move(arr: FormArray<FormControl<string>>, i: number, d: -1 | 1): void {
    const j = i + d;
    if (j < 0 || j >= arr.length) return;
    const c = arr.at(i);
    arr.removeAt(i);
    arr.insert(j, c);
  }

  removeAt(arr: FormArray<FormControl<string>>, i: number): void {
    arr.removeAt(i);
    if (!arr.length) arr.push(this.fb.control(''));
  }

  submit(): void {
    this.submitted.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      // Wait one tick so aria-invalid is rendered, then move focus to the first problem.
      setTimeout(() => {
        const root = this.host.nativeElement;
        (
          root.querySelector<HTMLElement>('[aria-invalid="true"]') ??
          root.querySelector<HTMLElement>('[data-ing]')
        )?.focus();
      });
      return;
    }
    const v = this.form.getRawValue();
    const draft: RecipeDraft = {
      title: v.title.trim(),
      description: v.description.trim(),
      servings: Math.round(v.servings),
      minutes: Math.round(v.minutes),
      tags: [
        ...new Set(
          v.tags
            .split(',')
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean),
        ),
      ],
      ingredients: v.ingredients
        .map((l) => parseIngredient(l))
        .filter((x): x is Ingredient => x !== null),
      steps: v.steps.map((s) => s.trim()).filter(Boolean),
    };
    const saved = this.store.save(draft, this.id());
    void this.router.navigate(['/recipe', saved.id]);
  }

  private setLines(arr: FormArray<FormControl<string>>, lines: string[]): void {
    arr.clear();
    for (const l of lines.length ? lines : ['']) arr.push(this.fb.control(l));
  }

  private focus(selector: string, index: number): void {
    setTimeout(() =>
      this.host.nativeElement.querySelectorAll<HTMLElement>(selector)[index]?.focus(),
    );
  }
}

/** Turns a stored ingredient back into the line the user typed. */
export function ingredientText(i: Ingredient): string {
  if (i.amount === null) return i.name;
  const n = formatAmount(i.amount, i.unit);
  return i.unit ? `${n} ${i.unit} ${i.name}` : `${n} ${i.name}`;
}
