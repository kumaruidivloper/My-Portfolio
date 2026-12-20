import { CommonModule } from '@angular/common';
import { A11yModule } from '@angular/cdk/a11y';
import { NgModule } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { NgxChartsModule } from '@swimlane/ngx-charts';
import { DashboardLoaderComponent } from '../../shared/dashboard-loader/dashboard-loader.component';
import { ResponsiveTableModule } from '../../shared/responsive-table/responsive-table.module';
import { ScrollProgressComponent } from '../../shared/scroll-progress/scroll-progress.component';
import { ThemeDatePickerComponent } from '../../shared/theme-date-picker/theme-date-picker.component';
import { SpendTrackerComponent } from './spend-tracker.component';

@NgModule({
  declarations: [SpendTrackerComponent],
  imports: [
    CommonModule,
    A11yModule,
    ReactiveFormsModule,
    NgxChartsModule,
    ResponsiveTableModule,
    ScrollProgressComponent,
    DashboardLoaderComponent,
    ThemeDatePickerComponent,
    RouterModule.forChild([{ path: '', component: SpendTrackerComponent }])
  ]
})
export class SpendTrackerModule {}
