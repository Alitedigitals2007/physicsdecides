import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import {
  AlertCircle, CheckCircle2, FileSpreadsheet, Loader2, ShieldCheck, Upload, XCircle,
} from 'lucide-react';
import * as XLSX from 'xlsx';

const TYPES = [
  { value: 'voters', label: 'Voters (election required)' },
  { value: 'candidates', label: 'Candidates (election required)' },
  { value: 'screening_applicants', label: 'Screening applicants (exercise required)' },
  { value: 'officers', label: 'Officers (email, role)' },
];

export default function BulkImport() {
  const { user } = useAuth();
  const role = user?.role ?? '';
  const [type, setType] = useState('voters');
  const [elections, setElections] = useState<any[]>([]);
  const [exercises, setExercises] = useState<any[]>([]);
  const [electionId, setElectionId] = useState('');
  const [exerciseId, setExerciseId] = useState('');
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (role === 'platform_owner' || role === 'election_officer') {
      api.get('/elections').then((d: any) => setElections(d.elections || [])).catch(() => {});
    }
    if (role === 'platform_owner' || role === 'screening_officer') {
      api.get('/screening').then((d: any) => setExercises(d.exercises || [])).catch(() => {});
    }
  }, [role]);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setSummary(null);
    setMessage('');
    setFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: '' });
      const normalized = json.map((r) => {
        const out: Record<string, string> = {};
        for (const [k, v] of Object.entries(r)) out[String(k).trim()] = String(v ?? '').trim();
        return out;
      });
      setRows(normalized);
    } catch {
      setError('Could not parse file. Use .xlsx, .xls or .csv.');
      setRows([]);
    }
  };

  const submit = async (dryRun: boolean) => {
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const res: any = await api.post('/import', {
        type,
        rows,
        dryRun,
        file_name: fileName || `${type}.csv`,
        election_id: electionId || undefined,
        exercise_id: exerciseId || undefined,
      });
      setSummary(res.summary);
      setMessage(dryRun ? 'Validation complete.' : `Import completed: ${res.summary.accepted} row(s) imported.`);
    } catch (err: any) {
      setError(err.data?.error || 'Import failed');
    } finally {
      setLoading(false);
    }
  };

  const needsElection = type === 'voters' || type === 'candidates';
  const needsExercise = type === 'screening_applicants';

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
          <Upload className="h-5 w-5" />
        </span>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-600">Data tools</p>
          <h1 className="page-title">Bulk Import</h1>
          <p className="page-subtitle">
            Upload an Excel or CSV file, validate rows with a dry run, then confirm the import.
          </p>
        </div>
      </div>

      {message && (
        <div className="animate-fade-up flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {message}
        </div>
      )}
      {error && (
        <div className="animate-fade-up flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> <span className="break-words">{error}</span>
        </div>
      )}

      <div className="surface animate-fade-up space-y-5 p-5 sm:p-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="label">Import type</label>
            <select
              value={type}
              onChange={(e) => {
                setType(e.target.value);
                setSummary(null);
                setMessage('');
              }}
              className="input"
            >
              {TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>

          {needsElection && (
            <div>
              <label className="label">Election</label>
              {elections.length > 0 ? (
                <select value={electionId} onChange={(e) => setElectionId(e.target.value)} className="input">
                  <option value="">Select election...</option>
                  {elections.map((el) => (
                    <option key={el.id} value={el.id}>{el.name} ({el.status})</option>
                  ))}
                </select>
              ) : (
                <input
                  value={electionId}
                  onChange={(e) => setElectionId(e.target.value)}
                  placeholder="Election ID"
                  className="input font-mono text-xs"
                />
              )}
            </div>
          )}

          {needsExercise && (
            <div>
              <label className="label">Screening exercise</label>
              {exercises.length > 0 ? (
                <select value={exerciseId} onChange={(e) => setExerciseId(e.target.value)} className="input">
                  <option value="">Select exercise...</option>
                  {exercises.map((ex) => (
                    <option key={ex.id} value={ex.id}>{ex.title} ({ex.state})</option>
                  ))}
                </select>
              ) : (
                <input
                  value={exerciseId}
                  onChange={(e) => setExerciseId(e.target.value)}
                  placeholder="Screening exercise ID"
                  className="input font-mono text-xs"
                />
              )}
            </div>
          )}

          <div>
            <label className="label">Spreadsheet</label>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={onFile}
              className="block w-full cursor-pointer rounded-xl border border-ink-200 bg-white text-sm text-ink-500 shadow-sm outline-none transition file:mr-3 file:min-h-[2.5rem] file:cursor-pointer file:border-0 file:border-r file:border-ink-200 file:bg-brand-50 file:px-3.5 file:py-2 file:text-sm file:font-semibold file:text-brand-700 hover:file:bg-brand-100 focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10"
            />
            <p className="field-hint">Accepted formats: .xlsx, .xls and .csv</p>
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-brand-100 bg-brand-50/60 p-3.5 text-xs leading-relaxed text-ink-600">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
          <p>
            The first sheet is imported. Column names are trimmed automatically and empty cells are treated
            as blank. Always run a dry run first to catch validation issues before committing rows.
          </p>
        </div>

        {rows.length > 0 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-brand-600" />
                <p className="text-sm font-semibold text-ink-900">
                  {rows.length} row{rows.length === 1 ? '' : 's'} parsed
                </p>
                <span className="badge-neutral max-w-[14rem] truncate">{fileName}</span>
              </div>
              <span className="text-xs text-ink-400">Preview of first 5 rows</span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-ink-200">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="bg-ink-50 text-left">
                    {Object.keys(rows[0]).map((h) => (
                      <th key={h} className="whitespace-nowrap px-3.5 py-2.5 text-xs font-semibold uppercase tracking-wider text-ink-400">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 5).map((r, i) => (
                    <tr key={i} className="border-t border-ink-100">
                      {Object.keys(rows[0]).map((h) => (
                        <td key={h} className="whitespace-nowrap px-3.5 py-2.5 text-ink-700">{r[h] || '—'}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <button disabled={loading} onClick={() => submit(true)} className="btn-secondary">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                {loading ? 'Working...' : 'Validate (dry run)'}
              </button>
              <button disabled={loading} onClick={() => submit(false)} className="btn-primary">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                Confirm import
              </button>
            </div>
          </div>
        )}
      </div>

      {summary && (
        <div className="surface animate-fade-up space-y-5 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="section-title">Import summary</h2>
            <span className={summary.dryRun ? 'badge-warning' : 'badge-success'}>
              {summary.dryRun ? 'Dry run' : 'Imported'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-ink-200 bg-ink-50 p-3.5">
              <p className="text-xs text-ink-500">Total</p>
              <p className="font-display text-2xl font-bold text-ink-900">{summary.total}</p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
              <p className="text-xs text-emerald-700">Accepted</p>
              <p className="font-display text-2xl font-bold text-emerald-700">{summary.accepted}</p>
            </div>
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5">
              <p className="text-xs text-red-700">Rejected</p>
              <p className="font-display text-2xl font-bold text-red-700">{summary.rejected}</p>
            </div>
            <div className="rounded-xl border border-ink-200 bg-ink-50 p-3.5">
              <p className="text-xs text-ink-500">Mode</p>
              <p className="mt-1.5 font-display text-base font-bold text-ink-900">
                {summary.dryRun ? 'Dry run' : 'Imported'}
              </p>
            </div>
          </div>

          {summary.rejectedRows?.length > 0 && (
            <div className="space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-ink-900">
                <XCircle className="h-4 w-4 text-red-500" /> Rejected rows
              </h3>

              <div className="hidden overflow-x-auto rounded-xl border border-ink-200 sm:block">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="bg-ink-50 text-left">
                      <th className="px-3.5 py-2.5 text-xs font-semibold uppercase tracking-wider text-ink-400">Row</th>
                      <th className="px-3.5 py-2.5 text-xs font-semibold uppercase tracking-wider text-ink-400">Data</th>
                      <th className="px-3.5 py-2.5 text-xs font-semibold uppercase tracking-wider text-ink-400">Errors</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.rejectedRows.map((r: any, i: number) => (
                      <tr key={i} className="border-t border-ink-100">
                        <td className="px-3.5 py-2.5 font-medium text-ink-900">{r.row}</td>
                        <td className="max-w-xs break-all px-3.5 py-2.5 font-mono text-xs text-ink-600">
                          {JSON.stringify(r.data)}
                        </td>
                        <td className="px-3.5 py-2.5 text-red-600">{r.errors.join('; ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-2 sm:hidden">
                {summary.rejectedRows.map((r: any, i: number) => (
                  <div key={i} className="rounded-xl border border-red-200 bg-red-50/50 p-3 text-sm">
                    <p className="font-semibold text-ink-900">Row {r.row}</p>
                    <p className="mt-1 break-all font-mono text-xs text-ink-600">{JSON.stringify(r.data)}</p>
                    <p className="mt-1.5 text-xs text-red-700">{r.errors.join('; ')}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
