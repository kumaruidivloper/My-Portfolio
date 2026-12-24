import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { DreamHomeComponent } from './dream-home.component';

@NgModule({
  declarations: [DreamHomeComponent],
  imports: [RouterModule.forChild([{ path: '', component: DreamHomeComponent }])]
})
export class DreamHomeModule {}
