import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import {
  DEFAULT_EMAIL_TEMPLATES,
  renderEmailTemplate,
  isEmailTemplateType,
} from '../../lib/email-templates';
import { toCsv, toXlsxBuffer } from '../../server/lib/csv';

describe('email templates', () => {
  it('renders placeholders and blanks unknown ones', () => {
    const html = renderEmailTemplate(
      '<p>Hello {{ election_name }} - {{link}} {{missing}}</p>',
      { election_name: 'Senate 2026', link: 'https://x.test/v' }
    );
    expect(html).toBe('<p>Hello Senate 2026 - https://x.test/v </p>');
  });

  it('provides defaults for all core template types', () => {
    expect(isEmailTemplateType('magic_link')).toBe(true);
    expect(isEmailTemplateType('custom')).toBe(false);
    for (const type of ['magic_link', 'accreditation', 'officer_invitation'] as const) {
      const def = DEFAULT_EMAIL_TEMPLATES[type];
      expect(def.subject).toBeTruthy();
      expect(def.html_body).toContain('{{link}}');
    }
  });
});

describe('report exports', () => {
  const columns = [
    { key: 'name', label: 'Name' },
    { key: 'note', label: 'Note' },
    { key: 'n', label: 'Count' },
  ];
  const rows = [
    { name: 'Alice', note: 'a, "quoted" note', n: 2 },
    { name: 'Bob', note: null, n: 0 },
  ];

  it('builds escaped CSV', () => {
    const csv = toCsv(columns, rows);
    expect(csv.split('\r\n')[0]).toBe('Name,Note,Count');
    expect(csv).toContain('"a, ""quoted"" note"');
  });

  it('builds a readable XLSX workbook with headers and rows', () => {
    const buffer = toXlsxBuffer(columns, rows, 'Report');
    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.subarray(0, 2).toString()).toBe('PK');
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    expect(workbook.SheetNames).toEqual(['Report']);
    const parsed = XLSX.utils.sheet_to_json(workbook.Sheets.Report) as Record<string, unknown>[];
    expect(parsed).toHaveLength(2);
    expect(parsed[0].Name).toBe('Alice');
    expect(parsed[0].Note).toBe('a, "quoted" note');
    expect(parsed[1].Name).toBe('Bob');
  });

  it('keeps headers for empty datasets', () => {
    const buffer = toXlsxBuffer(columns, [], 'Empty');
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const parsed = XLSX.utils.sheet_to_json(workbook.Sheets.Empty, { header: 1 });
    expect(parsed[0]).toEqual(['Name', 'Note', 'Count']);
  });
});
