import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import {
  DEFAULT_EMAIL_TEMPLATES,
  EMAIL_TEMPLATE_TYPES,
  EMAIL_TEMPLATE_VARIABLES,
  renderEmailTemplate,
  isEmailTemplateType,
} from '../../lib/email-templates';
import { toCsv, toXlsxBuffer } from '../../server/lib/csv';
import { deriveVotingToken, hashToken } from '../../lib/tokens';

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
    expect(EMAIL_TEMPLATE_TYPES).toContain('accreditation');
    expect(EMAIL_TEMPLATE_TYPES).toContain('voting_link');
    for (const type of EMAIL_TEMPLATE_TYPES) {
      const def = DEFAULT_EMAIL_TEMPLATES[type];
      expect(def.subject).toBeTruthy();
      expect(def.html_body).toContain('{{link}}');
      expect(EMAIL_TEMPLATE_VARIABLES[type]).toContain('link');
    }
    expect(DEFAULT_EMAIL_TEMPLATES.accreditation.subject).not.toBe(
      DEFAULT_EMAIL_TEMPLATES.voting_link.subject
    );
  });
});

describe('voting link tokens', () => {
  it('derives a stable, voter-specific token without storing the raw value', () => {
    const a = deriveVotingToken('voter-a', 'election-1', 'test-secret');
    const aAgain = deriveVotingToken('voter-a', 'election-1', 'test-secret');
    const b = deriveVotingToken('voter-b', 'election-1', 'test-secret');
    const otherElection = deriveVotingToken('voter-a', 'election-2', 'test-secret');
    expect(a).toBe(aAgain);
    expect(a).not.toBe(b);
    expect(a).not.toBe(otherElection);
    expect(hashToken(a)).not.toBe(a);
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
