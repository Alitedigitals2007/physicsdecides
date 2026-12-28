import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Mail, Plus, Trash2, Save } from 'lucide-react';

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
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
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
    try {
      await api.del(`/email-templates?id=${t.id}`);
      setMessage(`Template "${t.name}" deleted.`);
      if (form.id === t.id) setForm(EMPTY_FORM);
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not delete template');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <Mail size={22} className="text-brand-600" /> Email Templates
        </h1>
        <button
          onClick={startCreate}
          className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg flex items-center gap-1.5"
        >
          <Plus size={16} /> New Template
        </button>
      </div>

      {message && <div className="text-sm text-green-700 bg-green-50 border border-green-200 p-3 rounded-lg">{message}</div>}
      {error && <div className="text-sm text-red-600 bg-red-50 border border-red-200 p-3 rounded-lg">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 space-y-2 h-fit">
          {loading ? (
            <p className="text-sm text-gray-500 p-2">Loading...</p>
          ) : templates.length === 0 ? (
            <p className="text-sm text-gray-500 p-2">No templates yet.</p>
          ) : (
            templates.map((t) => (
              <div
                key={t.id}
                className={`p-3 rounded-lg border cursor-pointer transition ${form.id === t.id && !creating ? 'border-brand-500 bg-brand-50' : 'border-gray-200 hover:bg-gray-50'}`}
                onClick={() => select(t)}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">{t.name}</p>
                    <p className="text-xs text-gray-500 font-mono">{t.type}</p>
                    <p className="text-xs text-gray-500 truncate mt-1">{t.subject}</p>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      remove(t);
                    }}
                    className="text-red-500 hover:text-red-700 p-1 shrink-0"
                    title="Delete template"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-4">
          {!form.id && !creating ? (
            <p className="text-sm text-gray-500">Select a template to edit or create a new one.</p>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
                  <input
                    value={form.type}
                    disabled={!creating}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500 font-mono text-sm disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
                  <input
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Subject</label>
                <input
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">HTML body</label>
                <textarea
                  value={form.html_body}
                  onChange={(e) => setForm({ ...form, html_body: e.target.value })}
                  rows={10}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Plain text body (optional)</label>
                <textarea
                  value={form.text_body}
                  onChange={(e) => setForm({ ...form, text_body: e.target.value })}
                  rows={4}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500 font-mono text-xs"
                />
              </div>
              <div className="text-xs text-gray-600 bg-gray-50 border border-gray-200 rounded-lg p-3">
                <p className="font-medium text-gray-700 mb-1">Available placeholders</p>
                {form.type === 'magic_link' || form.type === 'accreditation' || form.type === 'officer_invitation' ? (
                  <p className="flex flex-wrap gap-2">
                    {(VARIABLES[form.type] || []).map((v) => (
                      <code key={v} className="bg-white border border-gray-200 rounded px-1.5 py-0.5">{v}</code>
                    ))}
                  </p>
                ) : (
                  <p>Custom types receive no placeholders by default.</p>
                )}
                <p className="mt-2 text-gray-500">
                  Placeholders not supplied at send time are replaced with an empty string.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={save}
                  disabled={saving}
                  className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg flex items-center gap-1.5 disabled:opacity-60"
                >
                  <Save size={15} /> {saving ? 'Saving...' : creating ? 'Create Template' : 'Save Changes'}
                </button>
                {creating && (
                  <button
                    onClick={() => {
                      setCreating(false);
                      setForm(EMPTY_FORM);
                    }}
                    className="text-sm text-gray-600 hover:underline"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
