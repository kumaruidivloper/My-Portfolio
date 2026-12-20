import { CommonModule } from '@angular/common';
import { OverlayModule } from '@angular/cdk/overlay';
import { NgModule } from '@angular/core';
import { ThemeSelectComponent } from '../theme-select/theme-select.component';
import { ResponsiveTableComponent } from './responsive-table.component';

@NgModule({
  declarations: [ResponsiveTableComponent, ThemeSelectComponent],
  imports: [CommonModule, OverlayModule],
  exports: [ResponsiveTableComponent, ThemeSelectComponent]
})
export class ResponsiveTableModule {}
