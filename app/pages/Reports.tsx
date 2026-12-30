import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatDateTime } from '../lib/schedule';
import {
  BarChart3, Download, FileSpreadsheet, FileText, Loader2, Printer, Table2,
} from 'lucide-react';

const ELECTION_REPORTS = [
  { value: 'summary', label: 'Election Summary' },
  { value: 'candidates', label: 'Candidate Register' },
  { value: 'voters', label: 'Voter Register' },
  { value: 'accreditation', label: 'Accreditation Report' },
  { value: 'turnout', label: 'Turnout Report' },
  { value: 'results', label: 'Results Report' },
  { value: 'complaints', label: 'Complaint Report' },
  { value: 'incidents', label: 'Incident Report' },
  { value: 'officers', label: 'Officer Activity' },
];
const SCREENING_REPORTS = [
  { value: 'summary', label: 'Screening Summary' },
  { value: 'applicants', label: 'Applicant Register' },
  { value: 'attendance', label: 'Attendance Report' },
  { value: 'scores', label: 'Score Summary' },
  { value: 'pass_fail', label: 'Pass/Fail Summary' },
  { value: 'assessments', label: 'Reviewer Assessments' },
  { value: 'officers', label: 'Screening Officer Activity' },
  { value: 'final_results', label: 'Final Approved Results' },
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

export default function Reports() {
  const { user } = useAuth();
  const role = user?.role ?? '';
  const canElection = role === 'platform_owner' || role === 'election_officer';
  const canScreening = role === 'platform_owner' || role === 'screening_officer';

  const [mode, setMode] = useState<'election' | 'screening'>(canElection ? 'election' : 'screening');
  const [elections, setElections] = useState<any[]>([]);
  const [exercises, setExercises] = useState<any[]>([]);
  const [targetId, setTargetId] = useState('');
  const [type, setType] = useState('summary');
  const [report, setReport] = useState<any>(null);
  const [generatedAt, setGeneratedAt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (canElection) {
      api.get('/elections').then((d: any) => setElections(d.elections || [])).catch(() => {});
    }
    if (canScreening) {
      api.get('/screening').then((d: any) => setExercises(d.exercises || [])).catch(() => {});
    }
  }, [canElection, canScreening]);

  const options = mode === 'election' ? ELECTION_REPORTS : SCREENING_REPORTS;

  const switchMode = (next: 'election' | 'screening') => {
    setMode(next);
    setType('summary');
    setTargetId('');
    setReport(null);
    setGeneratedAt('');
    setError('');
  };

  const buildQuery = (format?: string, withTarget = true) => {
    const params = new URLSearchParams({ type, scope: mode });
    if (withTarget) {
      if (mode === 'election') params.set('election_id', targetId);
      else params.set('screening_exercise_id', targetId);
    }
    if (format) params.set('format', format);
    return params.toString();
  };

  const generate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetId) {
      setError(mode === 'election' ? 'Select an election first' : 'Select a screening exercise first');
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
    if (!targetId) return;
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
      a.download = `${type}-${targetId}.${format}`;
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

  return (
    <div className="space-y-6">
      <style>{`@media print {
        nav, .no-print { display: none !important; }
        body { background: white !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .surface { border: none !important; box-shadow: none !important; }
        .data-table { min-width: 0 !important; width: 100% !important; }
        .data-table thead th {
          background: #1c3191 !important;
          color: #ffffff !important;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .data-table tbody tr:nth-child(even) { background: #f6f7fb !important; }
        .data-table tbody td { color: #2f354d !important; }
      }`}</style>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
            <BarChart3 className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-600">Insights</p>
            <h1 className="page-title">Reports</h1>
            <p className="page-subtitle">Generate, export and print official election and screening reports.</p>
          </div>
        </div>
      </div>

      {error && (
        <div className="animate-fade-up rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">{error}</div>
      )}

      <form onSubmit={generate} className="no-print surface animate-fade-up space-y-4 p-5 sm:p-6">
        {canElection && canScreening && (
          <div>
            <p className="label">Report family</p>
            <div className="inline-flex w-full rounded-xl border border-ink-200 bg-ink-50 p-1 sm:w-auto">
              <button
                type="button"
                onClick={() => switchMode('election')}
                className={`flex-1 rounded-lg px-4 py-2 text-sm font-semibold transition sm:flex-none ${
                  mode === 'election' ? 'bg-white text-brand-700 shadow-sm' : 'text-ink-500 hover:text-ink-800'
                }`}
              >
                Election reports
              </button>
              <button
                type="button"
                onClick={() => switchMode('screening')}
                className={`flex-1 rounded-lg px-4 py-2 text-sm font-semibold transition sm:flex-none ${
                  mode === 'screening' ? 'bg-white text-brand-700 shadow-sm' : 'text-ink-500 hover:text-ink-800'
                }`}
              >
                Screening reports
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="label">{mode === 'election' ? 'Election' : 'Screening exercise'}</label>
            <select value={targetId} onChange={(e) => setTargetId(e.target.value)} className="input">
              <option value="">Select...</option>
              {mode === 'election'
                ? elections.map((el) => (
                    <option key={el.id} value={el.id}>{el.name} ({el.status})</option>
                  ))
                : exercises.map((ex) => (
                    <option key={ex.id} value={ex.id}>{ex.title} ({ex.state})</option>
                  ))}
            </select>
          </div>
          <div>
            <label className="label">Report type</label>
            <select value={type} onChange={(e) => setType(e.target.value)} className="input">
              {options.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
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
              disabled={!targetId || exporting === 'csv'}
              className="btn-secondary"
            >
              {exporting === 'csv' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              CSV
            </button>
            <button
              type="button"
              onClick={() => downloadFile('xlsx')}
              disabled={!targetId || exporting === 'xlsx'}
              className="btn-secondary"
            >
              {exporting === 'xlsx' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
              Excel
            </button>
            <button
              type="button"
              onClick={() => downloadFile('pdf')}
              disabled={!targetId || exporting === 'pdf'}
              className="btn-secondary"
            >
              {exporting === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
              PDF
            </button>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!report}
            className="btn-secondary sm:ml-auto"
          >
            <Printer className="h-4 w-4" /> Print / PDF
          </button>
        </div>
      </form>

      {!report ? (
        <div className="surface animate-fade-up p-8 text-center sm:p-10">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-ink-100 text-ink-400">
            <Table2 className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-semibold text-ink-800">No report generated yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-ink-500">
            Choose a target and report type, then click Generate to preview results. CSV and Excel downloads
            are available once a target is selected.
          </p>
        </div>
      ) : (
        <div className="surface animate-fade-up overflow-hidden">
          <div className="flex flex-col gap-1 border-b border-ink-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h2 className="section-title">{report.title}</h2>
              <p className="mt-0.5 text-xs text-ink-400">
                {report.rows?.length || 0} row{(report.rows?.length || 0) === 1 ? '' : 's'}
                {generatedAt ? ` · generated ${formatDateTime(generatedAt)}` : ''}
              </p>
            </div>
            <span className="badge-info self-start sm:self-auto">
              {mode === 'election' ? 'Election' : 'Screening'}
            </span>
          </div>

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
                      <tr key={idx}>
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
    </div>
  );
}
