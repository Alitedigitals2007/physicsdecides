import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import {
  Code2, Eye, Loader2, Mail, Plus, Save, Trash2, X,
} from 'lucide-react';

interface Template {
  id: string;
  type: string;
  name: string;
  subject: string;
  html_body: string;
  text_body: string | null;
}

const VARIABLES: Record<string, string[]> = {
  magic_link: ['{{link}}', '{{app_name}}'],
  accreditation: ['{{election_name}}', '{{link}}', '{{app_name}}'],
  voting_link: ['{{election_name}}', '{{link}}', '{{app_name}}'],
  officer_invitation: ['{{role}}', '{{link}}', '{{app_name}}'],
};

const EMPTY_FORM = {
  id: '',
  type: 'magic_link',
  name: '',
  subject: '',
  html_body: '',
  text_body: '',
};

export default function EmailTemplates() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [creating, setCreating] = useState(false);
  const [preview, setPreview] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    api
      .get('/email-templates')
      .then((d: any) => {
        setTemplates(d.templates || []);
        setLoading(false);
      })
      .catch((err: any) => {
        setError(err.data?.error || 'Could not load email templates');
        setLoading(false);
      });
  };

  useEffect(() => {
    load();
  }, []);

  const select = (t: Template) => {
    setCreating(false);
    setPreview(false);
    setError('');
    setMessage('');
    setForm({
      id: t.id,
      type: t.type,
      name: t.name,
      subject: t.subject,
      html_body: t.html_body,
      text_body: t.text_body || '',
    });
  };

  const startCreate = () => {
    setCreating(true);
    setPreview(false);
    setError('');
    setMessage('');
    setForm(EMPTY_FORM);
  };

  const save = async () => {
    setError('');
    setMessage('');
    if (!form.name.trim() || !form.subject.trim() || !form.html_body.trim() || !form.type.trim()) {
      setError('Type, name, subject and HTML body are required.');
      return;
    }
    setSaving(true);
    try {
      if (creating) {
        const res: any = await api.post('/email-templates', {
          type: form.type.trim(),
          name: form.name.trim(),
          subject: form.subject.trim(),
          html_body: form.html_body.trim(),
          text_body: form.text_body.trim(),
        });
        setMessage(`Template "${res.template?.name}" created.`);
        setCreating(false);
        setForm({
          id: res.template.id,
          type: res.template.type,
          name: res.template.name,
          subject: res.template.subject,
          html_body: res.template.html_body,
          text_body: res.template.text_body || '',
        });
      } else if (form.id) {
        await api.patch('/email-templates', {
          id: form.id,
          name: form.name.trim(),
          subject: form.subject.trim(),
          html_body: form.html_body.trim(),
          text_body: form.text_body.trim(),
        });
        setMessage('Template saved.');
      }
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not save template');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (t: Template) => {
    if (!confirm(`Delete template "${t.name}"? Emails of type "${t.type}" will use the built-in default.`)) return;
    setError('');
    setMessage('');
    setDeletingId(t.id);
    try {
      await api.del(`/email-templates?id=${t.id}`);
      setMessage(`Template "${t.name}" deleted.`);
      if (form.id === t.id) {
        setForm(EMPTY_FORM);
        setPreview(false);
      }
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not delete template');
    } finally {
      setDeletingId('');
    }
  };

  const variables = VARIABLES[form.type] || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
            <Mail className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-600">Communications</p>
            <h1 className="page-title">Email Templates</h1>
            <p className="page-subtitle">Customise the emails sent for sign-in links, voter accreditation, voter voting links and officer invitations.</p>
          </div>
        </div>
        <button onClick={startCreate} className="btn-primary shrink-0 self-start">
          <Plus className="h-4 w-4" /> New template
        </button>
      </div>

      {message && (
        <div className="animate-fade-up rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          {message}
        </div>
      )}
      {error && (
        <div className="animate-fade-up rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">{error}</div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[20rem_1fr]">
        <div className="surface animate-fade-up h-fit overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-ink-100 px-4 py-3.5">
            <h2 className="font-display text-sm font-bold text-ink-900">Templates</h2>
            <span className="badge-neutral">{templates.length}</span>
          </div>
          {loading ? (
            <div className="flex items-center justify-center gap-2 p-6 text-sm text-ink-500">
              <Loader2 className="h-4 w-4 animate-spin text-brand-500" /> Loading...
            </div>
          ) : templates.length === 0 ? (
            <div className="p-6 text-center">
              <Mail className="mx-auto h-7 w-7 text-ink-300" />
              <p className="mt-2 text-sm text-ink-500">No templates yet.</p>
              <button onClick={startCreate} className="btn-secondary btn-sm mt-3">
                <Plus className="h-3.5 w-3.5" /> Create the first
              </button>
            </div>
          ) : (
            <div className="max-h-[26rem] overflow-y-auto p-2">
              {templates.map((t) => {
                const active = form.id === t.id && !creating;
                return (
                  <div
                    key={t.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => select(t)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        select(t);
                      }
                    }}
                    className={`group mb-1 cursor-pointer rounded-xl border p-3 transition last:mb-0 ${
                      active
                        ? 'border-brand-300 bg-brand-50/70 shadow-sm'
                        : 'border-transparent hover:border-ink-200 hover:bg-ink-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink-900">{t.name}</p>
                        <span className="mt-1 inline-block max-w-full truncate rounded-md bg-ink-100 px-1.5 py-0.5 font-mono text-[10px] text-ink-500">
                          {t.type}
                        </span>
                        <p className="mt-1.5 line-clamp-2 text-xs text-ink-500">{t.subject}</p>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          remove(t);
                        }}
                        disabled={deletingId === t.id}
                        className="shrink-0 rounded-lg p-1.5 text-ink-400 opacity-100 transition hover:bg-red-50 hover:text-red-600 sm:opacity-0 sm:group-hover:opacity-100"
                        title="Delete template"
                      >
                        {deletingId === t.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="surface animate-fade-up overflow-hidden">
          {!form.id && !creating ? (
            <div className="p-10 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-ink-100 text-ink-400">
                <Code2 className="h-5 w-5" />
              </span>
              <p className="mt-3 text-sm font-semibold text-ink-800">Select a template to edit</p>
              <p className="mt-1 text-sm text-ink-500">Or create a new template for a supported email type.</p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3 border-b border-ink-100 px-5 py-4 sm:px-6">
                <div className="min-w-0">
                  <h2 className="section-title truncate">{creating ? 'New template' : form.name || 'Edit template'}</h2>
                  <p className="mt-0.5 text-xs text-ink-400">
                    {creating ? 'Choose a type and write the email content.' : 'Update the subject and body used when sending this email.'}
                  </p>
                </div>
                {!creating && (
                  <button
                    onClick={() => {
                      setCreating(false);
                      setForm(EMPTY_FORM);
                      setPreview(false);
                    }}
                    className="btn-ghost btn-sm shrink-0"
                  >
                    <X className="h-3.5 w-3.5" /> Clear
                  </button>
                )}
              </div>

              <div className="space-y-4 p-5 sm:p-6">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className="label">Type</label>
                    <input
                      value={form.type}
                      disabled={!creating}
                      onChange={(e) => setForm({ ...form, type: e.target.value })}
                      className="input font-mono text-xs"
                    />
                    {!creating && <p className="field-hint">Template type cannot be changed after creation.</p>}
                  </div>
                  <div>
                    <label className="label">Name</label>
                    <input
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="e.g. Default accreditation email"
                      className="input"
                    />
                  </div>
                </div>

                <div>
                  <label className="label">Subject</label>
                  <input
                    value={form.subject}
                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                    placeholder="Email subject line"
                    className="input"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <label className="label mb-0">HTML body</label>
                    <div className="inline-flex rounded-lg border border-ink-200 bg-ink-50 p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setPreview(false)}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-semibold transition ${
                          !preview ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-500 hover:text-ink-800'
                        }`}
                      >
                        <Code2 className="h-3 w-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreview(true)}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-semibold transition ${
                          preview ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-500 hover:text-ink-800'
                        }`}
                      >
                        <Eye className="h-3 w-3" /> Preview
                      </button>
                    </div>
                  </div>

                  {preview ? (
                    <div className="overflow-hidden rounded-xl border border-ink-200 bg-ink-50">
                      <div className="border-b border-ink-200 bg-white px-3.5 py-2.5 text-xs text-ink-500">
                        <span className="font-semibold text-ink-700">Subject:</span>{' '}
                        {form.subject || <span className="italic text-ink-400">No subject</span>}
                      </div>
                      <iframe
                        title="Email preview"
                        sandbox="allow-same-origin"
                        srcDoc={`
                          <!DOCTYPE html>
                          <html>
                            <head>
                              <meta charset="utf-8" />
                              <meta name="viewport" content="width=device-width, initial-scale=1" />
                              <style>
                                body { margin: 0; font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; background: #ffffff; }
                                h1, h2, h3, h4, h5, h6 { color: #0f172a; font-weight: 700; }
                                p { line-height: 1.5; color: #334155; }
                                a { color: #2563eb; text-decoration: underline; }
                                .brand-600 { color: #2563eb; }
                                .brand-50 { background-color: #eff6ff; }
                                .ink-900 { color: #0f172a; }
                                .ink-500 { color: #64748b; }
                              </style>
                            </head>
                            <body>${form.html_body || '<p style="font-family:sans-serif;color:#64748b;padding:16px;">Nothing to preview yet.</p>'}</body>
                          </html>
                        `}
                        className="h-72 w-full bg-white"
                      />
                      <p className="mt-2 text-[10px] text-ink-400">
                        Tip: use inline <code className="font-mono text-[10px]">style="color:..."</code> for colors — email clients strip external CSS and Tailwind classes, so only inline styles survive delivery.
                      </p>
                    </div>
                  ) : (
                    <textarea
                      value={form.html_body}
                      onChange={(e) => setForm({ ...form, html_body: e.target.value })}
                      rows={10}
                      spellCheck={false}
                      placeholder="<p>Hello {{app_name}} user...</p>"
                      className="input font-mono text-xs leading-relaxed"
                    />
                  )}
                </div>

                {form.type === 'accreditation' && (
                  <p className="rounded-xl border border-brand-200 bg-brand-50/70 p-3 text-xs text-brand-800">
                    This is the first email: it sends voters their accreditation link so they can accredit themselves.
                    Voting links are sent later using the separate <code className="font-mono">voting_link</code> template.
                  </p>
                )}
                {form.type === 'voting_link' && (
                  <p className="rounded-xl border border-brand-200 bg-brand-50/70 p-3 text-xs text-brand-800">
                    This is the separate election-day email sent only to accredited voters. It uses <code className="font-mono">{'{{link}}'}</code> as the voting link.
                  </p>
                )}

                <div>
                  <label className="label">Plain text body (optional)</label>
                  <textarea
                    value={form.text_body}
                    onChange={(e) => setForm({ ...form, text_body: e.target.value })}
                    rows={4}
                    spellCheck={false}
                    className="input font-mono text-xs leading-relaxed"
                  />
                </div>

                <div className="rounded-xl border border-ink-200 bg-ink-50 p-3.5 text-xs text-ink-600">
                  <p className="font-semibold text-ink-700">Available placeholders</p>
                  {variables.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {variables.map((v) => (
                        <code key={v} className="rounded-md border border-ink-200 bg-white px-2 py-0.5 font-mono text-[11px] text-brand-700">
                          {v}
                        </code>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1 text-ink-500">Custom types receive no placeholders by default.</p>
                  )}
                  <p className="mt-2 text-ink-400">
                    Placeholders not supplied at send time are replaced with an empty string.
                  </p>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <button onClick={save} disabled={saving} className="btn-primary">
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    {saving ? 'Saving...' : creating ? 'Create template' : 'Save changes'}
                  </button>
                  {creating && (
                    <button
                      onClick={() => {
                        setCreating(false);
                        setForm(EMPTY_FORM);
                      }}
                      className="btn-secondary"
                    >
                      <X className="h-4 w-4" /> Cancel
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
