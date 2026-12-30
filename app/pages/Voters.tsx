import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import {
  ArrowLeft, Plus, Upload, Trash2, Send, Copy, CheckCircle2, Clock3, ShieldCheck,
  Mail, RefreshCw, Pencil, X, Save, Search, Users, Link2, AlertCircle,
} from 'lucide-react';

interface VoterForm {
  full_name: string;
  email: string;
  departmental_identifier: string;
  level: string;
  class_group: string;
  is_accredited: boolean;
}

const emptyForm: VoterForm = {
  full_name: '',
  email: '',
  departmental_identifier: '',
  level: '',
  class_group: '',
  is_accredited: false,
};

interface LinkResult {
  voterId?: string;
  full_name: string;
  email: string;
  link: string;
  emailSent?: boolean;
  reused?: boolean;
}

function parseVoterLines(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split(/[,\t;]/).map((p) => p.trim());
      if (parts.length >= 3) {
        return {
          full_name: parts[0],
          email: parts[1],
          departmental_identifier: parts[2],
          level: parts[3] || undefined,
          class_group: parts[4] || undefined,
        };
      }
      if (parts.length === 2) {
        return { full_name: parts[0], email: parts[1] };
      }
      const angle = line.match(/^(.+?)\s*<([^>]+)>$/);
      if (angle) return { full_name: angle[1].trim(), email: angle[2].trim() };
      const email = line.trim();
      const namePart = email.split('@')[0].replace(/[._-]+/g, ' ');
      return { full_name: namePart, email };
    });
}

function credentialStatus(voter: any) {
  const cred = voter.credential;
  if (!cred) return { label: 'No accreditation link', tone: 'badge-neutral', link: null as string | null };
  if (cred.status === 'used') return { label: 'Accreditation completed', tone: 'badge-success', link: null };
  if (cred.status === 'revoked') return { label: 'Revoked', tone: 'badge-danger', link: null };
  if (cred.status === 'expired' || new Date(cred.expires_at).getTime() <= Date.now()) {
    return { label: 'Link expired', tone: 'badge-warning', link: null };
  }
  if (cred.status === 'pending') {
    return {
      label: 'Accreditation link ready',
      tone: 'badge-info',
      link: `${window.location.origin}/accreditation?token=${encodeURIComponent(cred.token)}`,
    };
  }
  return { label: cred.status, tone: 'badge-neutral', link: null };
}

export default function Voters() {
  const { id } = useParams();
  const location = useLocation();
  const scoped = location.pathname.startsWith('/elections/');
  const directEdit = !scoped && location.pathname.startsWith('/voters/') && Boolean(id);
  const routeElectionId = scoped ? id : undefined;

  const [elections, setElections] = useState<any[]>([]);
  const [selectedElection, setSelectedElection] = useState(routeElectionId || '');
  const [voters, setVoters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [tab, setTab] = useState<'voters' | 'accreditation'>('voters');
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busy, setBusy] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<VoterForm>({ ...emptyForm });
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkAutoAccredit, setBulkAutoAccredit] = useState(false);
  const [bulkSendLinks, setBulkSendLinks] = useState(false);
  const [linkResults, setLinkResults] = useState<LinkResult[]>([]);
  const [linkSummary, setLinkSummary] = useState('');
  const [linkTitle, setLinkTitle] = useState('Accreditation links');
  const formRef = useRef<HTMLFormElement>(null);

  const electionId = routeElectionId || selectedElection;

  useEffect(() => {
    if (!scoped && !directEdit) {
      api
        .get('/elections')
        .then((d: any) => {
          const list = d.elections || [];
          setElections(list);
          if (!selectedElection && list[0]) setSelectedElection(list[0].id);
        })
        .catch(() => {});
    }
  }, [scoped, directEdit, selectedElection]);

  useEffect(() => {
    if (!directEdit || !id) return;
    api
      .get(`/voters?id=${id}`)
      .then((d: any) => {
        const v = d.voter;
        if (!v) return;
        setSelectedElection(v.election_id);
        setEditingId(v.id);
        setForm({
          full_name: v.full_name || '',
          email: v.email || '',
          departmental_identifier: v.departmental_identifier || '',
          level: v.level || '',
          class_group: v.class_group || '',
          is_accredited: Boolean(v.is_accredited),
        });
      })
      .catch((err: any) => setError(err.data?.error || 'Voter not found'));
  }, [directEdit, id]);

  const load = useCallback(async () => {
    if (!electionId) {
      setVoters([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data: any = await api.get(`/voters?election_id=${electionId}`);
      setVoters(data.voters || []);
      setSelectedIds((current) => current.filter((sid) => (data.voters || []).some((v: any) => v.id === sid)));
      setError('');
    } catch (err: any) {
      setError(err.data?.error || 'Could not load voters');
    } finally {
      setLoading(false);
    }
  }, [electionId]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return voters;
    return voters.filter((v) =>
      `${v.full_name} ${v.email} ${v.departmental_identifier}`.toLowerCase().includes(q)
    );
  }, [voters, query]);

  const stats = useMemo(() => {
    const accredited = voters.filter((v) => v.is_accredited).length;
    const used = voters.filter((v) => v.credential?.status === 'used').length;
    const pending = voters.filter((v) => {
      const s = credentialStatus(v);
      return s.link;
    }).length;
    const noLink = voters.filter((v) => !v.credential && v.is_accredited).length;
    return { total: voters.length, accredited, used, pending, noLink };
  }, [voters]);

  const allSelected = filtered.length > 0 && filtered.every((v) => selectedIds.includes(v.id));
  const toggleAll = () => {
    if (allSelected) {
      setSelectedIds((current) => current.filter((sid) => !filtered.some((v) => v.id === sid)));
    } else {
      setSelectedIds((current) => Array.from(new Set([...current, ...filtered.map((v) => v.id)])));
    }
  };
  const toggleOne = (voterId: string) => {
    setSelectedIds((current) =>
      current.includes(voterId) ? current.filter((x) => x !== voterId) : [...current, voterId]
    );
  };

  const resetForm = () => {
    setEditingId(null);
    setForm({ ...emptyForm });
  };

  const startEdit = (voter: any) => {
    setEditingId(voter.id);
    setError('');
    setMessage('');
    setForm({
      full_name: voter.full_name || '',
      email: voter.email || '',
      departmental_identifier: voter.departmental_identifier || '',
      level: voter.level || '',
      class_group: voter.class_group || '',
      is_accredited: Boolean(voter.is_accredited),
    });
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!electionId) {
      setError('Select an election first');
      return;
    }
    if (!form.full_name.trim() || !form.email.trim()) {
      setError('Full name and email are required');
      return;
    }
    setBusy('single');
    try {
      const payload = {
        election_id: electionId,
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        departmental_identifier: form.departmental_identifier.trim(),
        level: form.level.trim() || null,
        class_group: form.class_group.trim() || null,
        is_accredited: form.is_accredited,
      };
      if (editingId) {
        await api.patch(`/voters?id=${editingId}`, payload);
        setMessage('Voter updated.');
        resetForm();
      } else {
        await api.post('/voters', payload);
        setMessage('Voter added.');
        resetForm();
      }
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not save voter');
    } finally {
      setBusy('');
    }
  };

  const submitBulk = async () => {
    setError('');
    setMessage('');
    setLinkResults([]);
    setLinkSummary('');
    const parsed = parseVoterLines(bulkText);
    if (!parsed.length) {
      setError('Paste at least one voter line');
      return;
    }
    setBusy('bulk');
    try {
      const res: any = await api.post('/voters', {
        action: 'bulk_create',
        election_id: electionId,
        voters: parsed,
        auto_accredit: bulkAutoAccredit,
        send_links: bulkSendLinks,
      });
      const parts = [`${res.createdCount} voter${res.createdCount === 1 ? '' : 's'} added`];
      if (res.skippedCount) parts.push(`${res.skippedCount} skipped`);
      setMessage(parts.join(' • '));
      if (res.skipped?.length) {
        setError(`Skipped rows: ${res.skipped.slice(0, 6).map((s: any) => `#${s.row} ${s.reason}`).join('; ')}${res.skipped.length > 6 ? '…' : ''}`);
      }
      if (res.links?.length) {
        setLinkTitle('Accreditation links');
        setLinkResults(res.links);
        setLinkSummary(`${res.links.length} accreditation link(s) generated • ${res.links.filter((l: any) => l.emailSent).length} email(s) sent`);
      }
      setBulkText('');
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not add voters');
    } finally {
      setBusy('');
    }
  };

  const remove = async (voter: any) => {
    if (!window.confirm(`Delete voter "${voter.full_name}"? Their accreditation links will also be removed.`)) return;
    setError('');
    setMessage('');
    try {
      await api.del(`/voters?id=${voter.id}`);
      setMessage('Voter deleted.');
      if (editingId === voter.id) resetForm();
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not delete voter');
    }
  };

  const bulkDelete = async () => {
    if (!selectedIds.length) return;
    if (!window.confirm(`Delete ${selectedIds.length} selected voter(s)?`)) return;
    setError('');
    setMessage('');
    setBusy('delete');
    try {
      const res: any = await api.post('/voters', {
        action: 'bulk_delete',
        election_id: electionId,
        ids: selectedIds,
      });
      setMessage(`Deleted ${res.deletedCount} voter(s).`);
      setSelectedIds([]);
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not delete selected voters');
    } finally {
      setBusy('');
    }
  };

  const sendAccreditationLink = async (voter: any) => {
    setError('');
    setMessage('');
    setBusy(`send-${voter.id}`);
    try {
      const res: any = await api.post('/accreditation', {
        action: 'resend',
        voter_id: voter.id,
        election_id: voter.election_id || electionId,
      });
      setLinkTitle('Accreditation links');
      setLinkResults([
        { voterId: voter.id, full_name: voter.full_name, email: voter.email, link: res.link, emailSent: res.emailSent, reused: res.reused },
      ]);
      setLinkSummary(res.emailSent ? `Accreditation link emailed to ${voter.email}` : `Accreditation link ready for ${voter.full_name} (email not sent)`);
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not send accreditation link');
    } finally {
      setBusy('');
    }
  };

  const sendAccreditationLinks = async (mode: 'selected' | 'all') => {
    setError('');
    setMessage('');
    setLinkResults([]);
    setLinkSummary('');
    if (!electionId) return;
    if (mode === 'selected' && !selectedIds.length) {
      setError('Select at least one voter first');
      return;
    }
    setBusy(mode === 'selected' ? 'accreditation-selected' : 'accreditation-all');
    try {
      const payload: Record<string, any> = {
        action: 'issue_bulk',
        election_id: electionId,
        auto_accredit: false,
        send_email: true,
      };
      if (mode === 'selected') payload.ids = selectedIds;
      const res: any = await api.post('/accreditation', payload);
      const results = (res.issued || []).map((item: any) => ({
        voterId: item.voterId,
        full_name: item.full_name,
        email: item.email,
        link: item.link,
        emailSent: item.emailSent,
        reused: item.reused,
      }));
      setLinkTitle('Accreditation links');
      setLinkResults(results);
      const sentEmails = results.filter((r: LinkResult) => r.emailSent).length;
      setLinkSummary(
        `${results.length} accreditation link(s) ready • ${sentEmails} email(s) sent${res.alreadyUsedCount ? ` • ${res.alreadyUsedCount} already accredited` : ''}`
      );
      if (mode === 'selected') setSelectedIds([]);
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not generate accreditation links');
    } finally {
      setBusy('');
    }
  };

  const sendVotingLink = async (voter: any) => {
    setError('');
    setMessage('');
    setBusy(`vote-${voter.id}`);
    try {
      const res: any = await api.post('/accreditation', {
        action: 'send_vote_links',
        election_id: electionId,
        ids: [voter.id],
        send_email: true,
      });
      const results = (res.issued || []).map((item: any) => ({
        voterId: item.voterId,
        full_name: item.full_name,
        email: item.email,
        link: item.link,
        emailSent: item.emailSent,
        reused: item.reused,
      }));
      setLinkTitle('Voting links');
      setLinkResults(results);
      const sentEmails = results.filter((r: LinkResult) => r.emailSent).length;
      setLinkSummary(
        results.length
          ? `Voting link ready for ${voter.full_name} • ${sentEmails ? 'email sent' : 'email not sent'}`
          : res.alreadyVotedCount
            ? `${voter.full_name} has already voted`
            : 'No voting link was created'
      );
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not send voting link');
    } finally {
      setBusy('');
    }
  };

  const sendVotingLinks = async (mode: 'selected' | 'accredited') => {
    setError('');
    setMessage('');
    setLinkResults([]);
    setLinkSummary('');
    if (!electionId) return;
    if (mode === 'selected' && !selectedIds.length) {
      setError('Select at least one voter first');
      return;
    }
    setBusy(mode === 'selected' ? 'vote-selected' : 'vote-accredited');
    try {
      const payload: Record<string, any> = {
        action: 'send_vote_links',
        election_id: electionId,
        send_email: true,
      };
      if (mode === 'selected') payload.ids = selectedIds;
      const res: any = await api.post('/accreditation', payload);
      const results = (res.issued || []).map((item: any) => ({
        voterId: item.voterId,
        full_name: item.full_name,
        email: item.email,
        link: item.link,
        emailSent: item.emailSent,
        reused: item.reused,
      }));
      setLinkTitle('Voting links');
      setLinkResults(results);
      const sentEmails = results.filter((r: LinkResult) => r.emailSent).length;
      const parts = [`${results.length} voting link(s) ready`, `${sentEmails} email(s) sent`];
      if (res.alreadyVotedCount) parts.push(`${res.alreadyVotedCount} already voted`);
      setLinkSummary(parts.join(' • '));
      if (mode === 'selected') setSelectedIds([]);
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not send voting links');
    } finally {
      setBusy('');
    }
  };

  const copyText = async (text: string, label = 'Link copied') => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage(label);
    } catch {
      setError('Could not copy automatically — long-press the link to copy.');
    }
  };

  const revoke = async (credentialId: string) => {
    if (!window.confirm('Revoke this accreditation link? The voter will need a new link.')) return;
    setError('');
    setMessage('');
    try {
      await api.post('/accreditation', { action: 'revoke', id: credentialId });
      setMessage('Link revoked.');
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not revoke link');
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
          <h1 className="page-title mt-2">Voters &amp; Accreditation</h1>
          <p className="page-subtitle">Bulk add voters, send accreditation links so they can accredit themselves, then send separate voting links to accredited voters when voting opens.</p>
        </div>
        {electionId && (
          <button
            onClick={() => sendVotingLinks('accredited')}
            disabled={busy === 'vote-accredited' || !stats.accredited}
            className="btn-primary self-start"
            title="Send voting links to all accredited voters (voting must be open)"
          >
            {busy === 'vote-accredited' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Send voting links to all accredited
          </button>
        )}
      </div>

      {!scoped && !directEdit && (
        <div className="surface p-4">
          <label className="label">Election</label>
          <select
            value={selectedElection}
            onChange={(e) => {
              setSelectedElection(e.target.value);
              setSelectedIds([]);
              resetForm();
              setMessage('');
              setError('');
              setLinkResults([]);
              setLinkSummary('');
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

      {electionId && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile label="Total voters" value={stats.total} icon={Users} />
          <StatTile label="Accredited" value={stats.accredited} icon={ShieldCheck} tone="emerald" />
          <StatTile label="Links ready" value={stats.pending} icon={Link2} tone="blue" />
          <StatTile label="Links used" value={stats.used} icon={CheckCircle2} tone="violet" />
        </div>
      )}

      {message && (
        <div className="animate-fade-up flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {message}
        </div>
      )}
      {error && (
        <div className="animate-fade-up flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      {linkResults.length > 0 && (
        <div className="surface animate-fade-up border-brand-200 p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-bold text-ink-900">{linkTitle}</h2>
              <p className="mt-0.5 text-xs text-ink-500">{linkSummary}</p>
            </div>
            <button onClick={() => setLinkResults([])} className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 hover:text-ink-700" aria-label="Dismiss links">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
            {linkResults.map((item, index) => (
              <div key={`${item.voterId || item.email}-${index}`} className="flex flex-col gap-2 rounded-xl border border-ink-100 bg-ink-50/60 p-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink-900">{item.full_name} <span className="font-normal text-ink-500">• {item.email}</span></p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-ink-500">{item.link}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className={item.emailSent ? 'badge-success' : 'badge-warning'}>
                    {item.emailSent ? 'Emailed' : 'Not emailed'}
                  </span>
                  <button onClick={() => copyText(item.link)} className="btn-secondary btn-sm">
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {electionId && (
        <div className="flex gap-1 rounded-2xl border border-ink-200 bg-white p-1 shadow-soft">
          {[
            { key: 'voters', label: 'Voters', icon: Users },
            { key: 'accreditation', label: 'Accreditation & links', icon: Send },
          ].map((item) => (
            <button
              key={item.key}
              onClick={() => setTab(item.key as 'voters' | 'accreditation')}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                tab === item.key ? 'bg-brand-600 text-white shadow-sm' : 'text-ink-600 hover:bg-ink-50'
              }`}
            >
              <item.icon className="h-4 w-4" /> <span className="truncate">{item.label}</span>
            </button>
          ))}
        </div>
      )}

      {electionId && tab === 'voters' && (
        <>
          <form ref={formRef} onSubmit={onSubmit} className="surface animate-fade-up scroll-mt-24 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  {editingId ? <Pencil className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                </span>
                <h2 className="section-title">{editingId ? 'Edit voter' : 'Add a voter'}</h2>
              </div>
              <div className="flex items-center gap-2">
                {editingId && (
                  <button type="button" onClick={resetForm} className="inline-flex items-center gap-1 text-xs font-medium text-ink-500 hover:text-ink-800">
                    <X className="h-3.5 w-3.5" /> Cancel edit
                  </button>
                )}
                <button type="button" onClick={() => setBulkOpen((v) => !v)} className="btn-secondary btn-sm">
                  <Upload className="h-3.5 w-3.5" /> Bulk paste
                </button>
              </div>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="label">Full name *</label>
                <input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="input" placeholder="Jane Doe" />
              </div>
              <div>
                <label className="label">Email *</label>
                <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} type="email" className="input" placeholder="jane@physics.edu" />
              </div>
              <div>
                <label className="label">Identifier</label>
                <input value={form.departmental_identifier} onChange={(e) => setForm({ ...form, departmental_identifier: e.target.value })} className="input" placeholder="Auto from email if blank" />
              </div>
              <div>
                <label className="label">Level</label>
                <input value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })} className="input" placeholder="e.g. 300" />
              </div>
              <div>
                <label className="label">Class group</label>
                <input value={form.class_group} onChange={(e) => setForm({ ...form, class_group: e.target.value })} className="input" placeholder="e.g. Group A" />
              </div>
              <div className="flex items-end">
                <label className="flex min-h-[2.75rem] w-full cursor-pointer items-center gap-2.5 rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-sm shadow-sm transition hover:border-brand-200">
                  <input
                    type="checkbox"
                    checked={form.is_accredited}
                    onChange={(e) => setForm({ ...form, is_accredited: e.target.checked })}
                    className="h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500/20"
                  />
                  <span className="font-medium text-ink-700">Accredit by default</span>
                </label>
              </div>
            </div>
            <div className="mt-4 flex justify-end">
              <button type="submit" disabled={busy === 'single'} className="btn-primary">
                {editingId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                {busy === 'single' ? 'Saving...' : editingId ? 'Save voter' : 'Add voter'}
              </button>
            </div>
          </form>

          {bulkOpen && (
            <div className="surface animate-fade-up border-brand-200 p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="section-title">Bulk add voters</h2>
                  <p className="mt-1 text-sm text-ink-500">
                    Paste one voter per line: <code className="rounded bg-ink-100 px-1.5 py-0.5 text-xs">Full Name, email, identifier</code>. Identifier and name are inferred when omitted.
                  </p>
                </div>
                <button onClick={() => setBulkOpen(false)} className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100" aria-label="Close bulk add">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <textarea
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                rows={6}
                className="input mt-4 font-mono text-xs leading-relaxed sm:text-sm"
                placeholder={'Jane Doe, jane@physics.edu, PHYS-001\nJohn Mensah, john@physics.edu, PHYS-002'}
              />
              <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-4 text-sm text-ink-600">
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={bulkAutoAccredit}
                      onChange={(e) => setBulkAutoAccredit(e.target.checked)}
                      className="h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500/20"
                    />
                    Mark all as accredited by default
                  </label>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={bulkSendLinks}
                      onChange={(e) => setBulkSendLinks(e.target.checked)}
                      className="h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500/20"
                    />
                    Email accreditation links now
                  </label>
                </div>
                <button onClick={submitBulk} disabled={busy === 'bulk' || !bulkText.trim()} className="btn-primary">
                  {busy === 'bulk' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  {busy === 'bulk' ? 'Adding...' : 'Add pasted voters'}
                </button>
              </div>
            </div>
          )}

          <div className="surface p-5 sm:p-6">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="relative w-full md:max-w-xs">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search voters..." className="input pl-10" />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {selectedIds.length > 0 && (
                  <>
                    <span className="text-xs font-semibold text-ink-500">{selectedIds.length} selected</span>
                    <button
                      onClick={() => sendAccreditationLinks('selected')}
                      disabled={busy === 'accreditation-selected'}
                      className="btn-secondary btn-sm"
                      title="Send accreditation links to selected voters"
                    >
                      {busy === 'accreditation-selected' ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
                      Accreditation links
                    </button>
                    <button
                      onClick={() => sendVotingLinks('selected')}
                      disabled={
                        busy === 'vote-selected' ||
                        !voters.some((v) => selectedIds.includes(v.id) && v.is_accredited)
                      }
                      className="btn-secondary btn-sm"
                      title="Send voting links to selected accredited voters (voting must be open)"
                    >
                      {busy === 'vote-selected' ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                      Voting links
                    </button>
                    <button onClick={bulkDelete} disabled={busy === 'delete'} className="btn-danger btn-sm">
                      {busy === 'delete' ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                      Delete
                    </button>
                  </>
                )}
                <button onClick={load} className="btn-ghost btn-sm" aria-label="Refresh voters">
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
                </button>
              </div>
            </div>

            {loading ? (
              <div className="mt-4 h-40 animate-pulse rounded-xl bg-ink-100/60" />
            ) : filtered.length ? (
              <>
                <div className="mt-4 hidden md:block">
                  <div className="overflow-x-auto">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th className="w-10">
                            <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Select all voters" className="h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500/20" />
                          </th>
                          <th>Voter</th>
                          <th>Identifier</th>
                          <th>Accreditation</th>
                          <th>Link status</th>
                          <th className="text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filtered.map((v) => {
                          const status = credentialStatus(v);
                          return (
                            <tr key={v.id}>
                              <td>
                                <input type="checkbox" checked={selectedIds.includes(v.id)} onChange={() => toggleOne(v.id)} aria-label={`Select ${v.full_name}`} className="h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500/20" />
                              </td>
                              <td>
                                <p className="font-semibold text-ink-900">{v.full_name}</p>
                                <p className="text-xs text-ink-500">{v.email}</p>
                              </td>
                              <td className="font-mono text-xs text-ink-600">{v.departmental_identifier}</td>
                              <td>
                                <span className={v.is_accredited ? 'badge-success' : 'badge-warning'}>
                                  {v.is_accredited ? 'Accredited' : 'Pending'}
                                </span>
                              </td>
                              <td>
                                <span className={status.tone}>{status.label}</span>
                              </td>
                              <td>
                                <div className="flex items-center justify-end gap-1">
                                  {status.link && (
                                    <button onClick={() => copyText(status.link!, `Link copied for ${v.full_name}`)} className="rounded-lg p-2 text-ink-500 hover:bg-brand-50 hover:text-brand-600" title="Copy accreditation link">
                                      <Copy className="h-4 w-4" />
                                    </button>
                                  )}
                                  {v.credential?.status !== 'used' && (
                                    <button onClick={() => sendAccreditationLink(v)} disabled={busy === `send-${v.id}`} className="rounded-lg p-2 text-ink-500 hover:bg-brand-50 hover:text-brand-600" title="Send or resend accreditation link">
                                      {busy === `send-${v.id}` ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                                    </button>
                                  )}
                                  {v.is_accredited && (
                                    <button onClick={() => sendVotingLink(v)} disabled={busy === `vote-${v.id}`} className="rounded-lg p-2 text-ink-500 hover:bg-brand-50 hover:text-brand-600" title="Send voting link (voting must be open)">
                                      {busy === `vote-${v.id}` ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                    </button>
                                  )}
                                  <button onClick={() => startEdit(v)} className="rounded-lg p-2 text-ink-500 hover:bg-ink-100 hover:text-ink-900" title="Edit voter">
                                    <Pencil className="h-4 w-4" />
                                  </button>
                                  <button onClick={() => remove(v)} className="rounded-lg p-2 text-ink-400 hover:bg-red-50 hover:text-red-600" title="Delete voter">
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="mt-4 space-y-3 md:hidden">
                  {filtered.map((v) => {
                    const status = credentialStatus(v);
                    return (
                      <div key={v.id} className={`mobile-card ${selectedIds.includes(v.id) ? 'border-brand-300 ring-2 ring-brand-100' : ''}`}>
                        <div className="flex items-start gap-3">
                          <input type="checkbox" checked={selectedIds.includes(v.id)} onChange={() => toggleOne(v.id)} aria-label={`Select ${v.full_name}`} className="mt-1 h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500/20" />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-ink-900">{v.full_name}</p>
                              <span className={v.is_accredited ? 'badge-success' : 'badge-warning'}>{v.is_accredited ? 'Accredited' : 'Pending'}</span>
                              <span className={status.tone}>{status.label}</span>
                            </div>
                            <p className="mt-1 break-all text-xs text-ink-500">{v.email}</p>
                            <p className="mt-0.5 font-mono text-[11px] text-ink-400">{v.departmental_identifier}</p>
                          </div>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2 border-t border-ink-100 pt-3">
                          {v.credential?.status !== 'used' && (
                            <button onClick={() => sendAccreditationLink(v)} disabled={busy === `send-${v.id}`} className="btn-secondary btn-sm">
                              {busy === `send-${v.id}` ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
                              Accreditation link
                            </button>
                          )}
                          {v.is_accredited && (
                            <button onClick={() => sendVotingLink(v)} disabled={busy === `vote-${v.id}`} className="btn-secondary btn-sm">
                              {busy === `vote-${v.id}` ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                              Voting link
                            </button>
                          )}
                          {status.link && (
                            <button onClick={() => copyText(status.link!, `Link copied for ${v.full_name}`)} className="btn-secondary btn-sm">
                              <Copy className="h-3.5 w-3.5" /> Copy link
                            </button>
                          )}
                          <button onClick={() => startEdit(v)} className="btn-ghost btn-sm ml-auto">
                            <Pencil className="h-3.5 w-3.5" /> Edit
                          </button>
                          <button onClick={() => remove(v)} className="rounded-lg p-2 text-ink-400 hover:bg-red-50 hover:text-red-600" aria-label={`Delete ${v.full_name}`}>
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="mt-4 rounded-2xl border border-dashed border-ink-200 p-10 text-center">
                <Users className="mx-auto h-8 w-8 text-ink-300" />
                <p className="mt-2 text-sm text-ink-500">
                  {voters.length ? 'No voters match your search.' : 'No voters yet. Add one above or paste a list in bulk.'}
                </p>
              </div>
            )}
          </div>
        </>
      )}

      {electionId && tab === 'accreditation' && (
        <div className="space-y-5">
          <div className="surface animate-fade-up p-5 sm:p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="max-w-2xl">
                <h2 className="section-title flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-brand-600" /> Accreditation links
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-500">
                  Step 1: send each voter a single-use accreditation link so they can accredit themselves. No voting link
                  is sent automatically when they complete accreditation. Resending reuses an active link; expired links
                  are regenerated automatically.
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
                <button
                  onClick={() => sendAccreditationLinks('all')}
                  disabled={busy === 'accreditation-all' || !stats.total}
                  className="btn-primary"
                >
                  {busy === 'accreditation-all' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                  Send accreditation links to all voters
                </button>
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-ink-100 bg-ink-50/70 p-3.5">
                <p className="text-xs font-medium text-ink-500">Accredited voters</p>
                <p className="mt-1 font-display text-xl font-bold text-ink-900">{stats.accredited} / {stats.total}</p>
              </div>
              <div className="rounded-xl border border-ink-100 bg-ink-50/70 p-3.5">
                <p className="text-xs font-medium text-ink-500">Accreditation links ready</p>
                <p className="mt-1 font-display text-xl font-bold text-ink-900">{stats.pending}</p>
              </div>
              <div className="rounded-xl border border-ink-100 bg-ink-50/70 p-3.5">
                <p className="text-xs font-medium text-ink-500">Completed accreditations</p>
                <p className="mt-1 font-display text-xl font-bold text-ink-900">{stats.used}</p>
              </div>
            </div>
          </div>

          <div className="surface animate-fade-up p-5 sm:p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-2xl">
                <h2 className="section-title flex items-center gap-2">
                  <Send className="h-5 w-5 text-brand-600" /> Voting links (election day)
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-500">
                  Step 2: send the separate voting link only to voters who have completed accreditation. Voting links can
                  be sent once the voting window is open. Voters who have already voted are skipped.
                </p>
              </div>
              <button
                onClick={() => sendVotingLinks('accredited')}
                disabled={busy === 'vote-accredited' || !stats.accredited}
                className="btn-primary"
                title="Send voting links to all accredited voters (voting must be open)"
              >
                {busy === 'vote-accredited' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Send voting links to all accredited
              </button>
            </div>
          </div>

          <div className="surface p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="section-title">Voter link status</h2>
              <button onClick={load} className="btn-ghost btn-sm">
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>
            {loading ? (
              <div className="mt-4 h-36 animate-pulse rounded-xl bg-ink-100/60" />
            ) : voters.length ? (
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {voters.map((v) => {
                  const status = credentialStatus(v);
                  return (
                    <div key={v.id} className="rounded-2xl border border-ink-100 bg-white p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink-900">{v.full_name}</p>
                          <p className="truncate text-xs text-ink-500">{v.email}</p>
                        </div>
                        <span className={status.tone}>{status.label}</span>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {v.credential?.status !== 'used' && (
                          <button onClick={() => sendAccreditationLink(v)} disabled={busy === `send-${v.id}`} className="btn-secondary btn-sm">
                            {busy === `send-${v.id}` ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
                            {v.credential ? 'Resend accreditation link' : 'Send accreditation link'}
                          </button>
                        )}
                        {v.is_accredited && (
                          <button onClick={() => sendVotingLink(v)} disabled={busy === `vote-${v.id}`} className="btn-primary btn-sm">
                            {busy === `vote-${v.id}` ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                            Send voting link
                          </button>
                        )}
                        {status.link && (
                          <button onClick={() => copyText(status.link!, `Link copied for ${v.full_name}`)} className="btn-secondary btn-sm">
                            <Copy className="h-3.5 w-3.5" /> Copy link
                          </button>
                        )}
                        {v.credential?.status === 'pending' && (
                          <button onClick={() => revoke(v.credential.id)} className="btn-ghost btn-sm text-red-600 hover:bg-red-50">
                            Revoke
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-4 rounded-2xl border border-dashed border-ink-200 p-10 text-center">
                <Clock3 className="mx-auto h-8 w-8 text-ink-300" />
                <p className="mt-2 text-sm text-ink-500">Add voters first to generate accreditation links.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function StatTile({
  label,
  value,
  icon: Icon,
  tone = 'default',
}: {
  label: string;
  value: number;
  icon: any;
  tone?: 'default' | 'emerald' | 'blue' | 'violet';
}) {
  const tones: Record<string, string> = {
    default: 'bg-ink-100 text-ink-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    blue: 'bg-brand-50 text-brand-600',
    violet: 'bg-violet-50 text-violet-600',
  };
  return (
    <div className="surface flex items-center gap-3 p-4">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}>
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs font-medium text-ink-500">{label}</p>
        <p className="font-display text-xl font-bold text-ink-900">{value}</p>
      </div>
    </div>
  );
}
