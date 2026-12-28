import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { BarChart3, Download, Printer, FileText } from 'lucide-react';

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
    if (!Number.isNaN(d.getTime())) return d.toLocaleString();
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
  const [type, setType] = useState(canElection ? 'summary' : 'summary');
  const [report, setReport] = useState<any>(null);
  const [generating, setGenerating] = useState(false);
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
    } catch (err: any) {
      setError(err.data?.error || 'Could not generate report');
      setReport(null);
    } finally {
      setGenerating(false);
    }
  };

  const downloadFile = async (format: 'csv' | 'xlsx') => {
    if (!targetId) return;
    setError('');
    const label = format === 'csv' ? 'CSV' : 'Excel';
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
    }
  };

  return (
    <div className="space-y-6">
      <style>{`@media print { nav, .no-print { display: none !important; } }`}</style>
      <div className="flex items-center gap-2">
        <BarChart3 size={22} className="text-brand-600" />
        <h1 className="text-2xl font-bold text-gray-900">Reports</h1>
      </div>

      {error && <div className="text-sm text-red-600 bg-red-50 border border-red-200 p-3 rounded-lg">{error}</div>}

      <form onSubmit={generate} className="no-print bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-4">
        {(canElection && canScreening) && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => switchMode('election')}
              className={`px-4 py-2 text-sm font-medium rounded-lg border ${mode === 'election' ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
            >
              Election Reports
            </button>
            <button
              type="button"
              onClick={() => switchMode('screening')}
              className={`px-4 py-2 text-sm font-medium rounded-lg border ${mode === 'screening' ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
            >
              Screening Reports
            </button>
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {mode === 'election' ? 'Election' : 'Screening exercise'}
            </label>
            <select value={targetId} onChange={(e) => setTargetId(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500">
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
            <label className="block text-sm font-medium text-gray-700 mb-1">Report type</label>
            <select value={type} onChange={(e) => setType(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500">
              {options.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-2">
            <button type="submit" disabled={generating} className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg disabled:opacity-70">
              <FileText size={16} className="inline mr-1" /> {generating ? 'Generating...' : 'Generate'}
            </button>
            <button type="button" onClick={() => downloadFile('csv')} disabled={!targetId} className="px-4 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-sm font-medium rounded-lg disabled:opacity-50">
              <Download size={16} className="inline mr-1" /> CSV
            </button>
            <button type="button" onClick={() => downloadFile('xlsx')} disabled={!targetId} className="px-4 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-sm font-medium rounded-lg disabled:opacity-50">
              <Download size={16} className="inline mr-1" /> Excel
            </button>
            <button type="button" onClick={() => window.print()} disabled={!report} className="px-4 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-sm font-medium rounded-lg disabled:opacity-50">
              <Printer size={16} className="inline mr-1" /> Print / PDF
            </button>
          </div>
        </div>
      </form>

      {!report ? (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
          <p className="text-sm text-gray-500">Choose a target and report type, then click Generate to preview the report. CSV/Excel downloads and printing are available once a target is selected.</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
          <h2 className="text-lg font-semibold text-gray-900 mb-3">{report.title}</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left">
                  {(report.columns || []).map((col: any) => (
                    <th key={col.key} className="px-3 py-2 text-gray-500 font-medium">{col.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(report.rows || []).map((row: any, idx: number) => (
                  <tr key={idx} className="border-b border-gray-100">
                    {(report.columns || []).map((col: any) => (
                      <td key={col.key} className="px-3 py-2 text-gray-700">{displayValue(row[col.key])}</td>
                    ))}
                  </tr>
                ))}
                {!report.rows?.length && (
                  <tr>
                    <td colSpan={(report.columns || []).length || 1} className="px-3 py-6 text-center text-gray-500">No rows for this report.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
