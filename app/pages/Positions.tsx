import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { ArrowLeft, ClipboardList, Plus, Pencil, Trash2, Users, Save, X, Layers } from 'lucide-react';

export default function Positions() {
  const { id } = useParams();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const scoped = location.pathname.startsWith('/elections/');
  const routeElectionId = scoped ? id : undefined;

  const [elections, setElections] = useState<any[]>([]);
  const [selectedElection, setSelectedElection] = useState(routeElectionId || '');
  const [positions, setPositions] = useState<any[]>([]);
  const [candidates, setCandidates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', seats: '1', maxSelections: '1', description: '', allow_abstention: false });

  const electionId = routeElectionId || selectedElection;

  useEffect(() => {
    if (!scoped) {
      api
        .get('/elections')
        .then((d: any) => {
          const list = d.elections || [];
          setElections(list);
          if (!selectedElection && list[0]) setSelectedElection(list[0].id);
        })
        .catch(() => {});
    }
  }, [scoped, selectedElection]);

  const load = useCallback(() => {
    if (!electionId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    Promise.all([
      api.get(`/positions?election_id=${electionId}`),
      api.get(`/candidates?election_id=${electionId}`).catch(() => ({ candidates: [] })),
    ])
      .then(([positionsRes, candidatesRes]: any[]) => {
        setPositions(positionsRes.positions || []);
        setCandidates(candidatesRes.candidates || []);
        setError('');
      })
      .catch((err: any) => setError(err.data?.error || 'Could not load positions'))
      .finally(() => setLoading(false));
  }, [electionId]);

  useEffect(() => {
    load();
  }, [load]);

  const candidatesByPosition = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const c of candidates) {
      if (!c.position_id) continue;
      const list = map.get(c.position_id) || [];
      list.push(c);
      map.set(c.position_id, list);
    }
    return map;
  }, [candidates]);

  const resetForm = () => {
    setForm({ name: '', seats: '1', maxSelections: '1', description: '', allow_abstention: false });
    setEditingId(null);
  };

  const startEdit = (position: any) => {
    setEditingId(position.id);
    setForm({
      name: position.name || '',
      seats: String(position.seats || 1),
      maxSelections: String(position.max_selections ?? position.seats ?? 1),
      description: position.description || '',
      allow_abstention: Boolean(position.allow_abstention),
    });
    setMessage('');
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!electionId) {
      setError('Select an election first');
      return;
    }
    if (!form.name.trim()) {
      setError('Position name is required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        election_id: electionId,
        name: form.name.trim(),
        seats: Math.max(1, Number(form.seats || 1)),
        max_selections: Math.max(1, Number(form.maxSelections || form.seats || 1)),
        description: form.description.trim() || null,
        allow_abstention: form.allow_abstention,
      };
      if (editingId) {
        await api.patch(`/positions?id=${editingId}`, payload);
        setMessage('Position updated.');
      } else {
        await api.post('/positions', payload);
        setMessage('Position added. Add candidates to this post next.');
      }
      resetForm();
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not save position');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (position: any) => {
    if (!window.confirm(`Delete "${position.name}"? Candidates will be unassigned from this position.`)) return;
    setError('');
    setMessage('');
    try {
      await api.del(`/positions?id=${position.id}`);
      setMessage('Position deleted.');
      if (editingId === position.id) resetForm();
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not delete position');
    }
  };

  const backHref = scoped ? `/elections/${electionId}` : '/elections';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link to={backHref} className="link inline-flex items-center gap-1.5">
            <ArrowLeft className="h-4 w-4" /> {scoped ? 'Back to election' : 'Elections'}
          </Link>
          <h1 className="page-title mt-2">{editingId ? 'Edit Position' : 'Positions & Posts'}</h1>
          <p className="page-subtitle">Create each post, then add its candidates with photos.</p>
        </div>
        {electionId && (
          <Link to={`/elections/${electionId}/candidates${searchParams.get('position_id') ? `?position_id=${searchParams.get('position_id')}` : ''}`} className="btn-secondary self-start">
            <Users className="h-4 w-4" /> View candidates
          </Link>
        )}
      </div>

      {!scoped && (
        <div className="surface p-4">
          <label className="label">Election</label>
          <select
            value={selectedElection}
            onChange={(e) => {
              setSelectedElection(e.target.value);
              resetForm();
              setMessage('');
              setError('');
            }}
            className="input max-w-md"
          >
            <option value="">Select an election...</option>
            {elections.map((e) => (
              <option key={e.id} value={e.id}>{e.name} ({e.session})</option>
            ))}
          </select>
          {!elections.length && (
            <p className="field-hint">
              No elections yet. <Link to="/elections/new" className="link">Create one first</Link>.
            </p>
          )}
        </div>
      )}

      {message && (
        <div className="animate-fade-up rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{message}</div>
      )}
      {error && (
        <div className="animate-fade-up rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {electionId && (
        <form onSubmit={onSubmit} className="surface animate-fade-up p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              {editingId ? <Pencil className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            </span>
            <h2 className="section-title">{editingId ? 'Edit position' : 'Add a position'}</h2>
            {editingId && (
              <button type="button" onClick={resetForm} className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-ink-500 hover:text-ink-800">
                <X className="h-3.5 w-3.5" /> Cancel edit
              </button>
            )}
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="lg:col-span-2">
              <label className="label">Position name *</label>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="input"
                placeholder="e.g. President, General Secretary"
              />
            </div>
            <div>
              <label className="label">Number of seats</label>
              <input
                value={form.seats}
                onChange={(e) => setForm({ ...form, seats: e.target.value })}
                type="number"
                min={1}
                className="input"
              />
            </div>
            <div>
              <label className="label">Max selections per ballot</label>
              <input
                value={form.maxSelections}
                onChange={(e) => setForm({ ...form, maxSelections: e.target.value })}
                type="number"
                min={1}
                max={Math.max(1, Number(form.seats || 1))}
                className="input"
              />
              <p className="field-hint">e.g. set 4 to let voters pick up to 4 of the candidates.</p>
            </div>
            <div>
              <label className="label">Description</label>
              <input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="input"
                placeholder="Optional role summary"
              />
            </div>
          </div>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-600">
              <input
                type="checkbox"
                checked={form.allow_abstention}
                onChange={(e) => setForm({ ...form, allow_abstention: e.target.checked })}
                className="h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500/20"
              />
              Allow voters to abstain for this position
            </label>
            <button type="submit" disabled={saving} className="btn-primary">
              {editingId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {saving ? 'Saving...' : editingId ? 'Save position' : 'Add position'}
            </button>
          </div>
        </form>
      )}

      {electionId && (
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="section-title">Positions ({positions.length})</h2>
          </div>
          {loading ? (
            <div className="surface h-32 animate-pulse bg-ink-100/60" />
          ) : positions.length ? (
            <div className="grid gap-4 lg:grid-cols-2">
              {positions.map((p, index) => {
                const postCandidates = candidatesByPosition.get(p.id) || [];
                return (
                  <div key={p.id} className="surface surface-hover animate-fade-up p-5" style={{ animationDelay: `${index * 50}ms` }}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                          <ClipboardList className="h-5 w-5" />
                        </div>
                        <div>
                          <h3 className="font-display text-base font-bold text-ink-900">{p.name}</h3>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-500">
                            <span className="badge-info"><Layers className="h-3 w-3" /> {p.seats} seat{p.seats === 1 ? '' : 's'}</span>
                            <span className="badge-neutral">{postCandidates.length} candidate{postCandidates.length === 1 ? '' : 's'}</span>
                            {p.allow_abstention && <span className="badge-neutral">Abstention allowed</span>}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button onClick={() => startEdit(p)} className="rounded-lg p-2 text-ink-500 transition hover:bg-brand-50 hover:text-brand-600" aria-label={`Edit ${p.name}`}>
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button onClick={() => remove(p)} className="rounded-lg p-2 text-ink-500 transition hover:bg-red-50 hover:text-red-600" aria-label={`Delete ${p.name}`}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    {p.description && <p className="mt-3 text-sm leading-relaxed text-ink-500">{p.description}</p>}

                    <div className="mt-4 rounded-xl border border-ink-100 bg-ink-50/60 p-3">
                      {postCandidates.length ? (
                        <div className="flex flex-wrap gap-2">
                          {postCandidates.map((c) => (
                            <span key={c.id} className="inline-flex items-center gap-2 rounded-full border border-ink-200 bg-white py-1 pl-1 pr-2.5 text-xs font-medium text-ink-700">
                              {c.photo_url ? (
                                <img src={c.photo_url} alt={c.full_name} className="h-6 w-6 rounded-full object-cover" />
                              ) : (
                                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-50 text-[10px] font-bold text-brand-600">
                                  {c.full_name?.slice(0, 1).toUpperCase()}
                                </span>
                              )}
                              {c.full_name}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-ink-500">No candidates for this position yet.</p>
                      )}
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Link to={`/elections/${electionId}/candidates?position_id=${p.id}`} className="btn-primary btn-sm">
                          <Plus className="h-3.5 w-3.5" /> Add candidate to {p.name}
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="surface p-10 text-center">
              <ClipboardList className="mx-auto h-8 w-8 text-ink-300" />
              <p className="mt-2 text-sm text-ink-500">No positions yet. Add the first post above.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
