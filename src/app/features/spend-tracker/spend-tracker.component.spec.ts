import { TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { A11yModule } from '@angular/cdk/a11y';
import { ReactiveFormsModule } from '@angular/forms';
import { provideRouter, RouterLink } from '@angular/router';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { By } from '@angular/platform-browser';
import { NgxChartsModule } from '@swimlane/ngx-charts';
import { of, Subject, throwError } from 'rxjs';
import { DashboardLoaderComponent } from '../../shared/dashboard-loader/dashboard-loader.component';
import { ResponsiveTableModule } from '../../shared/responsive-table/responsive-table.module';
import { ScrollProgressComponent } from '../../shared/scroll-progress/scroll-progress.component';
import { ConfirmationCodeService } from '../../shared/service/confirmation-code.service';
import { ThemeDatePickerComponent } from '../../shared/theme-date-picker/theme-date-picker.component';
import { SpendRecord, SpendTrackerService } from '../../shared/service/spend-tracker.service';
import { ValueMaskService } from '../../shared/service/value-mask.service';
import { SpendTrackerComponent } from './spend-tracker.component';

describe('SpendTrackerComponent', () => {
  const record: SpendRecord = {
    Date: '2026-01-02', Place: 'Shop', Amount: 12.5, Currency: 'AUD',
    'Spend Purpose': 'Food', 'Mode Of Payment': 'Card'
  };
  let service: jasmine.SpyObj<SpendTrackerService>;
  let confirmation: jasmine.SpyObj<ConfirmationCodeService>;

  beforeEach(async () => {
    service = jasmine.createSpyObj('SpendTrackerService', ['getRecords', 'addRecord', 'updateRecord', 'deleteRecord']);
    confirmation = jasmine.createSpyObj('ConfirmationCodeService', ['verify']);
    confirmation.verify.and.resolveTo(true);
    service.getRecords.and.returnValue(of([record]));
    await TestBed.configureTestingModule({
      declarations: [SpendTrackerComponent],
      imports: [CommonModule, A11yModule, ReactiveFormsModule, RouterLink, DashboardLoaderComponent, ResponsiveTableModule, ScrollProgressComponent, NgxChartsModule, NoopAnimationsModule, ThemeDatePickerComponent],
      providers: [provideRouter([]), { provide: SpendTrackerService, useValue: service },
        { provide: ConfirmationCodeService, useValue: confirmation }]
    }).compileComponents();
  });

  it('shows records and submits only the six spend fields', () => {
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('tbody').textContent).toContain('Shop');
    const pending = new Subject<SpendRecord[]>();
    service.addRecord.and.returnValue(pending);
    const component = fixture.componentInstance;
    component.form.setValue({ date: record.Date, place: ' Shop ', amount: 12.5, currency: 'aud', purpose: 'Food', payment: 'Card' });
    component.submit();
    component.submit();
    expect(service.addRecord).toHaveBeenCalledOnceWith(record);
    pending.next([record, record]);
    pending.complete();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('app-responsive-table tbody tr').length).toBe(2);
    expect(component.charts[0].data).toEqual([{ name: '02/01/2026', value: 25 }]);
    expect(component.form.controls.amount.value).toBeNull();
  });

  it('shows separate totals for each currency independently of the chart filter', () => {
    service.getRecords.and.returnValue(of([
      record, { ...record, Amount: 2.5, Currency: ' aud ' },
      { ...record, Amount: 1000, Currency: 'INR' },
      { ...record, Amount: 7, Currency: 'SGD' },
      { ...record, Amount: 9, Currency: 'USD' },
      { ...record, Amount: 3, Currency: '' }
    ]));
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const cards = Array.from(host.querySelectorAll('.spend-summary-card')).map((card) => [
      card.querySelector('p')?.textContent?.trim(), card.querySelector('strong')?.textContent?.trim()
    ]);
    expect(cards).toEqual([
      ['Total spend (INR)', `₹${fixture.componentInstance.formatAmount(1000)}`],
      ['Total spend (AUD)', 'A$15'],
      ['Total spend (SGD)', 'S$7'],
      ['Total spend (No currency)', '3'],
      ['Total spend (USD)', '9']
    ]);
    fixture.componentInstance.selectCurrency('currency:INR');
    fixture.detectChanges();
    expect(host.querySelectorAll('.spend-summary-card').length).toBe(5);
    expect(host.querySelectorAll('.spend-total-value')[1].textContent?.trim()).toBe('A$15');
  });

  it('waits for records before showing totals and reports an overflow', () => {
    const request = new Subject<SpendRecord[]>();
    service.getRecords.and.returnValue(request);
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.spend-summary')).toBeNull();
    request.next([{ ...record, Amount: Number.MAX_VALUE }, { ...record, Amount: Number.MAX_VALUE }]);
    request.complete();
    fixture.detectChanges();
    const cards = host.querySelectorAll('.spend-summary-card');
    expect(cards[0].querySelector('.spend-total-value')?.textContent?.trim()).toBe('₹0');
    expect(cards[1].querySelector('[role="status"]')?.textContent).toContain('amounts are too large');
    expect(cards[2].querySelector('.spend-total-value')?.textContent?.trim()).toBe('S$0');
  });

  it('requires a currency selection and saves one of the offered currencies', () => {
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const currency = host.querySelector<HTMLSelectElement>('.spend-page select[formControlName="currency"]')!;
    expect(Array.from(currency.options).map((option) => option.value)).toEqual(['', 'AUD', 'SGD', 'INR']);
    expect(currency.value).toBe('');
    expect(currency.validity.valueMissing).toBeTrue();
    fixture.componentInstance.form.patchValue({ date: record.Date, place: 'Singapore', amount: record.Amount, purpose: 'Food', payment: 'Cash' });
    expect(fixture.componentInstance.form.invalid).toBeTrue();
    currency.value = 'SGD';
    currency.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(fixture.componentInstance.form.valid).toBeTrue();
    service.addRecord.and.returnValue(of([{ ...record, Place: 'Singapore', Currency: 'SGD', 'Mode Of Payment': 'Cash' }]));
    fixture.componentInstance.submit();
    expect(service.addRecord).toHaveBeenCalledOnceWith({ ...record, Place: 'Singapore', Currency: 'SGD', 'Mode Of Payment': 'Cash' });
    fixture.detectChanges();
    expect(currency.value).toBe('');
    expect(host.querySelectorAll('.spend-total-value')[2].textContent?.trim()).toBe('S$12.5');
  });

  it('offers places in ascending order and saves the selected place', () => {
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const place = fixture.nativeElement.querySelector('.spend-page select[formControlName="place"]') as HTMLSelectElement;
    expect(Array.from(place.options).map((option) => option.value)).toEqual([
      '', 'Bengaluru', 'Chennai', 'Kumbakonam', 'Mayiladuthurai', 'Singapore', 'Sydney', 'Tirunelveli'
    ]);
    expect(place.value).toBe('');
    expect(place.validity.valueMissing).toBeTrue();
    fixture.componentInstance.form.patchValue({ date: record.Date, amount: record.Amount, currency: 'AUD', purpose: 'Food', payment: 'Cash' });
    expect(fixture.componentInstance.form.invalid).toBeTrue();
    place.value = 'Tirunelveli';
    place.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(fixture.componentInstance.form.valid).toBeTrue();
    service.addRecord.and.returnValue(of([{ ...record, Place: 'Tirunelveli', 'Mode Of Payment': 'Cash' }]));
    fixture.componentInstance.submit();
    expect(service.addRecord).toHaveBeenCalledOnceWith({ ...record, Place: 'Tirunelveli', 'Mode Of Payment': 'Cash' });
    fixture.detectChanges();
    expect(place.value).toBe('');
  });

  it('requires a payment method and saves the selected option', () => {
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const payment = fixture.nativeElement.querySelector('.spend-page select[formControlName="payment"]') as HTMLSelectElement;
    expect(Array.from(payment.options).map((option) => option.value)).toEqual([
      '', 'Credit card', 'Internet banking', 'Debit card', 'GPay', 'Paytm', 'Cash'
    ]);
    expect(payment.value).toBe('');
    expect(payment.validity.valueMissing).toBeTrue();
    fixture.componentInstance.form.patchValue({ date: record.Date, place: 'Singapore', amount: record.Amount, currency: 'AUD', purpose: 'Food' });
    expect(fixture.componentInstance.form.invalid).toBeTrue();
    payment.value = 'GPay';
    payment.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(fixture.componentInstance.form.valid).toBeTrue();
    const saved = { ...record, Place: 'Singapore', 'Mode Of Payment': 'GPay' };
    service.addRecord.and.returnValue(of([saved]));
    fixture.componentInstance.submit();
    expect(service.addRecord).toHaveBeenCalledOnceWith(saved);
    fixture.detectChanges();
    expect(payment.value).toBe('');
  });

  it('preserves an existing currency outside the offered options when editing', async () => {
    const legacy = { ...record, Currency: 'USD' };
    service.getRecords.and.returnValue(of([legacy]));
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    (host.querySelector('.grid-action') as HTMLButtonElement).click();
    fixture.detectChanges();
    const currency = host.querySelector<HTMLSelectElement>('.edit-modal select[formControlName="currency"]')!;
    const place = host.querySelector<HTMLSelectElement>('.edit-modal select[formControlName="place"]')!;
    const payment = host.querySelector<HTMLSelectElement>('.edit-modal select[formControlName="payment"]')!;
    expect(Array.from(currency.options).map((option) => option.value)).toEqual(['', 'AUD', 'SGD', 'INR', 'USD']);
    expect(currency.value).toBe('USD');
    expect(Array.from(place.options).map((option) => option.value)).toEqual([
      '', 'Bengaluru', 'Chennai', 'Kumbakonam', 'Mayiladuthurai', 'Shop', 'Singapore', 'Sydney', 'Tirunelveli'
    ]);
    expect(place.value).toBe('Shop');
    expect(Array.from(payment.options).map((option) => option.value)).toEqual([
      '', 'Credit card', 'Internet banking', 'Debit card', 'GPay', 'Paytm', 'Cash', 'Card'
    ]);
    expect(payment.value).toBe('Card');
    payment.value = 'Paytm';
    payment.dispatchEvent(new Event('change'));
    expect(fixture.componentInstance.editForm.controls.payment.value).toBe('Paytm');
    payment.value = 'Card';
    payment.dispatchEvent(new Event('change'));
    place.value = 'Sydney';
    place.dispatchEvent(new Event('change'));
    expect(fixture.componentInstance.editForm.controls.place.value).toBe('Sydney');
    place.value = 'Shop';
    place.dispatchEvent(new Event('change'));
    currency.value = 'INR';
    currency.dispatchEvent(new Event('change'));
    expect(fixture.componentInstance.editForm.controls.currency.value).toBe('INR');
    currency.value = 'USD';
    currency.dispatchEvent(new Event('change'));
    fixture.componentInstance.confirmationCode.setValue('12345678901234');
    await fixture.whenStable();
    service.updateRecord.and.returnValue(of([legacy]));
    fixture.componentInstance.saveEdit();
    expect(service.updateRecord).toHaveBeenCalledOnceWith(0, [legacy], legacy);
  });

  it('shows an accessible icon-only back link to the portfolio', () => {
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const back = fixture.nativeElement.querySelector('.back-link') as HTMLAnchorElement;
    expect(back.getAttribute('href')).toBe('/');
    expect(back.getAttribute('aria-label')).toBe('Back to portfolio');
    expect(back.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(back.textContent?.trim()).toBe('');
  });

  it('uses three columns on desktop and a single column on a narrow screen for both forms', async () => {
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    (host.querySelector('.grid-action') as HTMLButtonElement).click();
    fixture.detectChanges();
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position: fixed; left: -9999px; width: 1200px; height: 600px; transition: none;';
    document.body.appendChild(frame);
    try {
      const frameDocument = frame.contentDocument!;
      for (const style of Array.from(document.head.querySelectorAll('style'))) {
        frameDocument.head.appendChild(style.cloneNode(true));
      }
      frameDocument.documentElement.style.fontSize = '10px';
      for (const fieldset of Array.from(host.querySelectorAll('fieldset'))) {
        frameDocument.body.appendChild(frameDocument.importNode(fieldset, true));
      }
      const forms = Array.from(frameDocument.querySelectorAll('fieldset'));
      expect(forms.length).toBe(2);
      const rowLengths = (fieldset: HTMLElement) => {
        const rows = new Map<number, number>();
        fieldset.querySelectorAll<HTMLElement>(':scope > label').forEach((label) => {
          const top = Math.round(label.getBoundingClientRect().top);
          rows.set(top, (rows.get(top) ?? 0) + 1);
        });
        return [...rows.values()];
      };
      for (const form of forms) { expect(rowLengths(form)).toEqual([3, 3]); }
      frame.style.width = '320px';
      await new Promise<void>((resolve) => frame.contentWindow!.requestAnimationFrame(() => resolve()));
      expect(frame.contentWindow!.innerWidth).toBe(320);
      for (const form of forms) { expect(rowLengths(form)).toEqual([1, 1, 1, 1, 1, 1]); }
    } finally {
      frame.remove();
      fixture.destroy();
    }
  });

  it('toggles saved values, charts, and both chart tooltip types without affecting unrelated tooltips', async () => {
    const originalMasked = document.body.classList.contains('dashboard-values-blurred');
    const mask = TestBed.inject(ValueMaskService);
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    const tracker = document.createElement('app-spend-tracker');
    tracker.appendChild(fixture.nativeElement);
    document.body.appendChild(tracker);
    const tooltip = document.createElement('div');
    tooltip.className = 'ngx-charts-tooltip-content';
    tooltip.innerHTML = '<div class="chart-value-tooltip">12.5</div><div class="area-tooltip-container">12.5</div>';
    document.body.appendChild(tooltip);
    try {
      mask.set(true);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      const toggle = host.querySelector<HTMLInputElement>('.mask-toggle input[role="switch"]')!;
      const value = host.querySelector('.responsive-grid-value')!;
      const summaryValue = host.querySelector('.spend-total-value')!;
      const chart = host.querySelector('.spend-chart-container')!;
      const totals = host.querySelector('.chart-values tbody')!;
      const contents = Array.from(tooltip.children);
      expect(toggle.type).toBe('checkbox');
      expect(toggle.checked).toBeTrue();
      expect(host.querySelector('.mask-toggle .toggle-switch-thumb')).not.toBeNull();
      for (const element of [value, summaryValue, chart, totals, ...contents]) {
        expect(getComputedStyle(element).filter).toBe('blur(12px)');
      }
      (host.querySelector('.grid-action') as HTMLButtonElement).click();
      fixture.detectChanges();
      const editInput = host.querySelector('.edit-modal input[formControlName="purpose"]')!;
      const editPlace = host.querySelector('.edit-modal select[formControlName="place"]')!;
      const editCurrency = host.querySelector('.edit-modal select[formControlName="currency"]')!;
      const editPayment = host.querySelector('.edit-modal select[formControlName="payment"]')!;
      for (const element of [editInput, editPlace, editCurrency, editPayment]) {
        expect(getComputedStyle(element).filter).toBe('blur(12px)');
      }
      toggle.click();
      fixture.detectChanges();
      expect(toggle.checked).toBeFalse();
      await new Promise((resolve) => setTimeout(resolve, 250));
      for (const element of [value, summaryValue, chart, totals, editInput, editPlace, editCurrency, editPayment, ...contents]) {
        expect(getComputedStyle(element).filter).toBe('none');
      }
      toggle.click();
      fixture.detectChanges();
      expect(toggle.checked).toBeTrue();
      expect(getComputedStyle(value).filter).toBe('blur(12px)');
      (host.querySelector('.modal-close') as HTMLButtonElement).click();
      fixture.detectChanges();
      (host.querySelector('.grid-action.delete-action') as HTMLButtonElement).click();
      fixture.detectChanges();
      const deleteValues = Array.from(host.querySelectorAll('.delete-record-details .spend-record-value'));
      expect(deleteValues.length).toBe(6);
      for (const element of deleteValues) {
        expect(getComputedStyle(element).filter).toBe('blur(12px)');
      }
      toggle.click();
      fixture.detectChanges();
      await new Promise((resolve) => setTimeout(resolve, 250));
      for (const element of deleteValues) {
        expect(getComputedStyle(element).filter).toBe('none');
      }
      fixture.destroy();
      tracker.remove();
      await new Promise((resolve) => setTimeout(resolve, 250));
      for (const element of contents) {
        expect(getComputedStyle(element).filter).toBe('none');
      }
    } finally {
      fixture.destroy();
      tracker.remove();
      tooltip.remove();
      mask.set(originalMasked);
    }
  });

  it('displays dates day-first while sorting chronologically and preserving recorded values', () => {
    const records = [
      { ...record, Date: '2026-01-31', Place: 'January' },
      { ...record, Date: '2026-02-01', Place: 'February' },
      { ...record, Date: '2025-12-25', Place: 'December' },
      { ...record, Date: '01/02/2026', Place: 'Legacy' }
    ];
    service.getRecords.and.returnValue(of(records));
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const rows = () => Array.from(host.querySelectorAll('app-responsive-table tbody tr'))
      .map((row) => row.querySelector('td')?.textContent?.trim());
    expect(rows()).toEqual(['01/02/2026', '01/02/2026', '31/01/2026', '25/12/2025']);
    expect(fixture.componentInstance.charts[0].data).toEqual([
      { name: '25/12/2025', value: 12.5 },
      { name: '31/01/2026', value: 12.5 },
      { name: '01/02/2026', value: 25 }
    ]);
    expect(fixture.componentInstance.formatDate('2026-02-31')).toBe('2026-02-31');
    expect(fixture.componentInstance.records).toEqual(records);
    (host.querySelector('app-responsive-table th button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(rows()).toEqual(['25/12/2025', '31/01/2026', '01/02/2026', '01/02/2026']);
  });

  it('uses day-first date pickers and preserves sentence case in the tracker', () => {
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const title = host.querySelector<HTMLElement>('h1')!;
    expect(title.textContent).toBe('Spend tracker');
    expect(getComputedStyle(title).textTransform).toBe('none');
    expect(getComputedStyle(host.querySelector('app-responsive-table th button')!).textTransform).toBe('none');
    expect(host.querySelector('form app-theme-date-picker')?.textContent).toContain('DD/MM/YYYY');
    fixture.componentInstance.form.controls.date.setValue('2026-10-03');
    fixture.detectChanges();
    expect(host.querySelector('form app-theme-date-picker')?.textContent).toContain('03/10/2026');
    (host.querySelector('.grid-action') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(host.querySelector('.edit-modal app-theme-date-picker')?.textContent).toContain('02/01/2026');
    expect(fixture.componentInstance.editForm.controls.date.value).toBe('2026-01-02');
    expect(getComputedStyle(host.querySelector('.edit-modal .save-action')!).textTransform).toBe('none');
  });

  it('stores the selected calendar date in ISO format', () => {
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    (host.querySelector('form app-theme-date-picker button') as HTMLButtonElement).click();
    fixture.detectChanges();
    const day = document.querySelector<HTMLButtonElement>('.cdk-overlay-container .date-picker-days .date-picker-cell:not(.outside):not(:disabled)')!;
    day.click();
    fixture.detectChanges();
    const selected = fixture.componentInstance.form.controls.date.value;
    expect(selected).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(host.querySelector('form app-theme-date-picker')?.textContent)
      .toContain(fixture.componentInstance.formatDate(selected));
  });

  it('closes the date picker before dismissing the edit dialog on Escape', () => {
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    (host.querySelector('.grid-action') as HTMLButtonElement).click();
    fixture.detectChanges();
    (host.querySelector('.edit-modal app-theme-date-picker button') as HTMLButtonElement).click();
    fixture.detectChanges();
    const calendar = document.querySelector<HTMLElement>('.cdk-overlay-container [role="dialog"][aria-label="Spend date"]')!;
    expect(calendar).not.toBeNull();
    calendar.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(host.querySelector('.edit-modal')).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(host.querySelector('.edit-modal')).toBeNull();
  });

  it('keeps the input appearance unchanged on focus', () => {
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input[formControlName="purpose"]') as HTMLInputElement;
    const select = fixture.nativeElement.querySelector('select[formControlName="currency"]') as HTMLSelectElement;
    for (const field of [input, select]) {
      field.style.transition = 'none';
      const background = getComputedStyle(field).backgroundColor;
      const shadow = getComputedStyle(field).boxShadow;
      field.focus();
      expect(getComputedStyle(field).outlineStyle).toBe('none');
      expect(getComputedStyle(field).backgroundColor).toBe(background);
      expect(getComputedStyle(field).boxShadow).toBe(shadow);
    }
  });

  it('sizes the tracker to its content and scrolls when it exceeds the viewport', () => {
    const root = document.documentElement;
    const originalFontSize = root.style.fontSize;
    const originalTransition = root.style.transition;
    root.style.transition = 'none';
    root.style.fontSize = '25%';
    try {
      for (const records of [[]]) {
        service.getRecords.and.returnValue(of(records));
        const fixture = TestBed.createComponent(SpendTrackerComponent);
        fixture.detectChanges();
        const host = fixture.nativeElement as HTMLElement;
        const panel = host.querySelector<HTMLElement>('.panel')!;
        const page = host.querySelector<HTMLElement>('.spend-page')!;
        expect(host.scrollHeight).toBeLessThanOrEqual(host.clientHeight + 1);
        expect(host.getBoundingClientRect().height).toBeLessThan(window.innerHeight);
        expect(host.getBoundingClientRect().height).toBeCloseTo(page.getBoundingClientRect().height, 0);
        expect(panel.getBoundingClientRect().height).toBeLessThan(window.innerHeight);
        expect(document.elementFromPoint(window.innerWidth / 2, window.innerHeight - 1)).toBe(host);

        const content = document.createElement('div');
        content.style.height = `${window.innerHeight * 2}px`;
        panel.appendChild(content);
        expect(host.getBoundingClientRect().height).toBeCloseTo(window.innerHeight, 0);
        expect(host.scrollHeight).toBeGreaterThan(host.clientHeight);
        host.scrollTop = 100;
        expect(host.scrollTop).toBeGreaterThan(0);
        fixture.destroy();
      }
    } finally {
      root.style.fontSize = originalFontSize;
      root.style.transition = originalTransition;
    }
  });

  it('shows progress for the tracker scroll container and keeps the bar at the top', () => {
    service.getRecords.and.returnValue(of([]));
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const content = host.querySelector<HTMLElement>('.spend-content')!;
    const progress = fixture.debugElement.query(By.directive(ScrollProgressComponent)).componentInstance as ScrollProgressComponent;
    const bar = host.querySelector<HTMLElement>('.scroll-progress')!;
    const fill = bar.querySelector<HTMLElement>('.scroll-progress-fill')!;
    expect(progress.scrollContainer).toBe(host);
    expect(progress.resizeTarget).toBe(content);
    expect(fill.style.transform).toBe('scaleX(0)');

    const extraContent = document.createElement('div');
    extraContent.style.height = `${window.innerHeight * 2}px`;
    content.appendChild(extraContent);
    host.scrollTop = host.scrollHeight;
    host.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(host.scrollTop).toBeGreaterThan(0);
    expect(fill.style.transform).toBe('scaleX(1)');
    expect(bar.getBoundingClientRect().top).toBe(0);

    host.scrollTop = 0;
    host.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(fill.style.transform).toBe('scaleX(0)');
    fixture.destroy();
  });

  it('groups all records by each selected field without mixing currencies', () => {
    const records = [
      record,
      { ...record, Place: 'Market', Amount: 7.5, 'Mode Of Payment': 'Cash' },
      { ...record, Date: '2026-01-03', Amount: 5, Currency: ' aud ', 'Spend Purpose': 'Travel' },
      { ...record, Currency: 'USD', Amount: 100 },
      ...Array.from({ length: 4 }, () => ({ ...record, Currency: 'AUD', Amount: 1 }))
    ];
    service.getRecords.and.returnValue(of(records));
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    expect(component.currencyOptions.map((option) => option.label)).toEqual(['All currencies', 'AUD', 'USD']);
    expect(component.charts.map(({ label, data }) => ({ label, data }))).toEqual([
      { label: 'AUD', data: [{ name: '02/01/2026', value: 24 }, { name: '03/01/2026', value: 5 }] },
      { label: 'USD', data: [{ name: '02/01/2026', value: 100 }] }
    ]);
    component.selectCurrency('currency:AUD');
    component.selectGrouping('Place');
    expect(component.charts[0].data).toEqual([{ name: 'Market', value: 7.5 }, { name: 'Shop', value: 21.5 }]);
    component.selectGrouping('Spend Purpose');
    expect(component.charts[0].data).toEqual([{ name: 'Food', value: 24 }, { name: 'Travel', value: 5 }]);
    component.selectGrouping('Mode Of Payment');
    expect(component.charts[0].data).toEqual([{ name: 'Card', value: 21.5 }, { name: 'Cash', value: 7.5 }]);
    component.selectCurrency('currency:USD');
    expect(component.charts[0].data).toEqual([{ name: 'Card', value: 100 }]);
    expect(component.gridRows.length).toBe(8);
    component.selectCurrency('invalid');
    component.selectGrouping('invalid');
    expect(component.selectedCurrency).toBe('currency:USD');
    expect(component.chartGrouping).toBe('Mode Of Payment');
  });

  it('shows all currencies together in bar and line charts and can filter to one currency', () => {
    service.getRecords.and.returnValue(of([
      { ...record, Amount: 20 },
      { ...record, Amount: 5, Currency: ' aud ' },
      { ...record, Amount: 100, Currency: 'USD' },
      { ...record, Date: '2026-01-03', Amount: 7, Currency: 'USD' }
    ]));
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const selectOption = (label: string, value: string) => {
      (host.querySelector(`[aria-label="${label}"]`) as HTMLButtonElement).click();
      fixture.detectChanges();
      Array.from(document.querySelectorAll<HTMLElement>('.cdk-overlay-container [role="option"]'))
        .find((item) => item.textContent?.trim() === value)!.click();
      fixture.detectChanges();
    };
    const aud = () => host.querySelector<HTMLElement>('[aria-label="AUD spend chart"]');
    const usd = () => host.querySelector<HTMLElement>('[aria-label="USD spend chart"]');
    expect(fixture.componentInstance.selectedCurrency).toBe('all');
    expect(aud()?.querySelector('tbody')?.textContent).toContain('25');
    expect(usd()?.querySelector('tbody')?.textContent).toContain('100');
    expect(aud()?.querySelector('tbody')?.textContent).not.toContain('125');
    expect(host.querySelectorAll('ngx-charts-bar-vertical-2d').length).toBe(1);
    expect(host.querySelectorAll('ngx-charts-bar-vertical-2d .bar').length).toBe(3);
    expect(fixture.componentInstance.combinedChart.bars).toEqual([
      { name: '02/01/2026', series: [{ name: 'AUD', value: 25 }, { name: 'USD', value: 100 }] },
      { name: '03/01/2026', series: [{ name: 'USD', value: 7 }] }
    ]);
    selectOption('Chart type', 'Line');
    expect(host.querySelectorAll('ngx-charts-line-chart').length).toBe(1);
    expect(host.querySelectorAll('ngx-charts-line-chart .line-series .line').length).toBe(2);
    expect(fixture.componentInstance.combinedChart.lines).toEqual([
      { name: 'AUD', series: [{ name: '02/01/2026', value: 25 }, { name: '03/01/2026', value: 0 }] },
      { name: 'USD', series: [{ name: '02/01/2026', value: 100 }, { name: '03/01/2026', value: 7 }] }
    ]);
    for (const label of ['Pie', 'Doughnut']) {
      selectOption('Chart type', label);
      expect(aud()?.querySelector('ngx-charts-pie-chart')).not.toBeNull();
      expect(usd()?.querySelector('ngx-charts-pie-chart')).not.toBeNull();
    }
    selectOption('Chart type', 'Bar');
    expect(host.querySelectorAll('ngx-charts-bar-vertical-2d').length).toBe(1);
    selectOption('Chart currency', 'USD');
    expect(aud()).toBeNull();
    expect(usd()).not.toBeNull();
    expect(usd()?.querySelector('ngx-charts-bar-vertical')).not.toBeNull();
    selectOption('Chart currency', 'All currencies');
    expect(aud()).not.toBeNull();
    expect(usd()).not.toBeNull();
  });

  it('shows unavailable pie data only for the affected currency', () => {
    service.getRecords.and.returnValue(of([
      { ...record, Amount: 0 },
      { ...record, Currency: 'USD', Amount: 10 }
    ]));
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    (host.querySelector('[aria-label="Chart type"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    Array.from(document.querySelectorAll<HTMLElement>('.cdk-overlay-container [role="option"]'))
      .find((item) => item.textContent?.trim() === 'Pie')!.click();
    fixture.detectChanges();
    const aud = host.querySelector<HTMLElement>('[aria-label="AUD spend chart"]')!;
    const usd = host.querySelector<HTMLElement>('[aria-label="USD spend chart"]')!;
    expect(aud.querySelector('[role="status"]')?.textContent).toContain('nonzero');
    expect(aud.querySelector('tbody')?.textContent).toContain('0');
    expect(usd.querySelector('ngx-charts-pie-chart')).not.toBeNull();
    expect(usd.querySelector('tbody')?.textContent).toContain('10');
  });

  it('shows missing currency and breakdown values without combining them with named values', () => {
    service.getRecords.and.returnValue(of([
      { ...record, Currency: '', Place: '' },
      { ...record, Currency: '', Place: '(Not specified)' }
    ]));
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    expect(component.charts[0].label).toBe('(No currency)');
    component.selectGrouping('Place');
    expect(component.charts[0].data).toEqual([
      { name: '(Not specified) (empty)', value: 12.5 },
      { name: '(Not specified)', value: 12.5 }
    ]);
  });

  it('shows chart values without an accordion and updates them with the selected breakdown', () => {
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const visual = host.querySelector<HTMLElement>('.spend-chart-visual')!;
    const values = host.querySelector<HTMLElement>('.chart-values')!;
    expect(getComputedStyle(visual).boxShadow).toContain('inset');
    expect(values.querySelector('details, summary')).toBeNull();
    expect(values.querySelector('h4')?.textContent).toContain('Chart values');
    expect(values.getBoundingClientRect().height).toBeLessThan(window.innerHeight);
    expect(values.querySelector('tbody')?.textContent).toContain('02/01/2026');
    expect(values.querySelector('tbody')?.textContent).toContain('12.5');

    (host.querySelector('[aria-label="Chart breakdown"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    Array.from(document.querySelectorAll<HTMLElement>('.cdk-overlay-container [role="option"]'))
      .find((item) => item.textContent?.trim() === 'Place')!.click();
    fixture.detectChanges();
    expect(host.querySelector('.chart-values tbody')?.textContent).toContain('Shop');

    (host.querySelector('[aria-label="Chart type"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    Array.from(document.querySelectorAll<HTMLElement>('.cdk-overlay-container [role="option"]'))
      .find((item) => item.textContent?.trim() === 'Pie')!.click();
    fixture.detectChanges();
    expect(host.querySelector('.spend-chart-visual .has-pie-legend')).not.toBeNull();
    expect(host.querySelector('.chart-values tbody')?.textContent).toContain('Shop');
  });

  it('supports all chart types and explains unavailable pie data', () => {
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    expect(component.charts[0].colors.name).toBe('transfers');
    expect(fixture.nativeElement.querySelector('ngx-charts-bar-vertical')).not.toBeNull();
    for (const [type, label] of [['line', 'Line'], ['pie', 'Pie'], ['doughnut', 'Doughnut']] as const) {
      (fixture.nativeElement.querySelector('[aria-label="Chart type"]') as HTMLButtonElement).click();
      fixture.detectChanges();
      const option = Array.from(document.querySelectorAll<HTMLElement>('.cdk-overlay-container [role="option"]'))
        .find((item) => item.textContent?.trim() === label);
      expect(option).toBeDefined();
      option!.click();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector(type === 'line' ? 'ngx-charts-line-chart' : 'ngx-charts-pie-chart')).not.toBeNull();
    }
    component.selectChartType('invalid');
    expect(component.chartType).toBe('doughnut');
    service.getRecords.and.returnValue(of([{ ...record, Amount: 0 }]));
    component.load();
    expect(component.chartError(component.charts[0].data)).toContain('nonzero');
    service.getRecords.and.returnValue(of([{ ...record, Amount: -1 }]));
    component.load();
    expect(component.chartError(component.charts[0].data)).toContain('negative');
    component.selectChartType('bar');
    expect(component.chartError(component.charts[0].data)).toBe('');
  });

  it('retains the selected currency when possible and updates after edits and deletes', async () => {
    const usd = { ...record, Currency: 'USD', Amount: 10 };
    service.getRecords.and.returnValue(of([record, usd]));
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.selectCurrency('currency:USD');
    component.editRecord(1);
    component.editForm.patchValue({ amount: 25 });
    component.confirmationCode.setValue('12345678901234');
    await fixture.whenStable();
    service.updateRecord.and.returnValue(of([record, { ...usd, Amount: 25 }]));
    component.saveEdit();
    expect(component.selectedCurrency).toBe('currency:USD');
    expect(component.charts[0].data).toEqual([{ name: '02/01/2026', value: 25 }]);
    expect(component.spendTotals.find((total) => total.currency === 'USD')?.value).toBe('25');
    component.requestDelete(1);
    component.confirmationCode.setValue('12345678901234');
    await fixture.whenStable();
    service.deleteRecord.and.returnValue(of([record]));
    component.deleteRecord();
    expect(component.selectedCurrency).toBe('all');
    expect(component.charts[0].data).toEqual([{ name: '02/01/2026', value: 12.5 }]);
    expect(component.spendTotals.some((total) => total.currency === 'USD')).toBeFalse();
  });

  it('does not submit incomplete or negative values', () => {
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    fixture.componentInstance.form.patchValue({ amount: -1 });
    fixture.componentInstance.submit();
    expect(service.addRecord).not.toHaveBeenCalled();
  });

  it('requires reloading after a failed save before another submission', () => {
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.form.setValue({ date: record.Date, place: record.Place, amount: record.Amount, currency: record.Currency, purpose: record['Spend Purpose'], payment: record['Mode Of Payment'] });
    service.addRecord.and.returnValue(throwError(() => new Error('Save failed.')));
    component.submit();
    component.submit();
    expect(service.addRecord).toHaveBeenCalledTimes(1);
    expect(component.saveError).toContain('Reload and check');
    component.load();
    expect(component.saveError).toBe('');
    expect(component.form.controls.place.value).toBe('Shop');
  });

  it('edits the correct record after sorting and requires a verified code', async () => {
    const newer = { ...record, Date: '2026-03-01', Place: 'Market' };
    service.getRecords.and.returnValue(of([record, newer]));
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const edit = fixture.nativeElement.querySelector('app-responsive-table .grid-action') as HTMLButtonElement;
    edit.click();
    fixture.detectChanges();
    expect(component.editingIndex).toBe(1);
    component.editForm.patchValue({ place: 'Updated' });
    component.saveEdit();
    expect(service.updateRecord).not.toHaveBeenCalled();
    component.confirmationCode.setValue('12345678901234');
    await fixture.whenStable();
    service.updateRecord.and.returnValue(of([record, { ...newer, Place: 'Updated' }]));
    component.saveEdit();
    expect(service.updateRecord).toHaveBeenCalledOnceWith(1, [record, newer], { ...newer, Place: 'Updated' });
    expect(component.editingIndex).toBeNull();
    expect(component.records[1].Place).toBe('Updated');
  });

  it('centers content-sized edit and delete dialogs and scrolls them when needed', () => {
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.grid-action') as HTMLButtonElement).click();
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('[role="dialog"]') as HTMLElement;
    const bounds = dialog.getBoundingClientRect();
    expect(bounds.height).toBeLessThan(window.innerHeight);
    expect(Math.abs(bounds.top - (window.innerHeight - bounds.bottom))).toBeLessThan(2);
    const form = dialog.querySelector('form') as HTMLFormElement;
    form.style.display = 'none';
    expect(dialog.getBoundingClientRect().height).toBeLessThan(bounds.height - 10);
    form.style.display = '';
    const content = document.createElement('div');
    content.style.height = `${window.innerHeight * 2}px`;
    dialog.appendChild(content);
    expect(dialog.getBoundingClientRect().height).toBeLessThan(window.innerHeight);
    dialog.scrollTop = 100;
    expect(dialog.scrollTop).toBeGreaterThan(0);
    (dialog.querySelector('[aria-label="Close dialog"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.grid-action.delete-action') as HTMLButtonElement).click();
    fixture.detectChanges();
    const deleteDialog = fixture.nativeElement.querySelector('[role="dialog"]') as HTMLElement;
    expect(deleteDialog.classList.contains('edit-modal')).toBeFalse();
    const deleteBounds = deleteDialog.getBoundingClientRect();
    expect(deleteBounds.height).toBeLessThan(window.innerHeight);
    expect(Math.abs(deleteBounds.top - (window.innerHeight - deleteBounds.bottom))).toBeLessThan(2);
    const confirmation = deleteDialog.querySelector<HTMLElement>('.confirmation-field')!;
    confirmation.style.display = 'none';
    expect(deleteDialog.getBoundingClientRect().height).toBeLessThan(deleteBounds.height - 10);
    confirmation.style.display = '';
    const extraContent = document.createElement('div');
    extraContent.style.height = `${window.innerHeight * 2}px`;
    deleteDialog.appendChild(extraContent);
    expect(deleteDialog.getBoundingClientRect().height).toBeLessThan(window.innerHeight);
    deleteDialog.scrollTop = 100;
    expect(deleteDialog.scrollTop).toBeGreaterThan(0);
  });

  it('uses themed raised and focused styles for edit dialog controls', async () => {
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    (host.querySelector('.grid-action') as HTMLButtonElement).click();
    fixture.detectChanges();
    const close = host.querySelector<HTMLButtonElement>('.modal-close')!;
    const cancel = host.querySelector<HTMLButtonElement>('.edit-modal .modal-actions button[type="button"]')!;
    const save = host.querySelector<HTMLButtonElement>('.edit-modal .modal-actions button[type="submit"]')!;
    expect(save.disabled).toBeTrue();
    expect(cancel.querySelector('svg')).not.toBeNull();
    expect(save.querySelector('svg')).not.toBeNull();
    fixture.componentInstance.confirmationCode.setValue('12345678901234');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(save.disabled).toBeFalse();
    close.blur();
    [close, cancel, save].forEach((button) => button.style.transition = 'none');
    host.style.setProperty('--box-shadow', 'rgb(10, 20, 30) 1px 1px 1px');
    host.style.setProperty('--box-shadow-inset', 'rgb(30, 40, 50) 1px 1px 1px inset');

    for (const [background, foreground, accent] of [
      ['rgb(240, 240, 240)', 'rgb(30, 30, 30)', 'rgb(0, 100, 50)'],
      ['rgb(30, 30, 30)', 'rgb(240, 240, 240)', 'rgb(100, 220, 150)']
    ]) {
      host.style.setProperty('--bg-color', background);
      host.style.setProperty('--black', foreground);
      host.style.setProperty('--green', accent);
      for (const button of [close, cancel, save]) {
        expect(getComputedStyle(button).backgroundColor).toBe(background);
        expect(getComputedStyle(button).boxShadow).toContain('rgb(10, 20, 30)');
      }
      expect(getComputedStyle(close).color).toBe(foreground);
      expect(getComputedStyle(cancel).color).toBe(foreground);
      expect(getComputedStyle(save).color).toBe(accent);
    }
    expect(getComputedStyle(close).borderRadius).toBe('50%');
    for (const button of [close, cancel, save]) {
      button.focus();
      expect(button.matches(':focus-visible')).toBeTrue();
      expect(getComputedStyle(button).boxShadow).toContain('inset');
      expect(getComputedStyle(button).color).toBe('rgb(100, 220, 150)');
    }
  });

  it('uses matching themed actions in the delete dialog and requires confirmation', async () => {
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    (host.querySelector('.grid-action.delete-action') as HTMLButtonElement).click();
    fixture.detectChanges();
    const dialog = host.querySelector<HTMLElement>('[role="dialog"]')!;
    const cancel = dialog.querySelector<HTMLButtonElement>('.modal-actions button:not(.delete-confirm)')!;
    const remove = dialog.querySelector<HTMLButtonElement>('.delete-confirm')!;
    expect(dialog.getAttribute('aria-describedby')).toBe('spend-delete-description');
    expect(dialog.querySelector('#spend-delete-description')?.textContent).toContain('This cannot be undone.');
    expect(remove.disabled).toBeTrue();
    expect(remove.textContent).toContain('Delete spend record');
    expect(cancel.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(remove.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    const actions = dialog.querySelector<HTMLElement>('.modal-actions')!;
    expect(Math.abs(actions.getBoundingClientRect().right - remove.getBoundingClientRect().right)).toBeLessThan(2);

    fixture.componentInstance.confirmationCode.setValue('12345678901234');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(remove.disabled).toBeFalse();
    [cancel, remove].forEach((button) => button.style.transition = 'none');
    host.style.setProperty('--box-shadow', 'rgb(10, 20, 30) 1px 1px 1px');
    for (const [background, foreground, accent] of [
      ['rgb(240, 240, 240)', 'rgb(30, 30, 30)', 'rgb(0, 100, 50)'],
      ['rgb(30, 30, 30)', 'rgb(240, 240, 240)', 'rgb(100, 220, 150)']
    ]) {
      host.style.setProperty('--bg-color', background);
      host.style.setProperty('--black', foreground);
      host.style.setProperty('--green', accent);
      for (const button of [cancel, remove]) {
        expect(getComputedStyle(button).backgroundColor).toBe(background);
        expect(getComputedStyle(button).boxShadow).toContain('rgb(10, 20, 30)');
      }
      expect(getComputedStyle(cancel).color).toBe(foreground);
      expect(getComputedStyle(remove).color).toBe(accent);
    }

    service.deleteRecord.and.returnValue(of([]));
    remove.click();
    expect(service.deleteRecord).toHaveBeenCalledOnceWith(0, [record]);
    fixture.detectChanges();
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });

  it('does not delete without a correct code and resets verification when cancelled', async () => {
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.requestDelete(0);
    confirmation.verify.and.resolveTo(false);
    component.confirmationCode.setValue('12345678901234');
    await fixture.whenStable();
    component.deleteRecord();
    expect(service.deleteRecord).not.toHaveBeenCalled();
    expect(component.isCodeIncorrect).toBeTrue();
    confirmation.verify.and.resolveTo(true);
    component.confirmationCode.setValue('12345678901235');
    await fixture.whenStable();
    component.closeDialog();
    component.requestDelete(0);
    component.deleteRecord();
    expect(service.deleteRecord).not.toHaveBeenCalled();
    component.confirmationCode.setValue('12345678901234');
    await fixture.whenStable();
    service.deleteRecord.and.returnValue(of([]));
    component.deleteRecord();
    expect(service.deleteRecord).toHaveBeenCalledOnceWith(0, [record]);
    expect(component.records).toEqual([]);
  });

  it('targets the original record when deleting from a later sorted page', async () => {
    const records = Array.from({ length: 7 }, (_, index) => ({
      ...record, Date: `2026-01-0${index + 1}`, Place: `Shop ${index + 1}`, Amount: index + 10.5,
      Currency: `CUR${index}`, 'Spend Purpose': `Purpose ${index}`, 'Mode Of Payment': `Payment ${index}`
    }));
    service.getRecords.and.returnValue(of(records));
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    (host.querySelector('[aria-label="Next page"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    (host.querySelector('.delete-action') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.deletingIndex).toBe(1);
    const details = Array.from(host.querySelectorAll('.delete-record-details > div')).map((item) => [
      item.querySelector('dt')?.textContent?.trim(), item.querySelector('dd')?.textContent?.trim()
    ]);
    expect(details).toEqual([
      ['Date', '02/01/2026'], ['Place', 'Shop 2'], ['Amount', '11.5'],
      ['Currency', 'CUR1'], ['Spend purpose', 'Purpose 1'], ['Mode of payment', 'Payment 1']
    ]);
    fixture.componentInstance.confirmationCode.setValue('12345678901234');
    await fixture.whenStable();
    service.deleteRecord.and.returnValue(of(records.filter((_, index) => index !== 1)));
    fixture.componentInstance.deleteRecord();
    expect(service.deleteRecord).toHaveBeenCalledOnceWith(1, records);
  });

  it('surfaces code verification failures without allowing a change', async () => {
    confirmation.verify.and.rejectWith(new Error('Unavailable'));
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    fixture.componentInstance.requestDelete(0);
    fixture.componentInstance.confirmationCode.setValue('12345678901234');
    await fixture.whenStable();
    expect(fixture.componentInstance.codeError).toContain('unavailable');
    fixture.componentInstance.deleteRecord();
    expect(service.deleteRecord).not.toHaveBeenCalled();
  });

  it('ignores a verification result after the dialog is closed', async () => {
    const fixture = TestBed.createComponent(SpendTrackerComponent);
    fixture.detectChanges();
    let resolve!: (valid: boolean) => void;
    confirmation.verify.and.returnValue(new Promise<boolean>((done) => resolve = done));
    const component = fixture.componentInstance;
    component.requestDelete(0);
    component.confirmationCode.setValue('12345678901234');
    component.closeDialog();
    component.requestDelete(0);
    resolve(true);
    await fixture.whenStable();
    expect(component.confirmed).toBeFalse();
  });
});
