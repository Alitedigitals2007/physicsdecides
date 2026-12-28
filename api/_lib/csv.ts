import * as XLSX from 'xlsx';
import { Res } from './response';

export interface CsvColumn {
  key: string;
  label: string;
}

export function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str: string;
  if (value instanceof Date) str = value.toISOString();
  else if (typeof value === 'object') str = JSON.stringify(value);
  else str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv(columns: CsvColumn[], rows: Record<string, unknown>[]): string {
  const lines = [columns.map((c) => csvEscape(c.label)).join(',')];
  for (const row of rows) {
    lines.push(columns.map((c) => csvEscape(row[c.key])).join(','));
  }
  return lines.join('\r\n');
}

export function sendCsv(
  res: Res,
  filename: string,
  columns: CsvColumn[],
  rows: Record<string, unknown>[]
) {
  res.writeHead(200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${filename}"`,
  });
  res.end(toCsv(columns, rows));
}

export function toXlsxBuffer(
  columns: CsvColumn[],
  rows: Record<string, unknown>[],
  sheetName = 'Sheet1'
): Buffer {
  const data = rows.map((row) => {
    const obj: Record<string, unknown> = {};
    for (const col of columns) {
      const value = row[col.key];
      if (value === null || value === undefined) obj[col.label] = '';
      else if (value instanceof Date) obj[col.label] = value.toISOString();
      else if (typeof value === 'object') obj[col.label] = JSON.stringify(value);
      else obj[col.label] = value;
    }
    return obj;
  });
  const worksheet = XLSX.utils.json_to_sheet(data, {
    header: columns.map((c) => c.label),
  });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, (sheetName || 'Sheet1').slice(0, 31));
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

export function sendXlsx(
  res: Res,
  filename: string,
  columns: CsvColumn[],
  rows: Record<string, unknown>[],
  sheetName = 'Sheet1'
) {
  const buffer = toXlsxBuffer(columns, rows, sheetName);
  res.writeHead(200, {
    'Content-Type':
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Content-Length': String(buffer.length),
  });
  res.end(buffer);
}
