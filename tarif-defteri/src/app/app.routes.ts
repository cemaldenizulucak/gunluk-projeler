import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'Recipe Box',
    loadComponent: () => import('./pages/recipe-list').then((m) => m.RecipeListPage),
  },
  {
    path: 'recipe/:id',
    title: 'Recipe · Recipe Box',
    loadComponent: () => import('./pages/recipe-detail').then((m) => m.RecipeDetailPage),
  },
  {
    path: 'new',
    title: 'New recipe · Recipe Box',
    loadComponent: () => import('./pages/recipe-form').then((m) => m.RecipeFormPage),
  },
  {
    path: 'edit/:id',
    title: 'Edit recipe · Recipe Box',
    loadComponent: () => import('./pages/recipe-form').then((m) => m.RecipeFormPage),
  },
  {
    path: 'shopping',
    title: 'Shopping list · Recipe Box',
    loadComponent: () => import('./pages/shopping').then((m) => m.ShoppingPage),
  },
  {
    path: '**',
    title: 'Not found · Recipe Box',
    loadComponent: () => import('./pages/not-found').then((m) => m.NotFoundPage),
  },
];
