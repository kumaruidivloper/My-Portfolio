import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SpendTrackerService } from './spend-tracker.service';

describe('SpendTrackerService', () => {
  const url = 'https://64b76091df0839c97e168d79.mockapi.io/bank';
  const record = {
    Date: '2026-01-02', Place: 'Shop', Amount: 12.5, Currency: 'AUD',
    'Spend Purpose': 'Food', 'Mode Of Payment': 'Card'
  };
  const document = {
    id: '12', name: 'Spend Tracker', title: 'Spend Tracker', description: 'Spend records',
    type: 'SpendTracker', spendRecords: [record], extra: 'preserve'
  };
  let service: SpendTrackerService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    service = TestBed.inject(SpendTrackerService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('creates a separate resource only on first submission and accepts its assigned ID', () => {
    service.addRecord(record).subscribe((records) => expect(records).toEqual([record]));
    http.expectOne(url).flush([{ id: '1', transfers: [] }]);
    const create = http.expectOne(url);
    expect(create.request.method).toBe('POST');
    expect(create.request.body.id).toBeUndefined();
    expect(create.request.body.spendRecords).toEqual([record]);
    create.flush(document);
  });

  it('reloads and appends to the assigned resource while preserving existing fields', () => {
    const next = { ...record, Place: 'Market' };
    service.addRecord(next).subscribe((records) => expect(records).toEqual([record, next]));
    http.expectOne(url).flush([{ id: '1', transfers: [] }, document]);
    const save = http.expectOne(`${url}/12`);
    expect(save.request.method).toBe('PUT');
    expect(save.request.body).toEqual({ ...document, spendRecords: [record, next] });
    save.flush(save.request.body);
  });

  it('does not save when the tracker is malformed or duplicated', () => {
    for (const response of [[{ ...document, spendRecords: 'bad' }], [document, document]]) {
      let error: unknown;
      service.addRecord(record).subscribe({ error: (result: unknown) => error = result });
      http.expectOne(url).flush(response);
      expect(error).toEqual(jasmine.any(Error));
      http.expectNone((request) => request.method !== 'GET');
    }
  });

  it('reports a response that has lost records rather than reporting success', () => {
    let error: unknown;
    service.addRecord(record).subscribe({ error: (result: unknown) => error = result });
    http.expectOne(url).flush([document]);
    http.expectOne(`${url}/12`).flush(document);
    expect(error).toEqual(jasmine.any(Error));
  });

  it('updates only the selected record, preserving other records and extra fields', () => {
    const other = { ...record, Place: 'Other' };
    const original = [record, other];
    const latest = { ...document, spendRecords: [{ ...record, extra: 'keep' }, other] };
    const updated = { ...record, Amount: 20 };
    const expected = [{ ...updated, extra: 'keep' }, other];
    service.updateRecord(0, original, updated).subscribe((records) => {
      expect(records).toEqual(expected);
    });
    http.expectOne(url).flush([latest]);
    const save = http.expectOne(`${url}/12`);
    expect(save.request.body).toEqual({ ...latest, spendRecords: expected });
    save.flush(save.request.body);
  });

  it('deletes only the selected record and preserves other fields', () => {
    const other = { ...record, Place: 'Other' };
    const latest = { ...document, spendRecords: [record, other] };
    service.deleteRecord(1, [record, other]).subscribe((records) => expect(records).toEqual([record]));
    http.expectOne(url).flush([latest]);
    const save = http.expectOne(`${url}/12`);
    expect(save.request.body).toEqual({ ...latest, spendRecords: [record] });
    save.flush(save.request.body);
  });

  it('rejects edits and deletes when records have changed or disappeared', () => {
    for (const latest of [[{ ...record, Place: 'Changed' }], [], [record, record]]) {
      for (const operation of ['edit', 'delete']) {
        let error: unknown;
        const request = operation === 'edit'
          ? service.updateRecord(0, [record], record) : service.deleteRecord(0, [record]);
        request.subscribe({ error: (result: unknown) => error = result });
        http.expectOne(url).flush([{ ...document, spendRecords: latest }]);
        expect(error).toEqual(jasmine.any(Error));
        http.expectNone(`${url}/12`);
      }
    }
  });
});
