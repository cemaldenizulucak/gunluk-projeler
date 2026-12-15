import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  template: `
    <div class="card mx-auto max-w-md py-14 text-center">
      <h1 class="text-lg font-semibold">
        {{ what() === 'recipe' ? 'Recipe not found' : 'Page not found' }}
      </h1>
      <p class="mt-1 text-sm text-slate-500">
        {{
          what() === 'recipe'
            ? 'It may have been deleted, or the link is from another browser.'
            : 'This address does not exist.'
        }}
      </p>
      <a routerLink="/" class="btn btn-primary mt-4">Back to recipes</a>
    </div>
  `,
})
export class NotFoundPage {
  readonly what = input<'page' | 'recipe'>('page');
}
