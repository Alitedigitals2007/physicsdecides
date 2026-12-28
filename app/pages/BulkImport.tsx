import { useState } from 'react';
import { api } from '../lib/api';
import { Upload } from 'lucide-react';
import * as XLSX from 'xlsx';

const TYPES = [
  { value: 'voters', label: 'Voters (needs election ID)' },
  { value: 'candidates', label: 'Candidates (needs election ID)' },
  { value: 'screening_applicants', label: 'Screening applicants (needs exercise ID)' },
  { value: 'officers', label: 'Officers (email, role)' },
];

export default function BulkImport() {
  const [type, setType] = useState('voters');
  const [electionId, setElectionId] = useState('');
  const [exerciseId, setExerciseId] = useState('');
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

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
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <Upload size={22} className="text-brand-600" /> Bulk Import
        </h1>
        <p className="text-gray-600 mt-1">Upload an Excel/CSV file, validate first with a dry run, then confirm the import.</p>
      </div>

      {message && <div className="text-sm text-green-700 bg-green-50 border border-green-200 p-3 rounded-lg">{message}</div>}
      {error && <div className="text-sm text-red-600 bg-red-50 border border-red-200 p-3 rounded-lg">{error}</div>}

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Import type</label>
            <select
              value={type}
              onChange={(e) => {
                setType(e.target.value);
                setSummary(null);
              }}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500"
            >
              {TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>
          {needsElection && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Election ID</label>
              <input value={electionId} onChange={(e) => setElectionId(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
          )}
          {needsExercise && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Screening exercise ID</label>
              <input value={exerciseId} onChange={(e) => setExerciseId(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Spreadsheet</label>
            <input type="file" accept=".xlsx,.xls,.csv" onChange={onFile} className="w-full text-sm text-gray-600" />
          </div>
        </div>

        {rows.length > 0 && (
          <div>
            <p className="text-sm text-gray-600 mb-2">{rows.length} row(s) parsed from {fileName}. Preview of first 5:</p>
            <div className="overflow-x-auto border border-gray-200 rounded-lg">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 text-left">
                    {Object.keys(rows[0]).map((h) => (
                      <th key={h} className="px-3 py-2 text-gray-500 font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 5).map((r, i) => (
                    <tr key={i} className="border-t border-gray-100">
                      {Object.keys(rows[0]).map((h) => (
                        <td key={h} className="px-3 py-2 text-gray-700">{r[h]}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex gap-3 mt-4">
              <button
                disabled={loading}
                onClick={() => submit(true)}
                className="px-4 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-sm font-medium rounded-lg disabled:opacity-70"
              >
                {loading ? 'Working...' : 'Validate (dry run)'}
              </button>
              <button
                disabled={loading}
                onClick={() => submit(false)}
                className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg disabled:opacity-70"
              >
                Confirm Import
              </button>
            </div>
          </div>
        )}
      </div>

      {summary && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-4">
          <h2 className="font-semibold text-gray-900">Import Summary</h2>
          <div className="grid grid-cols-4 gap-4 text-sm">
            <div className="bg-gray-50 p-3 rounded-lg"><p className="text-gray-500">Total</p><p className="font-bold text-lg">{summary.total}</p></div>
            <div className="bg-green-50 p-3 rounded-lg"><p className="text-green-700">Accepted</p><p className="font-bold text-lg text-green-700">{summary.accepted}</p></div>
            <div className="bg-red-50 p-3 rounded-lg"><p className="text-red-700">Rejected</p><p className="font-bold text-lg text-red-700">{summary.rejected}</p></div>
            <div className="bg-gray-50 p-3 rounded-lg"><p className="text-gray-500">Mode</p><p className="font-bold text-lg">{summary.dryRun ? 'Dry run' : 'Imported'}</p></div>
          </div>
          {summary.rejectedRows?.length > 0 && (
            <div className="overflow-x-auto border border-gray-200 rounded-lg">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 text-left">
                    <th className="px-3 py-2 text-gray-500 font-medium">Row</th>
                    <th className="px-3 py-2 text-gray-500 font-medium">Data</th>
                    <th className="px-3 py-2 text-gray-500 font-medium">Errors</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.rejectedRows.map((r: any, i: number) => (
                    <tr key={i} className="border-t border-gray-100">
                      <td className="px-3 py-2">{r.row}</td>
                      <td className="px-3 py-2 text-gray-600">{JSON.stringify(r.data)}</td>
                      <td className="px-3 py-2 text-red-600">{r.errors.join('; ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
