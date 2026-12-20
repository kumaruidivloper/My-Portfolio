import { ChangeDetectorRef, Component, DestroyRef, ElementRef, HostListener, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ValidatorFn, Validators } from '@angular/forms';
import { finalize, Observable } from 'rxjs';
import { Color, LegendPosition } from '@swimlane/ngx-charts';
import { CHART_TYPE_OPTIONS, ChartDatum, ChartType, chartColorScheme, formatCompactAxisValue, isChartType, toLineChartSeries } from '../../model/chart-type';
import { memoizeLast } from '../../model/memoize';
import { isOverlayOpen } from '../../service/escape-dismiss';
import { ResponsiveGridColumn, ResponsiveGridRow } from '../../shared/responsive-table/responsive-table.component';
import { ConfirmationCodeService } from '../../shared/service/confirmation-code.service';
import { SpendRecord, SpendTrackerService } from '../../shared/service/spend-tracker.service';
import { ValueMaskService } from '../../shared/service/value-mask.service';

const nonBlank: ValidatorFn = (control) =>
  typeof control.value === 'string' && control.value.trim() ? null : { required: true };

const ALL_CURRENCIES = 'all';

const SPEND_GROUPINGS = [
  { value: 'Date', label: 'Date' },
  { value: 'Place', label: 'Place' },
  { value: 'Spend Purpose', label: 'Spend purpose' },
  { value: 'Mode Of Payment', label: 'Payment method' }
] as const;
type SpendGrouping = typeof SPEND_GROUPINGS[number]['value'];

interface SpendChart {
  value: string;
  label: string;
  data: ChartDatum[];
  colors: Color;
  lineData: ReturnType<typeof toLineChartSeries>;
}

function formatSpendDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) { return value; }
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    ? `${match[3]}/${match[2]}/${match[1]}`
    : value;
}

function dateSortKey(value: string): string {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : value;
}

function currencyValue(record: SpendRecord): string {
  return `currency:${record.Currency.trim().toUpperCase()}`;
}

function includeExistingOption(options: readonly string[], value: string): readonly string[] {
  return value && !options.includes(value) ? [...options, value] : options;
}

function createSpendForm() {
  return new FormGroup({
    date: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    place: new FormControl('', { nonNullable: true, validators: [nonBlank] }),
    amount: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
    currency: new FormControl('', { nonNullable: true, validators: [nonBlank] }),
    purpose: new FormControl('', { nonNullable: true, validators: [nonBlank] }),
    payment: new FormControl('', { nonNullable: true, validators: [nonBlank] })
  });
}

@Component({
  selector: 'app-spend-tracker',
  templateUrl: './spend-tracker.component.html',
  styleUrls: ['./spend-tracker.component.scss'],
  standalone: false
})
export class SpendTrackerComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  readonly scrollContainer = inject(ElementRef<HTMLElement>).nativeElement;
  readonly valueMask = inject(ValueMaskService);
  readonly form = createSpendForm();
  readonly editForm = createSpendForm();
  readonly confirmationCode = new FormControl('', {
    nonNullable: true, validators: [Validators.required, Validators.pattern(/^\d{14}$/)]
  });
  readonly chartTypes = CHART_TYPE_OPTIONS;
  readonly legendPosition = LegendPosition.Below;
  readonly groupings = SPEND_GROUPINGS;
  readonly spendCurrencies: readonly string[] = ['AUD', 'SGD', 'INR'];
  readonly spendPlaces: readonly string[] = ['Bengaluru', 'Chennai', 'Kumbakonam', 'Mayiladuthurai', 'Singapore', 'Sydney', 'Tirunelveli'];
  readonly spendPaymentMethods: readonly string[] = ['Credit card', 'Internet banking', 'Debit card', 'GPay', 'Paytm', 'Cash'];
  readonly formatAxis = formatCompactAxisValue;
  readonly formatDate = formatSpendDate;
  readonly formatAmount = (amount: number) => new Intl.NumberFormat(undefined, { maximumSignificantDigits: 15 }).format(amount);
  chartType: ChartType = 'bar';
  chartGrouping: SpendGrouping = 'Date';
  selectedCurrency = ALL_CURRENCIES;
  private readonly buildTotals = memoizeLast((records: SpendRecord[]) => {
    const symbols = new Map([['INR', '₹'], ['AUD', 'A$'], ['SGD', 'S$']]);
    const totals = new Map([...symbols.keys()].map((currency) => [currency, 0]));
    for (const record of records) {
      const currency = currencyValue(record).slice('currency:'.length);
      totals.set(currency, (totals.get(currency) ?? 0) + record.Amount);
    }
    const currencies = [
      ...symbols.keys(),
      ...[...totals.keys()].filter((currency) => !symbols.has(currency)).sort((a, b) => a.localeCompare(b))
    ];
    return currencies.map((currency) => {
      const amount = totals.get(currency)!;
      return {
        currency,
        label: currency || 'No currency',
        value: Number.isFinite(amount) ? `${symbols.get(currency) ?? ''}${this.formatAmount(amount)}` : null
      };
    });
  });
  private readonly buildCurrencyOptions = memoizeLast((records: SpendRecord[]) =>
    [
      { value: ALL_CURRENCIES, label: 'All currencies' },
      ...[...new Set(records.map(currencyValue))].sort((a, b) => a.localeCompare(b))
        .map((value) => ({ value, label: value.slice('currency:'.length) || '(No currency)' }))
    ]);
  private readonly buildChart = memoizeLast((records: SpendRecord[], currency: string, grouping: SpendGrouping, emptyLabel: string) => {
    const sums = new Map<string, number>();
    for (const record of records) {
      if (currencyValue(record) !== currency) { continue; }
      const value = record[grouping].trim();
      const key = grouping === 'Date' ? formatSpendDate(value) : value;
      sums.set(key, (sums.get(key) ?? 0) + record.Amount);
    }
    return [...sums].sort(([left], [right]) =>
      (grouping === 'Date' ? dateSortKey(left) : left)
        .localeCompare(grouping === 'Date' ? dateSortKey(right) : right, undefined, { numeric: true }))
      .map(([name, value]) => ({ name: name || emptyLabel, value }));
  });
  private readonly buildCharts = memoizeLast((records: SpendRecord[], selectedCurrency: string, grouping: SpendGrouping): SpendChart[] => {
    const categories = new Set(records
      .filter((record) => selectedCurrency === ALL_CURRENCIES || currencyValue(record) === selectedCurrency)
      .map((record) => grouping === 'Date' ? formatSpendDate(record[grouping].trim()) : record[grouping].trim()));
    let emptyLabel = '(Not specified)';
    while (categories.has(emptyLabel)) { emptyLabel += ' (empty)'; }
    return this.buildCurrencyOptions(records)
      .filter(({ value }) => value !== ALL_CURRENCIES && (selectedCurrency === ALL_CURRENCIES || value === selectedCurrency))
      .map(({ value, label }) => {
        const data = this.buildChart(records, value, grouping, emptyLabel);
        return {
          value, label, data,
          colors: chartColorScheme(data, 'transfers'),
          lineData: toLineChartSeries(data, `Spend (${label})`)
        };
      });
  });
  private readonly buildCombinedChart = memoizeLast((charts: SpendChart[], grouping: SpendGrouping) => {
    const categories = [...new Set(charts.flatMap(({ data }) => data.map(({ name }) => name)))]
      .sort((left, right) => (grouping === 'Date' ? dateSortKey(left) : left)
        .localeCompare(grouping === 'Date' ? dateSortKey(right) : right, undefined, { numeric: true }));
    const series = charts.map(({ label, data }) => ({
      name: label,
      values: new Map(data.map(({ name, value }) => [name, value]))
    }));
    return {
      bars: categories.map((name) => ({
        name,
        series: series.flatMap(({ name: currency, values }) =>
          values.has(name) ? [{ name: currency, value: values.get(name)! }] : [])
      })),
      lines: series.map(({ name, values }) => ({
        name,
        series: categories.map((category) => ({ name: category, value: values.get(category) ?? 0 }))
      })),
      colors: chartColorScheme(charts.map(({ label }) => ({ name: label, value: 0 })), 'transfers')
    };
  });
  readonly columns: ResponsiveGridColumn[] = [
    { key: 'dateDisplay', label: 'Date', sortable: true, sortKey: 'Date', sortValueKey: 'dateSort' },
    { key: 'Place', label: 'Place', sortable: true },
    { key: 'Amount', label: 'Amount', sortable: true, numeric: true },
    { key: 'Currency', label: 'Currency', sortable: true },
    { key: 'Spend Purpose', label: 'Spend purpose', sortable: true },
    { key: 'Mode Of Payment', label: 'Mode of payment', sortable: true },
    { key: 'actions', label: 'Actions', actions: true }
  ];
  records: SpendRecord[] = [];
  loading = false;
  saving = false;
  loadError = '';
  saveError = '';
  message = '';
  editingIndex: number | null = null;
  deletingIndex: number | null = null;
  isCodeVerifying = false;
  isCodeVerified = false;
  isCodeIncorrect = false;
  codeError = '';
  private verifiedCode = '';
  private codeAttempt = 0;
  private originalRecords: SpendRecord[] = [];

  constructor(
    private readonly service: SpendTrackerService,
    private readonly cdr: ChangeDetectorRef,
    private readonly confirmationService: ConfirmationCodeService
  ) {
    this.confirmationCode.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      void this.validateCode();
    });
    this.destroyRef.onDestroy(() => this.codeAttempt++);
  }

  get gridRows(): ResponsiveGridRow[] {
    return this.records.map((record, actionIndex) => {
      const dateDisplay = formatSpendDate(record.Date);
      return { ...record, dateDisplay, dateSort: dateSortKey(dateDisplay), actionIndex };
    });
  }

  get currencyOptions() { return this.buildCurrencyOptions(this.records); }
  get spendTotals() { return this.buildTotals(this.records); }
  get editCurrencyOptions(): readonly string[] {
    const currency = this.editingIndex === null ? '' : this.records[this.editingIndex].Currency;
    return includeExistingOption(this.spendCurrencies, currency);
  }
  get editPlaceOptions(): readonly string[] {
    const place = this.editingIndex === null ? '' : this.records[this.editingIndex].Place;
    const options = includeExistingOption(this.spendPlaces, place);
    return options === this.spendPlaces
      ? options
      : [...options].sort((a, b) => a.trim().localeCompare(b.trim(), undefined, { sensitivity: 'base' }));
  }
  get editPaymentOptions(): readonly string[] {
    const payment = this.editingIndex === null ? '' : this.records[this.editingIndex]['Mode Of Payment'];
    return includeExistingOption(this.spendPaymentMethods, payment);
  }
  get charts() { return this.buildCharts(this.records, this.selectedCurrency, this.chartGrouping); }
  get combinedChart() { return this.buildCombinedChart(this.charts, this.chartGrouping); }
  get showCombinedChart(): boolean {
    return this.charts.length > 1 && (this.chartType === 'bar' || this.chartType === 'line');
  }
  get combinedError(): string {
    return this.charts.map(({ data }) => this.chartError(data)).find((error) => error !== '') ?? '';
  }
  get chartGroupingLabel(): string {
    return this.groupings.find(({ value }) => value === this.chartGrouping)!.label;
  }
  chartError(data: readonly ChartDatum[]): string {
    if (data.some(({ value }) => !Number.isFinite(value))) {
      return 'These amounts are too large to chart accurately.';
    }
    if ((this.chartType === 'pie' || this.chartType === 'doughnut')
      && data.some(({ value }) => value < 0)) {
      return 'Pie and doughnut charts cannot display negative totals. Choose a bar or line chart.';
    }
    if ((this.chartType === 'pie' || this.chartType === 'doughnut')
      && data.every(({ value }) => value === 0)) {
      return 'Pie and doughnut charts need at least one nonzero total.';
    }
    return '';
  }

  selectCurrency(value: string): void {
    if (this.currencyOptions.some((option) => option.value === value)) { this.selectedCurrency = value; }
  }

  selectGrouping(value: string): void {
    const grouping = this.groupings.find((option) => option.value === value);
    if (grouping) { this.chartGrouping = grouping.value; }
  }

  selectChartType(value: string): void {
    if (isChartType(value)) { this.chartType = value; }
  }

  get confirmed(): boolean {
    return this.isCodeVerified && !this.isCodeVerifying && this.confirmationCode.valid
      && this.verifiedCode === this.confirmationCode.value;
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.loadError = '';
    this.service.getRecords().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => { this.loading = false; this.cdr.markForCheck(); })
    ).subscribe({
      next: (records) => {
        this.setRecords(records);
        this.saveError = '';
      },
      error: (error: unknown) => { this.loadError = this.errorMessage(error, 'Could not load spend records.'); }
    });
  }

  submit(): void {
    if (this.form.invalid || this.loading || this.saving || this.loadError || this.saveError) {
      this.form.markAllAsTouched();
      return;
    }
    const record = this.formRecord(this.form);
    if (!record) {
      this.saveError = 'Enter a valid amount.';
      return;
    }
    this.persist(this.service.addRecord(record), 'Spend record added.', true);
  }

  editRecord(index: number): void {
    const record = this.records[index];
    if (!record || this.saving || this.saveError) { return; }
    this.closeDialog();
    this.originalRecords = this.records.map((item) => ({ ...item }));
    this.editingIndex = index;
    this.editForm.reset({
      date: record.Date, place: record.Place, amount: record.Amount, currency: record.Currency,
      purpose: record['Spend Purpose'], payment: record['Mode Of Payment']
    });
  }

  requestDelete(index: number): void {
    if (!this.records[index] || this.saving || this.saveError) { return; }
    this.closeDialog();
    this.originalRecords = this.records.map((item) => ({ ...item }));
    this.deletingIndex = index;
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (!isOverlayOpen() && (this.editingIndex !== null || this.deletingIndex !== null)) {
      this.closeDialog();
    }
  }

  closeDialog(): void {
    if (this.saving) { return; }
    this.editingIndex = null;
    this.deletingIndex = null;
    this.originalRecords = [];
    this.codeAttempt++;
    this.confirmationCode.reset('', { emitEvent: false });
    this.isCodeVerifying = false;
    this.isCodeVerified = false;
    this.isCodeIncorrect = false;
    this.verifiedCode = '';
    this.codeError = '';
  }

  reloadAfterError(): void {
    this.closeDialog();
    this.load();
  }

  saveEdit(): void {
    if (this.editingIndex === null || this.saving || this.saveError || !this.confirmed) { return; }
    if (this.editForm.invalid) { this.editForm.markAllAsTouched(); return; }
    const record = this.formRecord(this.editForm);
    if (!record) { this.codeError = 'Enter a valid amount.'; return; }
    this.persist(this.service.updateRecord(this.editingIndex, this.originalRecords, record), 'Spend record updated.');
  }

  deleteRecord(): void {
    if (this.deletingIndex === null || this.saving || this.saveError || !this.confirmed) { return; }
    this.persist(this.service.deleteRecord(this.deletingIndex, this.originalRecords), 'Spend record deleted.');
  }

  private async validateCode(): Promise<void> {
    const attempt = ++this.codeAttempt;
    const code = this.confirmationCode.value;
    this.isCodeVerified = false;
    this.isCodeIncorrect = false;
    this.isCodeVerifying = false;
    this.verifiedCode = '';
    this.codeError = '';
    if (this.confirmationCode.invalid) { return; }
    this.isCodeVerifying = true;
    try {
      const valid = await this.confirmationService.verify(code);
      if (attempt !== this.codeAttempt) { return; }
      this.isCodeVerified = valid;
      this.isCodeIncorrect = !valid;
      this.verifiedCode = valid ? code : '';
    } catch {
      if (attempt !== this.codeAttempt) { return; }
      this.codeError = 'Code verification is unavailable. Please try again.';
    } finally {
      if (attempt === this.codeAttempt) {
        this.isCodeVerifying = false;
        this.cdr.markForCheck();
      }
    }
  }

  private formRecord(form: ReturnType<typeof createSpendForm>): SpendRecord | null {
    const value = form.getRawValue();
    if (value.amount === null || !Number.isFinite(value.amount)) { return null; }
    return {
      Date: value.date, Place: value.place.trim(), Amount: value.amount,
      Currency: value.currency.trim().toUpperCase(), 'Spend Purpose': value.purpose.trim(),
      'Mode Of Payment': value.payment.trim()
    };
  }

  private persist(request: Observable<SpendRecord[]>, message: string, adding = false): void {
    this.saving = true;
    this.saveError = '';
    this.message = '';
    this.confirmationCode.disable({ emitEvent: false });
    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.saving = false;
        this.confirmationCode.enable({ emitEvent: false });
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: (records) => {
        this.setRecords(records);
        if (adding) { this.form.reset(); }
        this.saving = false;
        this.closeDialog();
        this.message = message;
      },
      error: (error: unknown) => {
        this.saveError = `${this.errorMessage(error, 'Could not save the spend record.')} Reload and check the records before retrying.`;
      }
    });
  }

  private errorMessage(error: unknown, fallback: string): string {
    return error instanceof Error && error.name === 'Error' ? error.message : fallback;
  }

  private setRecords(records: SpendRecord[]): void {
    this.records = records;
    if (!this.currencyOptions.some(({ value }) => value === this.selectedCurrency)) {
      this.selectedCurrency = ALL_CURRENCIES;
    }
  }
}
