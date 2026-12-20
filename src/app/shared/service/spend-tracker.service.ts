import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { map, Observable, switchMap } from 'rxjs';
import { PF_DATA_API_URL } from '../../service/api-resource-urls';

export interface SpendRecord {
  Date: string;
  Place: string;
  Amount: number;
  Currency: string;
  'Spend Purpose': string;
  'Mode Of Payment': string;
}

interface SpendDocument {
  id: string;
  name: string;
  title: string;
  description: string;
  type: string;
  spendRecords: SpendRecord[];
  [key: string]: unknown;
}

const NAME = 'Spend Tracker';
const TYPE = 'SpendTracker';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSpendRecord(value: unknown): value is SpendRecord {
  return isRecord(value)
    && typeof value['Date'] === 'string'
    && typeof value['Place'] === 'string'
    && typeof value['Amount'] === 'number' && Number.isFinite(value['Amount'])
    && typeof value['Currency'] === 'string'
    && typeof value['Spend Purpose'] === 'string'
    && typeof value['Mode Of Payment'] === 'string';
}

function sameSpendRecord(left: SpendRecord, right: SpendRecord): boolean {
  return left.Date === right.Date && left.Place === right.Place && left.Amount === right.Amount
    && left.Currency === right.Currency && left['Spend Purpose'] === right['Spend Purpose']
    && left['Mode Of Payment'] === right['Mode Of Payment'];
}

function parseDocument(value: unknown): SpendDocument {
  if (!isRecord(value) || typeof value['id'] !== 'string' || !value['id']
    || value['name'] !== NAME || value['type'] !== TYPE
    || typeof value['title'] !== 'string' || typeof value['description'] !== 'string'
    || !Array.isArray(value['spendRecords']) || !value['spendRecords'].every(isSpendRecord)) {
    throw new Error('The spend tracker resource has invalid fields. Check the MockAPI bank schema.');
  }
  return value as SpendDocument;
}

@Injectable({ providedIn: 'root' })
export class SpendTrackerService {
  constructor(private readonly http: HttpClient) {}

  private findDocument(): Observable<SpendDocument | null> {
    return this.http.get<unknown>(PF_DATA_API_URL).pipe(map((response) => {
      if (!Array.isArray(response) || !response.every(isRecord)) {
        throw new Error('The bank service returned an unexpected response.');
      }
      const matches = response.filter((item) => item['name'] === NAME || item['type'] === TYPE);
      if (matches.length > 1) {
        throw new Error('Multiple spend tracker resources were found. Resolve the duplicates before continuing.');
      }
      return matches.length ? parseDocument(matches[0]) : null;
    }));
  }

  getRecords(): Observable<SpendRecord[]> {
    return this.findDocument().pipe(map((document) => document?.spendRecords ?? []));
  }

  addRecord(record: SpendRecord): Observable<SpendRecord[]> {
    if (!isSpendRecord(record)) {
      throw new Error('The spend record has invalid fields.');
    }
    return this.findDocument().pipe(switchMap((document) => {
      const body = document
        ? { ...document, spendRecords: [...document.spendRecords, record] }
        : { name: NAME, title: NAME, description: 'Spend records', type: TYPE, spendRecords: [record] };
      return this.saveDocument(body, document?.id);
    }));
  }

  updateRecord(index: number, original: readonly SpendRecord[], updated: SpendRecord): Observable<SpendRecord[]> {
    if (!isSpendRecord(updated)) {
      throw new Error('The spend record has invalid fields.');
    }
    return this.changeRecord(index, original, updated);
  }

  deleteRecord(index: number, original: readonly SpendRecord[]): Observable<SpendRecord[]> {
    return this.changeRecord(index, original);
  }

  private changeRecord(index: number, original: readonly SpendRecord[], updated?: SpendRecord): Observable<SpendRecord[]> {
    return this.findDocument().pipe(switchMap((document) => {
      if (!document || !Number.isInteger(index) || index < 0 || index >= original.length
        || document.spendRecords.length !== original.length
        || document.spendRecords.some((record, i) => !sameSpendRecord(record, original[i]))) {
        throw new Error('Spend records changed since the dialog opened.');
      }
      const spendRecords = updated
        ? document.spendRecords.map((record, i) => i === index ? { ...record, ...updated } : record)
        : document.spendRecords.filter((_, i) => i !== index);
      return this.saveDocument({ ...document, spendRecords }, document.id);
    }));
  }

  private saveDocument(body: { spendRecords: SpendRecord[] }, id?: string): Observable<SpendRecord[]> {
    const request = id
      ? this.http.put<unknown>(`${PF_DATA_API_URL}/${encodeURIComponent(id)}`, body)
      : this.http.post<unknown>(PF_DATA_API_URL, body);
    return request.pipe(map((response) => {
      const saved = parseDocument(response).spendRecords;
      if (saved.length !== body.spendRecords.length
        || saved.some((item, index) => !sameSpendRecord(item, body.spendRecords[index]))) {
        throw new Error('The saved spend records did not match the request.');
      }
      return saved;
    }));
  }
}
