import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { DashboardAccessGuard } from './service/dashboard-access.guard';
import { ApiKeyGuard } from './service/api-key.guard';

const routes: Routes = [
  {
    path: 'dashboard',
    canMatch: [DashboardAccessGuard, ApiKeyGuard],
    loadChildren: () =>
      import('./features/my-dashboard/my-dashboard.module').then(
        (module) => module.MyDashboardModule
      )
  },
  {
    path: 'my-access',
    canMatch: [DashboardAccessGuard, ApiKeyGuard],
    loadChildren: () =>
      import('./features/my-access/my-access.module').then(
        (module) => module.MyAccessModule
      )
  },
  {
    path: 'spend-tracker',
    canMatch: [DashboardAccessGuard, ApiKeyGuard],
    loadChildren: () =>
      import('./features/spend-tracker/spend-tracker.module').then(
        (module) => module.SpendTrackerModule
      )
  },
  {
    path: 'dream-home',
    canMatch: [DashboardAccessGuard],
    loadChildren: () =>
      import('./features/dream-home/dream-home.module').then(
        (module) => module.DreamHomeModule
      )
  },
  {
    path: 'interview-qa',
    loadChildren: () =>
      import('./features/interview-qa/interview-qa.module').then(
        (module) => module.InterviewQaModule
      )
  }
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }
