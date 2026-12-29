import * as XLSX from 'xlsx';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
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

export async function sendPdf(
  res: Res,
  filename: string,
  columns: CsvColumn[],
  rows: Record<string, unknown>[],
  title = 'Report'
) {
  const PAGE_WIDTH = 595.28;
  const PAGE_HEIGHT = 841.89;
  const MARGIN = 40;
  const usable = PAGE_WIDTH - MARGIN * 2;
  const colWidth = usable / Math.max(columns.length, 1);

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const sanitize = (value: unknown): string => {
    let str: string;
    if (value === null || value === undefined) str = '';
    else if (value instanceof Date) str = value.toISOString();
    else if (typeof value === 'object') str = JSON.stringify(value);
    else str = String(value);
    return str.replace(/[^\x20-\x7E]/g, '?');
  };

  const fit = (text: string, width: number, f: typeof font, size: number): string => {
    if (text.length <= 1 || f.widthOfTextAtSize(text, size) <= width) return text;
    const half = Math.max(Math.floor(text.length / 2), 1);
    const left = fit(text.slice(0, half), width, f, size);
    const right = fit(text.slice(half), width, f, size);
    return left.endsWith('?') ? left : `${left}…`;
  };

  const headerY = PAGE_HEIGHT - MARGIN - 14;

  const drawHeader = (page: any, y: number): number => {
    columns.forEach((col, i) => {
      page.drawText(fit(col.label, colWidth - 8, bold, 9), {
        x: MARGIN + i * colWidth,
        y,
        size: 9,
        font: bold,
        color: rgb(0.15, 0.25, 0.45),
      });
    });
    page.drawLine({
      start: { x: MARGIN, y: y - 6 },
      end: { x: PAGE_WIDTH - MARGIN, y: y - 6 },
      thickness: 0.8,
      color: rgb(0.75, 0.8, 0.9),
    });
    return y - 14;
  };

  let page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  page.drawText(title, {
    x: MARGIN,
    y: PAGE_HEIGHT - MARGIN,
    size: 16,
    font: bold,
    color: rgb(0.1, 0.15, 0.35),
  });
  let y = drawHeader(page, headerY);

  for (const row of rows) {
    if (y < MARGIN + 24) {
      page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      y = drawHeader(page, headerY);
    }
    columns.forEach((col, i) => {
      page.drawText(fit(sanitize(row[col.key]), colWidth - 8, font, 9), {
        x: MARGIN + i * colWidth,
        y,
        size: 9,
        font,
        color: rgb(0.2, 0.25, 0.35),
      });
    });
    y -= 16;
  }

  const bytes = await doc.save();
  res.writeHead(200, {
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Content-Length': String(bytes.length),
  });
  res.end(bytes);
}
