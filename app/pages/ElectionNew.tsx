import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { api } from '../lib/api';
import { ArrowLeft, ArrowRight, CalendarClock, ClipboardList, Info, Users } from 'lucide-react';
import { localInputToIso } from '../lib/schedule';

interface FormValues {
  name: string;
  type: string;
  session: string;
  description: string;
  voting_method: string;
  starts_at: string;
  ends_at: string;
}

export default function ElectionNew() {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const { register, handleSubmit } = useForm<FormValues>({
    defaultValues: {
      type: 'Association',
      voting_method: 'first_past_the_post',
    },
  });

  const onSubmit = async (data: FormValues) => {
    setError('');
    if (data.starts_at && data.ends_at && new Date(data.ends_at) <= new Date(data.starts_at)) {
      setError('End time must be after start time');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: data.name.trim(),
        type: data.type.trim(),
        session: data.session.trim(),
        description: data.description?.trim() || null,
        voting_method: data.voting_method,
        starts_at: localInputToIso(data.starts_at),
        ends_at: localInputToIso(data.ends_at),
      };
      const res: any = await api.post('/elections', payload);
      navigate(`/elections/${res.election.id}`);
    } catch (err: any) {
      setError(err.data?.error || 'Could not create election');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link to="/elections" className="link inline-flex items-center gap-1.5">
        <ArrowLeft className="h-4 w-4" /> Back to elections
      </Link>

      <div>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-600">Step 1 of 4</p>
        <h1 className="page-title mt-1">Create Election</h1>
        <p className="page-subtitle">Start with the basics and voting window. You will add positions, candidates and voters next.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_0.6fr]">
        <form onSubmit={handleSubmit(onSubmit)} className="surface animate-fade-up space-y-6 p-5 sm:p-6">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
          )}

          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-50 text-brand-600"><ClipboardList className="h-4 w-4" /></span>
              <h2 className="section-title">Election details</h2>
            </div>
            <div>
              <label className="label">Election name *</label>
              <input
                {...register('name', { required: true })}
                className="input"
                placeholder="Physics Students' Association Election"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Type *</label>
                <input {...register('type', { required: true })} className="input" placeholder="Association" />
              </div>
              <div>
                <label className="label">Session *</label>
                <input {...register('session', { required: true })} className="input" placeholder="2026/2027" />
              </div>
            </div>
            <div>
              <label className="label">Voting method</label>
              <select {...register('voting_method')} className="input">
                <option value="first_past_the_post">First Past The Post</option>
                <option value="approval">Approval Voting</option>
                <option value="ranked_choice">Ranked Choice</option>
                <option value="single_transferable_vote">Single Transferable Vote</option>
              </select>
            </div>
            <div>
              <label className="label">Description</label>
              <textarea {...register('description')} rows={3} className="input" placeholder="A short note for voters and officers" />
            </div>
          </div>

          <div className="space-y-4 border-t border-ink-100 pt-6">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-cyan-50 text-cyan-600"><CalendarClock className="h-4 w-4" /></span>
              <h2 className="section-title">Voting window</h2>
            </div>
            <p className="text-sm text-ink-500">
              Ballots are accepted only between these times while the election status is set to <strong>voting</strong>. Times use your device timezone.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Voting starts</label>
                <input {...register('starts_at')} type="datetime-local" className="input" />
              </div>
              <div>
                <label className="label">Voting ends</label>
                <input {...register('ends_at')} type="datetime-local" className="input" />
              </div>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-ink-100 pt-5 sm:flex-row sm:justify-end">
            <Link to="/elections" className="btn-secondary">Cancel</Link>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Creating...' : 'Create & continue setup'}
              {!saving && <ArrowRight className="h-4 w-4" />}
            </button>
          </div>
        </form>

        <aside className="space-y-4">
          <div className="surface animate-fade-up p-5 [animation-delay:100ms]">
            <h3 className="font-display text-sm font-bold text-ink-900">Setup checklist</h3>
            <ol className="mt-4 space-y-4">
              {[
                { n: 1, title: 'Election basics & timer', active: true },
                { n: 2, title: 'Create positions', active: false },
                { n: 3, title: 'Add candidates + photos', active: false },
                { n: 4, title: 'Import & accredit voters', active: false },
              ].map((step) => (
                <li key={step.n} className="flex items-start gap-3">
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${step.active ? 'bg-brand-600 text-white' : 'bg-ink-100 text-ink-500'}`}>
                    {step.n}
                  </span>
                  <span className={`text-sm ${step.active ? 'font-semibold text-ink-900' : 'text-ink-500'}`}>{step.title}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="rounded-2xl border border-cyan-200 bg-cyan-50/70 p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-cyan-800">
              <Info className="h-4 w-4" /> Mobile friendly
            </div>
            <p className="mt-2 text-xs leading-relaxed text-cyan-900/80">
              You can complete everything from your phone, including uploading candidate photos and bulk-pasting voters.
            </p>
            <div className="mt-3 flex items-center gap-2 text-xs font-medium text-cyan-800">
              <Users className="h-3.5 w-3.5" /> Bulk accreditation included
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
