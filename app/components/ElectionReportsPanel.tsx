import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { isElectionOver } from '../../lib/election-window';
import { formatDateTime } from '../lib/schedule';
import {
  BarChart3, Download, FileSpreadsheet, FileText, Loader2, Lock, Printer, Table2,
} from 'lucide-react';

const ELECTION_REPORTS = [
  { value: 'summary', label: 'Election Summary' },
  { value: 'candidates', label: 'Candidate Register' },
  { value: 'voters', label: 'Voter Register' },
  { value: 'accreditation', label: 'Accreditation Report' },
  { value: 'turnout', label: 'Turnout Report' },
  { value: 'results', label: 'Results Report' },
  { value: 'complaints', label: 'Complaint Report' },
  { value: 'incidents', label: 'Incident Analysis & Report' },
  { value: 'officers', label: 'Officer Activity' },
];

function displayValue(value: unknown) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  const s = String(value);
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) return formatDateTime(d);
  }
  return s;
}

const PRINT_CSS = `@media print {
  nav { display: none !important; }
  body { background: white !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body:has(.election-report-ready) .election-page-noprint,
  body.printing-election-report .election-page-noprint { display: none !important; }
  body:has(.election-report-ready) .election-report-controls,
  body.printing-election-report .election-report-controls,
  body:has(.election-report-ready) .election-report-empty,
  body.printing-election-report .election-report-empty { display: none !important; }
  .election-reports-panel .surface { border: none !important; box-shadow: none !important; }
  .data-table { min-width: 0 !important; width: 100% !important; }
  .data-table thead th {
    background: #1c3191 !important;
    color: #ffffff !important;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .data-table tbody tr:nth-child(even) { background: #f6f7fb !important; }
  .data-table tbody td { color: #2f354d !important; }
}`;

interface ElectionReportsPanelProps {
  election: any;
  now: Date;
}

export default function ElectionReportsPanel({ election, now }: ElectionReportsPanelProps) {
  const { user } = useAuth();
  const role = user?.role ?? '';
  const canReport = role === 'platform_owner' || role === 'election_officer';
  const electionId = String(election?.id || '');
  const electionName = String(election?.name || 'this election');
  const ended = useMemo(() => isElectionOver(election, now), [election, now]);

  const [type, setType] = useState('summary');
  const [report, setReport] = useState<any>(null);
  const [generatedAt, setGeneratedAt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setType('summary');
    setReport(null);
    setGeneratedAt('');
    setError('');
    setExporting('');
    setGenerating(false);
  }, [electionId]);

  useEffect(() => {
    if (!ended) {
      setReport(null);
      setGeneratedAt('');
      setError('');
      setExporting('');
      setGenerating(false);
    }
  }, [ended]);

  useEffect(() => {
    return () => {
      document.body.classList.remove('printing-election-report');
    };
  }, []);

  const buildQuery = (format?: string) => {
    const params = new URLSearchParams({
      type,
      scope: 'election',
      election_id: electionId,
    });
    if (format) params.set('format', format);
    return params.toString();
  };

  const generate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ended) {
      setError('Election reports are not available until after the election has ended.');
      return;
    }
    if (!electionId) {
      setError('Election is required');
      return;
    }
    setGenerating(true);
    setError('');
    try {
      const d: any = await api.get(`/reports?${buildQuery()}`);
      setReport(d.report);
      setGeneratedAt(new Date().toISOString());
    } catch (err: any) {
      setError(err.data?.error || 'Could not generate report');
      setReport(null);
    } finally {
      setGenerating(false);
    }
  };

  const downloadFile = async (format: 'csv' | 'xlsx' | 'pdf') => {
    if (!ended || !electionId) return;
    setError('');
    const label = format === 'csv' ? 'CSV' : format === 'xlsx' ? 'Excel' : 'PDF';
    setExporting(format);
    try {
      const res = await fetch(`/api/reports?${buildQuery(format)}`, { credentials: 'include' });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || `${label} export failed`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${type}-${electionId}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err.message || `${label} export failed`);
    } finally {
      setExporting('');
    }
  };

  const printReport = () => {
    if (!report) return;
    document.body.classList.add('printing-election-report');
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => document.body.classList.remove('printing-election-report'), 250);
    }, 50);
  };

  if (!canReport) {
    return (
      <section className="election-reports-panel">
        <style>{PRINT_CSS}</style>
        <div className="surface animate-fade-up p-6 text-center">
          <Lock className="mx-auto h-7 w-7 text-ink-300" />
          <p className="mt-2 text-sm text-ink-500">You do not have permission to view election reports.</p>
        </div>
      </section>
    );
  }

  if (!ended) {
    return (
      <section className="election-reports-panel">
        <style>{PRINT_CSS}</style>
        <div className="surface animate-fade-up overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 px-5 py-4 sm:px-6">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <BarChart3 className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-base font-bold text-ink-900">Analysis &amp; reports</h2>
                <p className="mt-0.5 text-xs text-ink-500">Incident analysis, official reports, exports and printing for {electionName}.</p>
              </div>
            </div>
            <span className="badge-warning">
              <Lock className="h-3 w-3" /> Locked until election ends
            </span>
          </div>
          <div className="p-8 text-center sm:p-10">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-ink-100 text-ink-400">
              <Lock className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-ink-800">Reports are locked</p>
            <p className="mx-auto mt-1 max-w-lg text-sm text-ink-500">
              Incident analysis, complaints, turnout, results and all other election reports become available here only
              after the election has ended.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className={`election-reports-panel ${report ? 'election-report-ready' : ''}`}>
      <style>{PRINT_CSS}</style>
      <div className="no-print election-report-controls surface animate-fade-up space-y-4 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <BarChart3 className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-ink-900">Analysis &amp; reports</h2>
              <p className="mt-0.5 text-sm text-ink-500">
                Generate, preview, export and print official reports for {electionName} — including incident analysis,
                complaints, turnout and results.
              </p>
            </div>
          </div>
          <span className="badge-success self-start">Unlocked</span>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">{error}</div>
        )}

        <form onSubmit={generate} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="label">Report type</label>
              <select value={type} onChange={(e) => setType(e.target.value)} className="input">
                {ELECTION_REPORTS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Election</label>
              <div className="input flex items-center bg-ink-50 text-ink-600">{electionName}</div>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <button type="submit" disabled={generating} className="btn-primary sm:min-w-[10rem]">
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
              {generating ? 'Generating...' : 'Generate'}
            </button>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              <button
                type="button"
                onClick={() => downloadFile('csv')}
                disabled={!electionId || exporting === 'csv'}
                className="btn-secondary"
              >
                {exporting === 'csv' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                CSV
              </button>
              <button
                type="button"
                onClick={() => downloadFile('xlsx')}
                disabled={!electionId || exporting === 'xlsx'}
                className="btn-secondary"
              >
                {exporting === 'xlsx' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
                Excel
              </button>
              <button
                type="button"
                onClick={() => downloadFile('pdf')}
                disabled={!electionId || exporting === 'pdf'}
                className="btn-secondary"
              >
                {exporting === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
                PDF
              </button>
            </div>
            <button
              type="button"
              onClick={printReport}
              disabled={!report}
              className="btn-secondary sm:ml-auto"
            >
              <Printer className="h-4 w-4" /> Print / PDF
            </button>
          </div>
        </form>
      </div>

      {!report ? (
        <div className="election-report-empty surface animate-fade-up mt-6 p-8 text-center sm:p-10">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-ink-100 text-ink-400">
            <Table2 className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-semibold text-ink-800">No report generated yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-ink-500">
            Choose a report type, then click Generate to preview results. CSV, Excel and PDF downloads are available
            for the selected report type.
          </p>
        </div>
      ) : (
        <div className="surface animate-fade-up mt-6 overflow-hidden">
          <div className="flex flex-col gap-1 border-b border-ink-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h3 className="section-title">{report.title}</h3>
              <p className="mt-0.5 text-xs text-ink-400">
                {report.rows?.length || 0} row{(report.rows?.length || 0) === 1 ? '' : 's'}
                {generatedAt ? ` · generated ${formatDateTime(generatedAt)}` : ''}
              </p>
            </div>
            <span className="badge-info self-start sm:self-auto">Election</span>
          </div>

          {Array.isArray(report.summary) && report.summary.length > 0 && (
            <div className="grid grid-cols-2 gap-3 border-b border-ink-100 bg-ink-50/50 p-4 sm:grid-cols-4 sm:p-5">
              {report.summary.map((metric: any) => (
                <div key={metric.label} className="rounded-xl border border-ink-100 bg-white px-3 py-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-400">
                    {metric.label}
                  </p>
                  <p className="mt-0.5 font-display text-lg font-bold text-ink-900">
                    {displayValue(metric.value)}
                  </p>
                </div>
              ))}
            </div>
          )}

          {report.undecidedByPosition &&
            Object.keys(report.undecidedByPosition).length > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-5 py-3 sm:px-6">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">
                  Undecided votes by position:
                </span>
                {Object.entries(report.undecidedByPosition).map(([position, count]) => (
                  <span
                    key={position}
                    className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200"
                  >
                    {position}: {String(count)}
                  </span>
                ))}
              </div>
            )}

          {(report.columns || []).length === 0 || (report.rows || []).length === 0 ? (
            <div className="p-10 text-center">
              <FileText className="mx-auto h-8 w-8 text-ink-300" />
              <p className="mt-2 text-sm text-ink-500">No rows for this report.</p>
            </div>
          ) : (
            <>
              <div className="table-shell hidden py-2 sm:block print:block print:overflow-visible">
                <table className="data-table">
                  <thead>
                    <tr>
                      {(report.columns || []).map((col: any) => (
                        <th key={col.key}>{col.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(report.rows || []).map((row: any, idx: number) => (
                      <tr key={idx} className={row.is_undecided ? 'bg-amber-50/60' : undefined}>
                        {(report.columns || []).map((col: any) => (
                          <td key={col.key} className="whitespace-nowrap">
                            {displayValue(row[col.key])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="divide-y divide-ink-100 sm:hidden print:hidden">
                {(report.rows || []).map((row: any, idx: number) => (
                  <div key={idx} className="space-y-2 p-4">
                    {(report.columns || []).map((col: any) => (
                      <div key={col.key} className="flex items-start justify-between gap-3 text-sm">
                        <span className="shrink-0 text-xs font-medium uppercase tracking-wide text-ink-400">
                          {col.label}
                        </span>
                        <span className="break-words text-right text-ink-800">
                          {displayValue(row[col.key])}
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
