import { DOCUMENT, Inject, Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ValueMaskService {
  private readonly masked = signal(true);
  readonly enabled = this.masked.asReadonly();

  constructor(@Inject(DOCUMENT) private readonly document: Document) {}

  set(enabled: boolean): void {
    this.masked.set(enabled);
    this.document.body.classList.toggle('dashboard-values-blurred', enabled);
  }
}
