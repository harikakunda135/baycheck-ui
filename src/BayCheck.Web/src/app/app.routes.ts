import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';
import { adminGuard } from './core/admin.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/home/home.component').then(module => module.HomeComponent)
  },
  {
    path: 'inspections',
    loadComponent: () => import('./pages/inspections/inspections.component').then(
      module => module.InspectionsComponent
    ),
    canActivate: [authGuard]
  },
  {
    path: 'inspections/:id',
    loadComponent: () => import('./pages/inspection-detail/inspection-detail.component').then(
      module => module.InspectionDetailComponent
    ),
    canActivate: [authGuard]
  },
  {
    path: 'actions',
    loadComponent: () => import('./pages/actions/actions.component').then(
      module => module.ActionsComponent
    ),
    canActivate: [authGuard]
  },
  {
    path: 'actions/:id',
    loadComponent: () => import('./pages/action-detail/action-detail.component').then(
      module => module.ActionDetailComponent
    ),
    canActivate: [authGuard]
  },
  {
    path: 'templates',
    loadComponent: () => import('./pages/templates/templates.component').then(
      module => module.TemplatesComponent
    ),
    canActivate: [authGuard, adminGuard]
  },
  {
    path: '**',
    redirectTo: ''
  }
];
