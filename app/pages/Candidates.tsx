import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import {
  ArrowLeft, Camera, Check, CheckCircle2, ImagePlus, Loader2, Pencil, Plus,
  Trash2, UserRound, X, Save, Users,
} from 'lucide-react';
import { fileToResizedDataUrl } from '../lib/image';

interface CandidateForm {
  full_name: string;
  email: string;
  departmental_identifier: string;
  position_id: string;
  biography: string;
  manifesto: string;
  photo_url: string;
  is_approved: boolean;
}

const emptyForm: CandidateForm = {
  full_name: '',
  email: '',
  departmental_identifier: '',
  position_id: '',
  biography: '',
  manifesto: '',
  photo_url: '',
  is_approved: true,
};

export default function Candidates() {
  const { id } = useParams();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const scoped = location.pathname.startsWith('/elections/');
  const directEdit = !scoped && location.pathname.startsWith('/candidates/') && Boolean(id);
  const routeElectionId = scoped ? id : undefined;

  const [elections, setElections] = useState<any[]>([]);
  const [selectedElection, setSelectedElection] = useState(routeElectionId || '');
  const [positions, setPositions] = useState<any[]>([]);
  const [candidates, setCandidates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CandidateForm>({ ...emptyForm, position_id: searchParams.get('position_id') || '' });
  const fileRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const electionId = routeElectionId || selectedElection;

  useEffect(() => {
    if (!scoped) {
      api
        .get('/elections')
        .then((d: any) => {
          const list = d.elections || [];
          setElections(list);
          if (!selectedElection && !directEdit && list[0]) setSelectedElection(list[0].id);
        })
        .catch(() => {});
    }
  }, [scoped, selectedElection, directEdit]);

  useEffect(() => {
    if (!directEdit || !id) return;
    api
      .get(`/candidates?id=${id}`)
      .then((d: any) => {
        const c = d.candidate;
        if (!c) return;
        setSelectedElection(c.election_id);
        setEditingId(c.id);
        setForm({
          full_name: c.full_name || '',
          email: c.email || '',
          departmental_identifier: c.departmental_identifier || '',
          position_id: c.position_id || '',
          biography: c.biography || '',
          manifesto: c.manifesto || '',
          photo_url: c.photo_url || '',
          is_approved: Boolean(c.is_approved),
        });
      })
      .catch((err: any) => setError(err.data?.error || 'Candidate not found'));
  }, [directEdit, id]);

  const load = useCallback(() => {
    if (!electionId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    Promise.all([
      api.get(`/positions?election_id=${electionId}`),
      api.get(`/candidates?election_id=${electionId}`),
    ])
      .then(([positionsRes, candidatesRes]: any[]) => {
        const pos = positionsRes.positions || [];
        setPositions(pos);
        setCandidates(candidatesRes.candidates || []);
        setForm((current) => ({
          ...current,
          position_id:
            current.position_id && pos.some((p: any) => p.id === current.position_id)
              ? current.position_id
              : pos[0]?.id || '',
        }));
        setError('');
      })
      .catch((err: any) => setError(err.data?.error || 'Could not load candidates'))
      .finally(() => setLoading(false));
  }, [electionId]);

  useEffect(() => {
    load();
  }, [load]);

  const grouped = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const c of candidates) {
      const key = c.position_id || 'unassigned';
      const list = map.get(key) || [];
      list.push(c);
      map.set(key, list);
    }
    return map;
  }, [candidates]);

  const resetForm = () => {
    setEditingId(null);
    setForm({ ...emptyForm, position_id: positions[0]?.id || '' });
    if (fileRef.current) fileRef.current.value = '';
  };

  const scrollToForm = () => {
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const startAdd = (positionId?: string) => {
    setEditingId(null);
    setError('');
    setMessage('');
    setForm({ ...emptyForm, position_id: positionId || positions[0]?.id || '' });
    if (fileRef.current) fileRef.current.value = '';
    scrollToForm();
  };

  const startEdit = (candidate: any) => {
    setEditingId(candidate.id);
    setError('');
    setMessage('');
    setForm({
      full_name: candidate.full_name || '',
      email: candidate.email || '',
      departmental_identifier: candidate.departmental_identifier || '',
      position_id: candidate.position_id || '',
      biography: candidate.biography || '',
      manifesto: candidate.manifesto || '',
      photo_url: candidate.photo_url || '',
      is_approved: Boolean(candidate.is_approved),
    });
    if (fileRef.current) fileRef.current.value = '';
    scrollToForm();
  };

  const onFileSelected = async (file?: File | null) => {
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const dataUrl = await fileToResizedDataUrl(file);
      setForm((current) => ({ ...current, photo_url: dataUrl }));
    } catch (err: any) {
      setError(err.message || 'Could not process image');
    } finally {
      setUploading(false);
    }
  };

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!electionId) {
      setError('Select an election first');
      return;
    }
    if (!form.full_name.trim()) {
      setError('Candidate name is required');
      return;
    }
    if (!form.position_id) {
      setError('Select a position for this candidate');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        election_id: electionId,
        position_id: form.position_id,
        full_name: form.full_name.trim(),
        email: form.email.trim() || null,
        departmental_identifier: form.departmental_identifier.trim() || null,
        biography: form.biography.trim() || null,
        manifesto: form.manifesto.trim() || null,
        photo_url: form.photo_url || null,
        is_approved: form.is_approved,
      };
      if (editingId) {
        await api.patch(`/candidates?id=${editingId}`, payload);
        setMessage('Candidate updated.');
      } else {
        await api.post('/candidates', payload);
        setMessage('Candidate added.');
      }
      resetForm();
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not save candidate');
    } finally {
      setSaving(false);
    }
  };

  const toggleApproved = async (candidate: any) => {
    setError('');
    try {
      await api.patch(`/candidates?id=${candidate.id}`, { is_approved: !candidate.is_approved });
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not update candidate');
    }
  };

  const remove = async (candidate: any) => {
    if (!window.confirm(`Delete candidate "${candidate.full_name}"?`)) return;
    setError('');
    setMessage('');
    try {
      await api.del(`/candidates?id=${candidate.id}`);
      setMessage('Candidate deleted.');
      if (editingId === candidate.id) resetForm();
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not delete candidate');
    }
  };

  const backHref = scoped ? `/elections/${electionId}` : '/elections';
  const groupedPositions = positions.filter((p) => grouped.has(p.id));
  const unassigned = grouped.get('unassigned') || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link to={backHref} className="link inline-flex items-center gap-1.5">
            <ArrowLeft className="h-4 w-4" /> {scoped ? 'Back to election' : 'Elections'}
          </Link>
          <h1 className="page-title mt-2">Candidates</h1>
          <p className="page-subtitle">Add candidates under each position with a photo from your phone.</p>
        </div>
        {electionId && (
          <Link to={`/elections/${electionId}/positions`} className="btn-secondary self-start">
            <Plus className="h-4 w-4" /> Manage positions
          </Link>
        )}
      </div>

      {!scoped && !directEdit && (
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
            <p className="field-hint">No elections yet. <Link to="/elections/new" className="link">Create one first</Link>.</p>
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
        <form ref={formRef} onSubmit={onSubmit} className="surface animate-fade-up scroll-mt-24 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                {editingId ? <Pencil className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              </span>
              <h2 className="section-title">{editingId ? 'Edit candidate' : 'Add a candidate'}</h2>
            </div>
            {editingId && (
              <button type="button" onClick={resetForm} className="inline-flex items-center gap-1 text-xs font-medium text-ink-500 hover:text-ink-800">
                <X className="h-3.5 w-3.5" /> Cancel edit
              </button>
            )}
          </div>

          {!positions.length ? (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              Create a position first before adding candidates.{' '}
              <Link to={`/elections/${electionId}/positions`} className="font-semibold underline">Go to positions</Link>
            </div>
          ) : (
            <div className="mt-5 grid gap-5 lg:grid-cols-[180px_1fr]">
              <div>
                <label className="label">Candidate photo</label>
                <div className="relative mx-auto aspect-square w-36 overflow-hidden rounded-2xl border-2 border-dashed border-ink-200 bg-ink-50 lg:mx-0 lg:w-full">
                  {form.photo_url ? (
                    <img src={form.photo_url} alt="Candidate preview" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center text-ink-400">
                      {uploading ? <Loader2 className="h-7 w-7 animate-spin" /> : <Camera className="h-7 w-7" />}
                      <span className="mt-2 text-xs font-medium">{uploading ? 'Processing...' : 'No photo yet'}</span>
                    </div>
                  )}
                  {uploading && form.photo_url && (
                    <div className="absolute inset-0 flex items-center justify-center bg-white/70">
                      <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
                    </div>
                  )}
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => onFileSelected(e.target.files?.[0])}
                />
                <div className="mt-3 flex flex-col gap-2">
                  <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="btn-secondary btn-sm w-full">
                    <ImagePlus className="h-3.5 w-3.5" /> {form.photo_url ? 'Change photo' : 'Upload / take photo'}
                  </button>
                  {form.photo_url && (
                    <button
                      type="button"
                      onClick={() => {
                        setForm((c) => ({ ...c, photo_url: '' }));
                        if (fileRef.current) fileRef.current.value = '';
                      }}
                      className="text-xs font-medium text-red-600 hover:underline"
                    >
                      Remove photo
                    </button>
                  )}
                </div>
                <p className="field-hint mt-2 text-center lg:text-left">Photos are resized automatically for mobile.</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">Full name *</label>
                  <input
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    className="input"
                    placeholder="Jane Doe"
                  />
                </div>
                <div>
                  <label className="label">Position *</label>
                  <select
                    value={form.position_id}
                    onChange={(e) => setForm({ ...form, position_id: e.target.value })}
                    className="input"
                  >
                    <option value="">Select a position...</option>
                    {positions.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Email</label>
                  <input
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    type="email"
                    className="input"
                    placeholder="candidate@physics.edu"
                  />
                </div>
                <div>
                  <label className="label">Departmental identifier</label>
                  <input
                    value={form.departmental_identifier}
                    onChange={(e) => setForm({ ...form, departmental_identifier: e.target.value })}
                    className="input"
                    placeholder="PHYS-2026-001"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="label">Short biography</label>
                  <textarea
                    value={form.biography}
                    onChange={(e) => setForm({ ...form, biography: e.target.value })}
                    rows={2}
                    className="input"
                    placeholder="Level 300 Physics student, former class rep..."
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="label">Manifesto</label>
                  <textarea
                    value={form.manifesto}
                    onChange={(e) => setForm({ ...form, manifesto: e.target.value })}
                    rows={3}
                    className="input"
                    placeholder="What the candidate stands for"
                  />
                </div>
                <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink-700 sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={form.is_approved}
                    onChange={(e) => setForm({ ...form, is_approved: e.target.checked })}
                    className="h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500/20"
                  />
                  Approved to appear on the ballot
                </label>
                <div className="flex flex-col gap-2 sm:col-span-2 sm:flex-row sm:justify-end">
                  {editingId && (
                    <button type="button" onClick={resetForm} className="btn-secondary">Cancel</button>
                  )}
                  <button type="submit" disabled={saving || uploading} className="btn-primary">
                    {editingId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                    {saving ? 'Saving...' : editingId ? 'Save candidate' : 'Add candidate'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </form>
      )}

      {electionId && (
        <div className="space-y-8">
          {loading ? (
            <div className="surface h-40 animate-pulse bg-ink-100/60" />
          ) : !positions.length ? (
            <div className="surface p-10 text-center">
              <Users className="mx-auto h-8 w-8 text-ink-300" />
              <p className="mt-2 text-sm text-ink-500">Add positions first to organise candidates.</p>
            </div>
          ) : !candidates.length ? (
            <div className="surface p-10 text-center">
              <UserRound className="mx-auto h-8 w-8 text-ink-300" />
              <p className="mt-2 text-sm text-ink-500">No candidates added yet.</p>
            </div>
          ) : (
            <>
              {groupedPositions.map((position) => {
                const list = grouped.get(position.id) || [];
                return (
                  <section key={position.id} className="animate-fade-up">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="section-title">{position.name}</h2>
                        <p className="text-xs text-ink-500">{list.length} candidate{list.length === 1 ? '' : 's'}</p>
                      </div>
                      <button onClick={() => startAdd(position.id)} className="btn-secondary btn-sm">
                        <Plus className="h-3.5 w-3.5" /> Add to {position.name}
                      </button>
                    </div>
                    {list.length ? (
                      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        {list.map((c) => (
                          <CandidateCard
                            key={c.id}
                            candidate={c}
                            onToggle={() => toggleApproved(c)}
                            onEdit={() => startEdit(c)}
                            onDelete={() => remove(c)}
                          />
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-dashed border-ink-200 bg-white/60 p-5 text-sm text-ink-500">
                        No candidates for {position.name} yet.{' '}
                        <button onClick={() => startAdd(position.id)} className="link">Add the first one</button>
                      </div>
                    )}
                  </section>
                );
              })}
              {unassigned.length > 0 && (
                <section>
                  <h2 className="section-title mb-3">Unassigned candidates</h2>
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {unassigned.map((c) => (
                      <CandidateCard
                        key={c.id}
                        candidate={c}
                        onToggle={() => toggleApproved(c)}
                        onEdit={() => startEdit(c)}
                        onDelete={() => remove(c)}
                      />
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function CandidateCard({
  candidate,
  onToggle,
  onEdit,
  onDelete,
}: {
  candidate: any;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <article className="surface surface-hover overflow-hidden">
      <div className="relative h-28 bg-gradient-to-br from-brand-100 via-brand-50 to-cyan-50">
        {candidate.photo_url ? (
          <img src={candidate.photo_url} alt={candidate.full_name} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center font-display text-3xl font-extrabold text-brand-300">
            {candidate.full_name?.slice(0, 2).toUpperCase()}
          </div>
        )}
        {candidate.photo_url && (
          <img
            src={candidate.photo_url}
            alt={candidate.full_name}
            className="absolute -bottom-7 left-4 h-16 w-16 rounded-2xl border-4 border-white object-cover shadow-md"
          />
        )}
        <span className={`absolute right-3 top-3 ${candidate.is_approved ? 'badge-success' : 'badge-warning'}`}>
          {candidate.is_approved ? <CheckCircle2 className="h-3 w-3" /> : null}
          {candidate.is_approved ? 'Approved' : 'Pending'}
        </span>
      </div>
      <div className={`p-4 ${candidate.photo_url ? 'pt-10' : ''}`}>
        <h3 className="font-display text-base font-bold text-ink-900">{candidate.full_name}</h3>
        {candidate.email && <p className="mt-0.5 truncate text-xs text-ink-500">{candidate.email}</p>}
        {candidate.biography && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink-600">{candidate.biography}</p>}
        {candidate.manifesto && !candidate.biography && (
          <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink-600">{candidate.manifesto}</p>
        )}
        <div className="mt-4 flex items-center gap-1 border-t border-ink-100 pt-3">
          <button onClick={onToggle} className="btn-ghost btn-sm">
            {candidate.is_approved ? <X className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
            {candidate.is_approved ? 'Unapprove' : 'Approve'}
          </button>
          <button onClick={onEdit} className="btn-ghost btn-sm ml-auto">
            <Pencil className="h-3.5 w-3.5" /> Edit
          </button>
          <button onClick={onDelete} className="rounded-lg p-2 text-ink-400 transition hover:bg-red-50 hover:text-red-600" aria-label={`Delete ${candidate.full_name}`}>
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </article>
  );
}
