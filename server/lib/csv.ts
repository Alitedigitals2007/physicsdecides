import * as XLSX from 'xlsx';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { PDFFont, PDFPage } from 'pdf-lib';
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

const PDF_PAGE = {
  width: 595.28,
  height: 841.89,
  margin: 40,
  headerHeight: 92,
  continuationHeight: 46,
  footerTop: 46,
  rowHeight: 20,
  tableHeaderHeight: 22,
  positionHeaderHeight: 22,
};

const PDF_COLORS = {
  brand950: rgb(18 / 255, 28 / 255, 71 / 255),
  brand900: rgb(27 / 255, 45 / 255, 114 / 255),
  brand800: rgb(28 / 255, 49 / 255, 145 / 255),
  brand600: rgb(37 / 255, 71 / 255, 224 / 255),
  brand500: rgb(59 / 255, 102 / 255, 245 / 255),
  brand400: rgb(96 / 255, 140 / 255, 255 / 255),
  brand50: rgb(238 / 255, 244 / 255, 255 / 255),
  accent: rgb(34 / 255, 211 / 255, 238 / 255),
  ink900: rgb(28 / 255, 32 / 255, 52 / 255),
  ink700: rgb(65 / 255, 73 / 255, 101 / 255),
  ink500: rgb(104 / 255, 116 / 255, 154 / 255),
  ink200: rgb(217 / 255, 222 / 255, 235 / 255),
  ink100: rgb(236 / 255, 238 / 255, 246 / 255),
  ink50: rgb(246 / 255, 247 / 255, 251 / 255),
  white: rgb(1, 1, 1),
  amber400: rgb(251 / 255, 191 / 255, 36 / 255),
  amber200: rgb(253 / 255, 230 / 255, 138 / 255),
  amber50: rgb(255 / 255, 251 / 255, 235 / 255),
  amber900: rgb(120 / 255, 53 / 255, 15 / 255),
};

const PDF_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface PdfFonts {
  regular: PDFFont;
  bold: PDFFont;
}

export interface PdfSummaryMetric {
  label: string;
  value: unknown;
}

export interface PdfReportOptions {
  generatedAt?: Date;
  summary?: PdfSummaryMetric[];
  undecidedByPosition?: Record<string, number>;
}

function pad2(value: number) {
  return String(value).padStart(2, '0');
}

function formatPdfCellDate(date: Date): string {
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())} ${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}`;
}

function formatPdfTimestamp(date: Date): string {
  if (Number.isNaN(date.getTime())) return '';
  return `${pad2(date.getUTCDate())} ${PDF_MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}, ${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())} UTC`;
}

function normalizePdfText(value: unknown): string {
  if (value === null || value === undefined) return '';
  let text: string;
  if (value instanceof Date) text = formatPdfCellDate(value);
  else if (typeof value === 'object') {
    try {
      text = JSON.stringify(value);
    } catch {
      text = String(value);
    }
  } else {
    text = String(value);
  }
  return text
    .replace(/\u00a0/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u2022/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
}

function pdfCellText(value: unknown, column: CsvColumn): string {
  if (value === null || value === undefined || value === '') return '-';
  let text: string;
  if (value instanceof Date) text = formatPdfCellDate(value);
  else if (typeof value === 'object') {
    try {
      text = JSON.stringify(value);
    } catch {
      text = String(value);
    }
  } else {
    text = String(value);
  }
  if (column.key === 'percentage' && /^-?\d+(\.\d+)?$/.test(text.trim())) {
    text = `${text.trim()}%`;
  }
  return normalizePdfText(text) || '-';
}

function truncatePdfText(text: string, maxWidth: number, font: PDFFont, size: number): string {
  if (!text || maxWidth <= 0) return '';
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return text;
  const suffix = '...';
  const suffixWidth = font.widthOfTextAtSize(suffix, size);
  if (suffixWidth >= maxWidth) return '';
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const candidate = text.slice(0, mid).trimEnd() + suffix;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? text.slice(0, lo).trimEnd() + suffix : suffix;
}

function wrapPdfText(
  text: string,
  maxWidth: number,
  font: PDFFont,
  size: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) {
      lines.push(current);
      if (lines.length === maxLines) return lines;
    }
    current =
      font.widthOfTextAtSize(word, size) <= maxWidth
        ? word
        : truncatePdfText(word, maxWidth, font, size);
  }
  if (lines.length < maxLines && current) lines.push(current);
  return lines;
}

function splitPdfTitle(title: string): { main: string; context: string } {
  const raw = String(title || 'Report').trim();
  const parts = raw.split(/\s+[\u2014\u2013]\s+/);
  if (parts.length > 1) {
    return {
      main: normalizePdfText(parts[0]).trim() || 'Report',
      context: normalizePdfText(parts.slice(1).join(' - ')).trim(),
    };
  }
  return { main: normalizePdfText(raw).trim() || 'Report', context: '' };
}

function isUndecidedResultRow(row: Record<string, unknown>): boolean {
  return row.is_undecided === true || row.is_undecided === 'true' || row.is_undecided === 'Yes';
}

function drawSummaryCards(
  page: PDFPage,
  fonts: PdfFonts,
  summary: PdfSummaryMetric[],
  yTop: number
): number {
  if (!summary.length) return yTop;
  const { width, margin } = PDF_PAGE;
  const usable = width - margin * 2;
  const columns = summary.length <= 4 ? summary.length : summary.length <= 6 ? 3 : 4;
  const gap = 8;
  const cardHeight = 34;
  const rowGap = 8;
  const cardWidth = (usable - gap * (columns - 1)) / columns;
  const totalRows = Math.ceil(summary.length / columns);

  summary.forEach((metric, index) => {
    const row = Math.floor(index / columns);
    const col = index % columns;
    const x = margin + col * (cardWidth + gap);
    const top = yTop - row * (cardHeight + rowGap);
    page.drawRectangle({
      x,
      y: top - cardHeight,
      width: cardWidth,
      height: cardHeight,
      color: PDF_COLORS.brand50,
    });
    page.drawRectangle({
      x,
      y: top - cardHeight,
      width: 2.5,
      height: cardHeight,
      color: PDF_COLORS.brand500,
    });
    const label = truncatePdfText(
      normalizePdfText(metric.label).toUpperCase(),
      cardWidth - 18,
      fonts.bold,
      6.2
    );
    page.drawText(label, {
      x: x + 10,
      y: top - 12,
      size: 6.2,
      font: fonts.bold,
      color: PDF_COLORS.ink500,
    });
    const value = truncatePdfText(
      pdfCellText(metric.value, { key: 'value', label: metric.label }),
      cardWidth - 18,
      fonts.bold,
      11
    );
    page.drawText(value, {
      x: x + 10,
      y: top - 26,
      size: 11,
      font: fonts.bold,
      color: PDF_COLORS.brand900,
    });
  });

  return yTop - totalRows * cardHeight - (totalRows - 1) * rowGap - 12;
}

function isNumericLike(value: unknown): boolean {
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'string') return false;
  return /^-?\d+(\.\d+)?%?$/.test(value.trim());
}

function detectNumericColumns(columns: CsvColumn[], rows: Record<string, unknown>[]): boolean[] {
  return columns.map((col) => {
    let seen = false;
    for (const row of rows) {
      const value = row[col.key];
      if (value === null || value === undefined || value === '') continue;
      if (!isNumericLike(value)) return false;
      seen = true;
    }
    return seen;
  });
}

function computeColumnWidths(
  columns: CsvColumn[],
  rows: Record<string, unknown>[],
  fonts: PdfFonts,
  usable: number,
  options?: { winnerRows?: Set<Record<string, unknown>>; minByKey?: Record<string, number> }
): number[] {
  const PAD = 14;
  const desired = columns.map((col) => {
    let maxWidth = fonts.bold.widthOfTextAtSize(col.label.toUpperCase(), 7.5) + PAD;
    for (const row of rows) {
      const isWinner = col.key === 'candidate' && options?.winnerRows?.has(row);
      if (isWinner) {
        const name = pdfCellText(row[col.key], col);
        const width = fonts.bold.widthOfTextAtSize(name, 8.5) + 59;
        if (width > maxWidth) maxWidth = width;
        continue;
      }
      const text = pdfCellText(row[col.key], col);
      const width = fonts.regular.widthOfTextAtSize(text, 8.5) + PAD;
      if (width > maxWidth) maxWidth = width;
      if (maxWidth > 240) break;
    }
    const minWidth = options?.minByKey?.[col.key] ?? 42;
    return Math.min(Math.max(maxWidth, minWidth), 240);
  });

  const widths = new Array(columns.length).fill(0);
  const minWidths = columns.map((col) => {
    const base = options?.minByKey?.[col.key] ?? 36;
    return Math.min(base, usable / Math.max(columns.length, 1));
  });
  const pending = columns.map((_, i) => i);
  let remaining = usable;
  while (pending.length > 0 && remaining > 0) {
    const totalDesired = pending.reduce((sum, i) => sum + desired[i], 0);
    const proportional = (i: number) =>
      totalDesired > 0 ? (desired[i] / totalDesired) * remaining : remaining / pending.length;
    const tooSmall = pending.filter((i) => proportional(i) < minWidths[i]);
    if (tooSmall.length === 0) {
      for (const i of pending) widths[i] = proportional(i);
      break;
    }
    if (tooSmall.length === pending.length) {
      for (const i of pending) widths[i] = remaining / pending.length;
      break;
    }
    for (const i of tooSmall) {
      widths[i] = minWidths[i];
      remaining -= minWidths[i];
    }
    const nextPending = pending.filter((i) => !tooSmall.includes(i));
    pending.length = 0;
    pending.push(...nextPending);
  }
  return widths;
}

function drawReportHeader(
  page: PDFPage,
  fonts: PdfFonts,
  title: { main: string; context: string },
  firstPage: boolean
) {
  const { width, height, margin } = PDF_PAGE;
  const bandHeight = firstPage ? PDF_PAGE.headerHeight : PDF_PAGE.continuationHeight;
  const top = height;
  const bottom = top - bandHeight;

  page.drawRectangle({
    x: 0,
    y: bottom,
    width,
    height: bandHeight,
    color: PDF_COLORS.brand900,
  });
  page.drawEllipse({
    x: width - 70,
    y: bottom + bandHeight / 2,
    xScale: 110,
    yScale: Math.max(8, bandHeight / 2 - 4),
    color: PDF_COLORS.brand500,
    opacity: 0.28,
  });
  page.drawEllipse({
    x: width - 215,
    y: bottom + bandHeight / 2,
    xScale: 62,
    yScale: Math.max(6, bandHeight / 2 - (firstPage ? 16 : 10)),
    color: PDF_COLORS.accent,
    opacity: 0.16,
  });
  page.drawRectangle({
    x: 0,
    y: bottom,
    width,
    height: 2.5,
    color: PDF_COLORS.brand400,
    opacity: 0.9,
  });

  if (!firstPage) {
    const label = truncatePdfText(
      `${title.main}${title.context ? ` - ${title.context}` : ''}`,
      width - margin * 2 - 70,
      fonts.bold,
      10.5
    );
    page.drawText(label, {
      x: margin,
      y: bottom + 18,
      size: 10.5,
      font: fonts.bold,
      color: PDF_COLORS.white,
    });
    const continued = 'CONTINUED';
    const cw = fonts.bold.widthOfTextAtSize(continued, 6);
    page.drawText(continued, {
      x: width - margin - cw,
      y: bottom + 19,
      size: 6,
      font: fonts.bold,
      color: PDF_COLORS.white,
      opacity: 0.6,
    });
    return;
  }

  const brandLabel = 'E L E C T I O N A R Y';
  page.drawText(brandLabel, {
    x: margin,
    y: top - 21,
    size: 6.5,
    font: fonts.bold,
    color: PDF_COLORS.white,
    opacity: 0.68,
  });
  const official = 'OFFICIAL REPORT';
  const officialWidth = fonts.bold.widthOfTextAtSize(official, 6.5);
  page.drawText(official, {
    x: width - margin - officialWidth,
    y: top - 21,
    size: 6.5,
    font: fonts.bold,
    color: PDF_COLORS.white,
    opacity: 0.55,
  });

  const mainLines = wrapPdfText(title.main, width - margin * 2 - 8, fonts.bold, 19, 2);
  const baseline =
    mainLines.length > 1 ? top - 43 : title.context ? top - 46 : top - 54;
  mainLines.forEach((line, index) => {
    page.drawText(line, {
      x: margin,
      y: baseline - index * 21,
      size: 19,
      font: fonts.bold,
      color: PDF_COLORS.white,
    });
  });
  if (title.context) {
    const lastMainBaseline = baseline - (mainLines.length - 1) * 21;
    const context = truncatePdfText(
      title.context,
      width - margin * 2 - 8,
      fonts.regular,
      10.5
    );
    page.drawText(context, {
      x: margin,
      y: lastMainBaseline - 15,
      size: 10.5,
      font: fonts.regular,
      color: PDF_COLORS.white,
      opacity: 0.88,
    });
  }
}

function drawPageFooter(
  page: PDFPage,
  pageNumber: number,
  totalPages: number,
  fonts: PdfFonts,
  generatedAt: Date
) {
  const { width, margin } = PDF_PAGE;
  page.drawLine({
    start: { x: margin, y: 42 },
    end: { x: width - margin, y: 42 },
    thickness: 0.6,
    color: PDF_COLORS.ink200,
  });
  page.drawText('Electionary - Official Report', {
    x: margin,
    y: 29,
    size: 7.5,
    font: fonts.regular,
    color: PDF_COLORS.ink500,
  });
  const generated = `Generated ${formatPdfTimestamp(generatedAt)}`;
  const generatedWidth = fonts.regular.widthOfTextAtSize(generated, 7);
  page.drawText(generated, {
    x: margin + (width - margin * 2 - generatedWidth) / 2,
    y: 29,
    size: 7,
    font: fonts.regular,
    color: PDF_COLORS.ink500,
  });
  const pageLabel = `Page ${pageNumber} of ${totalPages}`;
  const pageWidth = fonts.bold.widthOfTextAtSize(pageLabel, 7.5);
  page.drawText(pageLabel, {
    x: width - margin - pageWidth,
    y: 29,
    size: 7.5,
    font: fonts.bold,
    color: PDF_COLORS.ink700,
  });
}

function drawTableHeader(
  page: PDFPage,
  fonts: PdfFonts,
  columns: CsvColumn[],
  widths: number[],
  numeric: boolean[],
  yTop: number
): number {
  const { width, margin, tableHeaderHeight } = PDF_PAGE;
  const usable = width - margin * 2;
  page.drawRectangle({
    x: margin,
    y: yTop - tableHeaderHeight,
    width: usable,
    height: tableHeaderHeight,
    color: PDF_COLORS.brand800,
  });
  let x = margin;
  columns.forEach((col, i) => {
    const label = truncatePdfText(col.label.toUpperCase(), widths[i] - 12, fonts.bold, 7.5);
    const textWidth = fonts.bold.widthOfTextAtSize(label, 7.5);
    const textX = numeric[i] ? x + widths[i] - 6 - textWidth : x + 6;
    page.drawText(label, {
      x: textX,
      y: yTop - 14.5,
      size: 7.5,
      font: fonts.bold,
      color: PDF_COLORS.white,
    });
    x += widths[i];
  });
  return yTop - tableHeaderHeight;
}

export async function buildPdfReport(
  columns: CsvColumn[],
  rows: Record<string, unknown>[],
  title = 'Report',
  options: PdfReportOptions = {}
): Promise<Uint8Array> {
  const generatedAt = options.generatedAt ?? new Date();
  const doc = await PDFDocument.create();
  const fonts: PdfFonts = {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
  };
  const titleParts = splitPdfTitle(title);
  const { width, height, margin, rowHeight, footerTop } = PDF_PAGE;
  const usable = width - margin * 2;
  const safeColumns: CsvColumn[] =
    columns.length > 0 ? columns : [{ key: 'value', label: 'Value' }];
  const isResultsReport =
    safeColumns.some((c) => c.key === 'total_votes') &&
    safeColumns.some((c) => c.key === 'candidate') &&
    safeColumns.some((c) => c.key === 'position');

  let page = doc.addPage([width, height]);
  drawReportHeader(page, fonts, titleParts, true);

  const metaBaseline = height - PDF_PAGE.headerHeight - 16;
  const metaLeft = `${rows.length} record${rows.length === 1 ? '' : 's'} | Generated ${formatPdfTimestamp(generatedAt)}`;
  page.drawText(metaLeft, {
    x: margin,
    y: metaBaseline,
    size: 8,
    font: fonts.regular,
    color: PDF_COLORS.ink500,
  });
  if (isResultsReport) {
    const legend = 'Winner: highest votes per position';
    const legendWidth = fonts.regular.widthOfTextAtSize(legend, 7.5);
    const legendX = margin + usable - legendWidth;
    page.drawRectangle({
      x: legendX - 12,
      y: metaBaseline - 0.5,
      width: 7,
      height: 7,
      color: PDF_COLORS.amber400,
    });
    page.drawText(legend, {
      x: legendX,
      y: metaBaseline,
      size: 7.5,
      font: fonts.regular,
      color: PDF_COLORS.ink500,
    });
  }

  let y = metaBaseline - 14;
  if (options.summary?.length) {
    y = drawSummaryCards(page, fonts, options.summary, y);
  }

  const newPage = () => {
    page = doc.addPage([width, height]);
    drawReportHeader(page, fonts, titleParts, false);
    y = height - PDF_PAGE.continuationHeight - 16;
  };

  const ensureSpace = (needed: number) => {
    if (y - needed < footerTop) newPage();
  };

  if (rows.length === 0) {
    const numeric = detectNumericColumns(safeColumns, rows);
    const widths = computeColumnWidths(safeColumns, rows, fonts, usable);
    ensureSpace(PDF_PAGE.tableHeaderHeight + 40);
    y = drawTableHeader(page, fonts, safeColumns, widths, numeric, y);
    page.drawRectangle({
      x: margin,
      y: y - 40,
      width: usable,
      height: 40,
      color: PDF_COLORS.ink50,
    });
    const message = 'No records available for this report.';
    const messageWidth = fonts.regular.widthOfTextAtSize(message, 9);
    page.drawText(message, {
      x: margin + (usable - messageWidth) / 2,
      y: y - 25,
      size: 9,
      font: fonts.regular,
      color: PDF_COLORS.ink500,
    });
    y -= 40;
  } else if (isResultsReport) {
    const positionColumn = safeColumns.find((c) => c.key === 'position')!;
    const displayColumns = safeColumns.filter((c) => c.key !== 'position');
    const displayNumeric = detectNumericColumns(displayColumns, rows);

    const maxByPosition = new Map<string, number>();
    for (const row of rows) {
      if (isUndecidedResultRow(row)) continue;
      const key = String(row[positionColumn.key] ?? '').trim() || 'Unassigned position';
      const votes = Number(row.total_votes ?? 0);
      const safeVotes = Number.isFinite(votes) ? votes : 0;
      maxByPosition.set(key, Math.max(maxByPosition.get(key) ?? 0, safeVotes));
    }

    interface ResultGroup {
      position: string;
      entries: Array<{ row: Record<string, unknown>; winner: boolean }>;
      undecided: number;
    }
    const groups: ResultGroup[] = [];
    const groupMap = new Map<string, ResultGroup>();
    const winnerRows = new Set<Record<string, unknown>>();
    for (const row of rows) {
      const key = String(row[positionColumn.key] ?? '').trim() || 'Unassigned position';
      let group = groupMap.get(key);
      if (!group) {
        group = { position: key, entries: [], undecided: 0 };
        groupMap.set(key, group);
        groups.push(group);
      }
      const isUndecided = isUndecidedResultRow(row);
      const votes = Number(row.total_votes ?? 0);
      const max = maxByPosition.get(key) ?? 0;
      const winner = !isUndecided && max > 0 && Number.isFinite(votes) && votes === max;
      if (winner) winnerRows.add(row);
      if (isUndecided && Number.isFinite(votes)) group.undecided += votes;
      group.entries.push({ row, winner });
    }
    for (const group of groups) {
      const mapped = options.undecidedByPosition?.[group.position];
      if (typeof mapped === 'number' && Number.isFinite(mapped)) {
        group.undecided = mapped;
      }
    }

    const widths = computeColumnWidths(displayColumns, rows, fonts, usable, {
      winnerRows,
      minByKey: { candidate: 130 },
    });

    const drawPositionHeader = (position: string, count: number, undecided: number) => {
      const { positionHeaderHeight } = PDF_PAGE;
      page.drawRectangle({
        x: margin,
        y: y - positionHeaderHeight,
        width: usable,
        height: positionHeaderHeight,
        color: PDF_COLORS.brand50,
      });
      page.drawRectangle({
        x: margin,
        y: y - positionHeaderHeight,
        width: 3,
        height: positionHeaderHeight,
        color: PDF_COLORS.brand600,
      });
      const undecidedLabel = `Undecided: ${undecided} vote${undecided === 1 ? '' : 's'}`;
      const countLabel = `${count} candidate${count === 1 ? '' : 's'}`;
      const undecidedWidth = fonts.bold.widthOfTextAtSize(undecidedLabel, 7.5);
      const countWidth = fonts.regular.widthOfTextAtSize(countLabel, 7.5);
      const gap = 12;
      const rightWidth = undecidedWidth + gap + countWidth;
      const label = truncatePdfText(
        normalizePdfText(position),
        usable - 24 - rightWidth,
        fonts.bold,
        9.5
      );
      page.drawText(label, {
        x: margin + 10,
        y: y - 14.5,
        size: 9.5,
        font: fonts.bold,
        color: PDF_COLORS.brand900,
      });
      page.drawText(undecidedLabel, {
        x: margin + usable - 8 - countWidth - gap - undecidedWidth,
        y: y - 14,
        size: 7.5,
        font: fonts.bold,
        color: PDF_COLORS.ink900,
      });
      page.drawText(countLabel, {
        x: margin + usable - 8 - countWidth,
        y: y - 14,
        size: 7.5,
        font: fonts.regular,
        color: PDF_COLORS.ink500,
      });
      y -= positionHeaderHeight;
    };

    groups.forEach((group, groupIndex) => {
      const candidateCount = group.entries.filter((entry) => !isUndecidedResultRow(entry.row)).length;
      ensureSpace(
        PDF_PAGE.positionHeaderHeight +
          PDF_PAGE.tableHeaderHeight +
          rowHeight +
          (groupIndex > 0 ? 10 : 0)
      );
      if (groupIndex > 0) y -= 10;
      drawPositionHeader(group.position, candidateCount, group.undecided);
      y = drawTableHeader(page, fonts, displayColumns, widths, displayNumeric, y);

      group.entries.forEach((entry, rowIndex) => {
        if (y - rowHeight < footerTop) {
          newPage();
          drawPositionHeader(group.position, candidateCount, group.undecided);
          y = drawTableHeader(page, fonts, displayColumns, widths, displayNumeric, y);
        }
        const { row, winner } = entry;
        const undecidedRow = isUndecidedResultRow(row);
        const background = undecidedRow
          ? PDF_COLORS.brand50
          : winner
            ? PDF_COLORS.amber50
            : rowIndex % 2 === 1
              ? PDF_COLORS.ink50
              : PDF_COLORS.white;
        page.drawRectangle({
          x: margin,
          y: y - rowHeight,
          width: usable,
          height: rowHeight,
          color: background,
        });
        if (winner) {
          page.drawRectangle({
            x: margin,
            y: y - rowHeight,
            width: 3,
            height: rowHeight,
            color: PDF_COLORS.amber400,
          });
        }
        page.drawLine({
          start: { x: margin, y: y - rowHeight },
          end: { x: margin + usable, y: y - rowHeight },
          thickness: 0.5,
          color: winner ? PDF_COLORS.amber200 : PDF_COLORS.ink100,
        });

        let x = margin;
        displayColumns.forEach((col, colIndex) => {
          if (winner && col.key === 'candidate') {
            const badgeX = x + 6;
            const badgeWidth = 42;
            const badgeHeight = 11;
            const badgeY = y - 15.5;
            page.drawRectangle({
              x: badgeX,
              y: badgeY,
              width: badgeWidth,
              height: badgeHeight,
              color: PDF_COLORS.amber400,
            });
            const badgeLabel = 'WINNER';
            const badgeTextWidth = fonts.bold.widthOfTextAtSize(badgeLabel, 6);
            page.drawText(badgeLabel, {
              x: badgeX + (badgeWidth - badgeTextWidth) / 2,
              y: badgeY + 3.2,
              size: 6,
              font: fonts.bold,
              color: PDF_COLORS.amber900,
            });
            const nameText = truncatePdfText(
              pdfCellText(row[col.key], col),
              widths[colIndex] - 59,
              fonts.bold,
              8.5
            );
            page.drawText(nameText, {
              x: badgeX + badgeWidth + 5,
              y: y - 13.5,
              size: 8.5,
              font: fonts.bold,
              color: PDF_COLORS.ink900,
            });
          } else {
            const isCandidate = col.key === 'candidate';
            const font = winner && isCandidate ? fonts.bold : fonts.regular;
            const text = truncatePdfText(
              pdfCellText(row[col.key], col),
              widths[colIndex] - 12,
              font,
              8.5
            );
            const textWidth = font.widthOfTextAtSize(text, 8.5);
            const textX = displayNumeric[colIndex]
              ? x + widths[colIndex] - 6 - textWidth
              : x + 6;
            const isNumericResult = col.key === 'total_votes' || col.key === 'percentage';
            page.drawText(text, {
              x: textX,
              y: y - 13.5,
              size: 8.5,
              font,
              color:
                winner || isNumericResult || isCandidate
                  ? PDF_COLORS.ink900
                  : PDF_COLORS.ink700,
            });
          }
          x += widths[colIndex];
        });
        y -= rowHeight;
      });
    });
  } else {
    const numeric = detectNumericColumns(safeColumns, rows);
    const widths = computeColumnWidths(safeColumns, rows, fonts, usable);

    ensureSpace(PDF_PAGE.tableHeaderHeight + rowHeight);
    y = drawTableHeader(page, fonts, safeColumns, widths, numeric, y);

    rows.forEach((row, rowIndex) => {
      if (y - rowHeight < footerTop) {
        newPage();
        y = drawTableHeader(page, fonts, safeColumns, widths, numeric, y);
      }
      page.drawRectangle({
        x: margin,
        y: y - rowHeight,
        width: usable,
        height: rowHeight,
        color: rowIndex % 2 === 1 ? PDF_COLORS.ink50 : PDF_COLORS.white,
      });
      page.drawLine({
        start: { x: margin, y: y - rowHeight },
        end: { x: margin + usable, y: y - rowHeight },
        thickness: 0.5,
        color: PDF_COLORS.ink100,
      });
      let x = margin;
      safeColumns.forEach((col, colIndex) => {
        const isFirst = colIndex === 0;
        const font = isFirst ? fonts.bold : fonts.regular;
        const text = truncatePdfText(
          pdfCellText(row[col.key], col),
          widths[colIndex] - 12,
          font,
          8.5
        );
        const textWidth = font.widthOfTextAtSize(text, 8.5);
        const textX = numeric[colIndex]
          ? x + widths[colIndex] - 6 - textWidth
          : x + 6;
        page.drawText(text, {
          x: textX,
          y: y - 13.5,
          size: 8.5,
          font,
          color: isFirst ? PDF_COLORS.ink900 : PDF_COLORS.ink700,
        });
        x += widths[colIndex];
      });
      y -= rowHeight;
    });
  }

  const pages = doc.getPages();
  pages.forEach((p, index) => drawPageFooter(p, index + 1, pages.length, fonts, generatedAt));

  doc.setTitle(normalizePdfText(title));
  doc.setAuthor('Electionary');
  doc.setSubject(titleParts.main);
  doc.setProducer('Electionary');
  doc.setCreator('Electionary');

  return doc.save();
}

export async function sendPdf(
  res: Res,
  filename: string,
  columns: CsvColumn[],
  rows: Record<string, unknown>[],
  title = 'Report',
  options: PdfReportOptions = {}
) {
  const bytes = await buildPdfReport(columns, rows, title, options);
  res.writeHead(200, {
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Content-Length': String(bytes.length),
  });
  res.end(bytes);
}
