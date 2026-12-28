import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { ArrowLeft } from 'lucide-react';

export default function ScreeningDetail() {
  const { id } = useParams();
  const [exercise, setExercise] = useState<any>(null);
  const [applicants, setApplicants] = useState<any[]>([]);
  const [sections, setSections] = useState<any[]>([]);
  const [fields, setFields] = useState<any[]>([]);
  const [results, setResults] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [assessments, setAssessments] = useState<any[]>([]);
  const [scores, setScores] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [selectedApplicant, setSelectedApplicant] = useState<any>(null);
  const [draftScores, setDraftScores] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [sectionTitle, setSectionTitle] = useState('');
  const [fieldForm, setFieldForm] = useState({ section_id: '', name: '', type: 'number', max_score: '10' });
  const [applicantForm, setApplicantForm] = useState({ full_name: '', email: '', departmental_identifier: '' });
  const [assignmentForm, setAssignmentForm] = useState({ applicant_id: '', officer_id: '' });

  const loadAll = useCallback(async () => {
    if (!id) return;
    try {
      const [ex, ap, sec, fl, res, subs, ass, sc, asg] = await Promise.all([
        api.get(`/screening?id=${id}`),
        api.get(`/screening-applicants?exercise_id=${id}`),
        api.get(`/screening-sections?exercise_id=${id}`),
        api.get('/screening-fields'),
        api.get(`/screening-results?exercise_id=${id}`),
        api.get('/screening-submissions'),
        api.get('/screening-assessments'),
        api.get('/screening-scores'),
        api.get('/screening-assignments'),
      ]);
      setExercise(ex.exercise);
      setApplicants(ap.applicants || []);
      setSections(sec.sections || []);
      setFields(fl.fields || []);
      setResults(res.results || []);
      setSubmissions(subs.submissions || []);
      setAssessments(ass.assessments || []);
      setScores(sc.scores || []);
      setAssignments(asg.assignments || []);
    } catch (err: any) {
      setError(err.data?.error || 'Could not load screening exercise');
    }
  }, [id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const run = async (fn: () => Promise<any>, successMsg?: string) => {
    setError('');
    setMessage('');
    try {
      const res = await fn();
      if (successMsg) setMessage(successMsg);
      await loadAll();
      return res;
    } catch (err: any) {
      setError(err.data?.error || 'Action failed');
    }
  };

  const sectionIds = useMemo(() => new Set(sections.map((s) => s.id)), [sections]);
  const exerciseFields = useMemo(() => fields.filter((f) => sectionIds.has(f.section_id)), [fields, sectionIds]);
  const applicantIds = useMemo(() => new Set(applicants.map((a) => a.id)), [applicants]);
  const exerciseSubmissions = useMemo(() => submissions.filter((s) => applicantIds.has(s.applicant_id)), [submissions, applicantIds]);
  const submissionIds = useMemo(() => new Set(exerciseSubmissions.map((s) => s.id)), [exerciseSubmissions]);
  const exerciseAssessments = useMemo(() => assessments.filter((a) => submissionIds.has(a.submission_id)), [assessments, submissionIds]);
  const assessmentIds = useMemo(() => new Set(exerciseAssessments.map((a) => a.id)), [exerciseAssessments]);
  const exerciseScores = useMemo(() => scores.filter((s) => assessmentIds.has(s.assessment_id)), [scores, assessmentIds]);
  const selectedSubmission = selectedApplicant ? exerciseSubmissions.find((s) => s.applicant_id === selectedApplicant.id) : null;
  const selectedAssessment = selectedSubmission ? exerciseAssessments.find((a) => a.submission_id === selectedSubmission.id) : null;

  useEffect(() => {
    if (!selectedAssessment) {
      setDraftScores({});
      return;
    }
    const existing = scores.filter((s) => s.assessment_id === selectedAssessment.id);
    const map: Record<string, string> = {};
    existing.forEach((s) => {
      map[s.field_id] = String(s.score);
    });
    setDraftScores(map);
  }, [selectedAssessment?.id, scores]);

  const addSection = async () => {
    if (!sectionTitle.trim()) return;
    const res = await run(() => api.post('/screening-sections', { exercise_id: id, title: sectionTitle, order: sections.length }), 'Section added.');
    if (res) setSectionTitle('');
  };

  const addField = async () => {
    if (!fieldForm.section_id || !fieldForm.name.trim()) return;
    await run(
      () =>
        api.post('/screening-fields', {
          section_id: fieldForm.section_id,
          name: fieldForm.name,
          type: fieldForm.type,
          max_score: fieldForm.max_score ? Number(fieldForm.max_score) : null,
          required: false,
          order: 0,
        }),
      'Field added.'
    );
    setFieldForm({ ...fieldForm, name: '', max_score: '10' });
  };

  const addApplicant = async () => {
    await run(() => api.post('/screening-applicants', { exercise_id: id, ...applicantForm }), 'Applicant added.');
    setApplicantForm({ full_name: '', email: '', departmental_identifier: '' });
  };

  const addAssignment = async () => {
    if (!assignmentForm.applicant_id || !assignmentForm.officer_id) return;
    await run(() => api.post('/screening-assignments', assignmentForm), 'Applicant assigned.');
    setAssignmentForm({ applicant_id: '', officer_id: '' });
  };

  const createSubmission = async () => {
    if (!selectedApplicant) return;
    await run(
      () => api.post('/screening-submissions', { applicant_id: selectedApplicant.id, submission_data: selectedApplicant.submission_data || {} }),
      'Submission created.'
    );
  };

  const startAssessment = async () => {
    if (!selectedSubmission) return;
    await run(() => api.post('/screening-assessments', { submission_id: selectedSubmission.id }), 'Assessment started.');
  };

  const saveScores = async () => {
    if (!selectedAssessment) return;
    setError('');
    setMessage('');
    try {
      for (const field of exerciseFields) {
        const raw = draftScores[field.id];
        if (raw === undefined || raw === '') continue;
        const existing = exerciseScores.find((s) => s.assessment_id === selectedAssessment.id && s.field_id === field.id);
        if (existing) {
          await api.patch(`/screening-scores?id=${existing.id}`, { score: Number(raw) });
        } else {
          await api.post('/screening-scores', { assessment_id: selectedAssessment.id, field_id: field.id, score: Number(raw) });
        }
      }
      setMessage('Scores saved.');
      await loadAll();
    } catch (err: any) {
      setError(err.data?.error || 'Could not save scores');
    }
  };

  const submitAssessment = async () => {
    if (!selectedAssessment) return;
    await run(
      () => api.patch(`/screening-assessments?id=${selectedAssessment.id}`, { is_draft: false, submitted_at: new Date().toISOString() }),
      'Assessment submitted.'
    );
  };

  const applicantName = (applicantId: string) => applicants.find((a) => a.id === applicantId)?.full_name ?? applicantId;

  if (!exercise) {
    return (
      <div className="space-y-4">
        {error && <div className="text-sm text-red-600 bg-red-50 border border-red-200 p-3 rounded-lg">{error}</div>}
        {!error && <p className="text-gray-500">Loading screening exercise...</p>}
        <Link to="/screening" className="text-brand-600 hover:underline text-sm font-medium">Back to Screening Centre</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-start gap-3">
        <div>
          <Link to="/screening" className="text-brand-600 hover:underline text-sm font-medium flex items-center gap-1 mb-2">
            <ArrowLeft size={16} /> Screening Centre
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">{exercise.title}</h1>
          <p className="text-gray-600 text-sm">{exercise.description}</p>
          <span className="mt-2 inline-block px-2 py-1 rounded text-xs font-medium bg-gray-100 text-gray-700">{exercise.state}</span>
        </div>
        <div className="flex gap-2">
          <button onClick={() => run(() => api.post('/screening-results', { action: 'close', exercise_id: id }), 'Submissions closed.')} className="px-3 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-sm font-medium rounded-lg">Close Submissions</button>
          <button onClick={() => run(() => api.post('/screening-results', { action: 'compute', exercise_id: id }), 'Results computed.')} className="px-3 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg">Compute Results</button>
          <button onClick={() => run(() => api.post('/screening-results', { action: 'publish', exercise_id: id }), 'Approved results published.')} className="px-3 py-2 bg-green-600 hover:bg-green-700 text-white text-sm font-medium rounded-lg">Publish Approved</button>
        </div>
      </div>

      {message && <div className="text-sm text-green-700 bg-green-50 border border-green-200 p-3 rounded-lg">{message}</div>}
      {error && <div className="text-sm text-red-600 bg-red-50 border border-red-200 p-3 rounded-lg">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-4">
          <h2 className="font-semibold text-gray-900">Screening Sheet</h2>
          <div className="flex gap-2">
            <input value={sectionTitle} onChange={(e) => setSectionTitle(e.target.value)} placeholder="New section title" className="flex-1 px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500" />
            <button onClick={addSection} className="px-4 py-2 bg-gray-900 hover:bg-gray-800 text-white text-sm font-medium rounded-lg">Add Section</button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <select value={fieldForm.section_id} onChange={(e) => setFieldForm({ ...fieldForm, section_id: e.target.value })} className="col-span-2 px-2 py-2 border border-gray-300 rounded-lg text-sm outline-none">
              <option value="">Section...</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>{s.title}</option>
              ))}
            </select>
            <input value={fieldForm.name} onChange={(e) => setFieldForm({ ...fieldForm, name: e.target.value })} placeholder="Field name" className="px-2 py-2 border border-gray-300 rounded-lg text-sm outline-none" />
            <select value={fieldForm.type} onChange={(e) => setFieldForm({ ...fieldForm, type: e.target.value })} className="px-2 py-2 border border-gray-300 rounded-lg text-sm outline-none">
              <option value="number">Number</option>
              <option value="text">Text</option>
              <option value="textarea">Textarea</option>
              <option value="select">Select</option>
              <option value="checkbox">Checkbox</option>
            </select>
            <input value={fieldForm.max_score} onChange={(e) => setFieldForm({ ...fieldForm, max_score: e.target.value })} type="number" placeholder="Max score" className="px-2 py-2 border border-gray-300 rounded-lg text-sm outline-none" />
            <button onClick={addField} className="col-span-2 px-3 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-sm font-medium rounded-lg">Add Field</button>
          </div>
          <div className="space-y-3">
            {sections.map((s) => (
              <div key={s.id} className="border border-gray-200 rounded-lg p-3">
                <div className="flex justify-between items-center">
                  <h3 className="font-medium text-gray-900 text-sm">{s.title}</h3>
                  <button onClick={() => run(() => api.del(`/screening-sections?id=${s.id}`), 'Section removed.')} className="text-xs text-red-600 hover:underline">Remove</button>
                </div>
                <ul className="mt-2 space-y-1">
                  {exerciseFields
                    .filter((f) => f.section_id === s.id)
                    .map((f) => (
                      <li key={f.id} className="flex justify-between items-center text-sm text-gray-700">
                        <span>
                          {f.name} <span className="text-xs text-gray-400">({f.type}, max {f.max_score ?? '—'})</span>
                        </span>
                        <button onClick={() => run(() => api.del(`/screening-fields?id=${f.id}`), 'Field removed.')} className="text-xs text-red-600 hover:underline">Remove</button>
                      </li>
                    ))}
                  {!exerciseFields.some((f) => f.section_id === s.id) && <li className="text-xs text-gray-400">No fields yet.</li>}
                </ul>
              </div>
            ))}
            {!sections.length && <p className="text-sm text-gray-500">No sections yet. Add a section to build the screening sheet.</p>}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-4">
          <h2 className="font-semibold text-gray-900">Applicants</h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
            <input value={applicantForm.full_name} onChange={(e) => setApplicantForm({ ...applicantForm, full_name: e.target.value })} placeholder="Full name" className="px-2 py-2 border border-gray-300 rounded-lg text-sm outline-none" />
            <input value={applicantForm.email} onChange={(e) => setApplicantForm({ ...applicantForm, email: e.target.value })} placeholder="Email" className="px-2 py-2 border border-gray-300 rounded-lg text-sm outline-none" />
            <input value={applicantForm.departmental_identifier} onChange={(e) => setApplicantForm({ ...applicantForm, departmental_identifier: e.target.value })} placeholder="Identifier" className="px-2 py-2 border border-gray-300 rounded-lg text-sm outline-none" />
            <button onClick={addApplicant} className="px-3 py-2 bg-gray-900 hover:bg-gray-800 text-white text-sm font-medium rounded-lg">Add Applicant</button>
          </div>
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left">
                  <th className="px-2 py-2 text-gray-500 font-medium">Name</th>
                  <th className="px-2 py-2 text-gray-500 font-medium">Email</th>
                  <th className="px-2 py-2 text-gray-500 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {applicants.map((a) => (
                  <tr key={a.id} className="border-b border-gray-100">
                    <td className="px-2 py-2 text-gray-900">{a.full_name}</td>
                    <td className="px-2 py-2 text-gray-600">{a.email}</td>
                    <td className="px-2 py-2 text-right">
                      <button onClick={() => setSelectedApplicant(a)} className="text-brand-600 hover:underline font-medium">Assess</button>
                    </td>
                  </tr>
                ))}
                {!applicants.length && <tr><td colSpan={3} className="px-2 py-6 text-center text-gray-500">No applicants yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {selectedApplicant && (
        <div className="bg-white rounded-xl border border-brand-200 shadow-sm p-5 space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="font-semibold text-gray-900">Assessment — {selectedApplicant.full_name}</h2>
            <button onClick={() => setSelectedApplicant(null)} className="text-sm text-gray-500 hover:text-gray-800">Close</button>
          </div>
          {!selectedSubmission ? (
            <div className="space-y-2">
              <p className="text-sm text-gray-600">No submission exists for this applicant yet.</p>
              <button onClick={createSubmission} className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg">Create Submission</button>
            </div>
          ) : !selectedAssessment ? (
            <div className="space-y-2">
              <p className="text-sm text-gray-600">Submission found. Start an assessment to enter scores.</p>
              <button onClick={startAssessment} className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg">Start Assessment</button>
            </div>
          ) : (
            <div className="space-y-4">
              <span className={`inline-block px-2 py-1 rounded text-xs font-medium ${selectedAssessment.is_draft ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'}`}>
                {selectedAssessment.is_draft ? 'Draft assessment' : 'Submitted'}
              </span>
              {exerciseFields.length ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {exerciseFields.map((f) => (
                    <div key={f.id}>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        {f.name} <span className="text-xs text-gray-400">max {f.max_score ?? '—'}</span>
                      </label>
                      <input
                        type="number"
                        disabled={!selectedAssessment.is_draft}
                        value={draftScores[f.id] ?? ''}
                        onChange={(e) => setDraftScores({ ...draftScores, [f.id]: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500 disabled:bg-gray-50"
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-500">Add fields to the screening sheet before entering scores.</p>
              )}
              {selectedAssessment.is_draft && (
                <div className="flex gap-2">
                  <button onClick={saveScores} className="px-4 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-sm font-medium rounded-lg">Save Scores</button>
                  <button onClick={submitAssessment} className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg">Submit Assessment</button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-4">
          <h2 className="font-semibold text-gray-900">Assignments</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <select value={assignmentForm.applicant_id} onChange={(e) => setAssignmentForm({ ...assignmentForm, applicant_id: e.target.value })} className="px-2 py-2 border border-gray-300 rounded-lg text-sm outline-none">
              <option value="">Applicant...</option>
              {applicants.map((a) => (
                <option key={a.id} value={a.id}>{a.full_name}</option>
              ))}
            </select>
            <input value={assignmentForm.officer_id} onChange={(e) => setAssignmentForm({ ...assignmentForm, officer_id: e.target.value })} placeholder="Officer user ID" className="px-2 py-2 border border-gray-300 rounded-lg text-sm outline-none" />
            <button onClick={addAssignment} className="px-3 py-2 bg-gray-900 hover:bg-gray-800 text-white text-sm font-medium rounded-lg">Assign</button>
          </div>
          <ul className="space-y-1 text-sm">
            {assignments
              .filter((a) => applicantIds.has(a.applicant_id))
              .map((a) => (
                <li key={a.id} className="flex justify-between items-center border-b border-gray-100 py-1">
                  <span className="text-gray-700">{applicantName(a.applicant_id)} → officer {a.officer_id}</span>
                  <button onClick={() => run(() => api.del(`/screening-assignments?id=${a.id}`), 'Assignment removed.')} className="text-xs text-red-600 hover:underline">Remove</button>
                </li>
              ))}
            {!assignments.some((a) => applicantIds.has(a.applicant_id)) && <li className="text-gray-500">No assignments yet.</li>}
          </ul>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-4">
          <h2 className="font-semibold text-gray-900">Results</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left">
                  <th className="px-2 py-2 text-gray-500 font-medium">Applicant</th>
                  <th className="px-2 py-2 text-gray-500 font-medium">Score</th>
                  <th className="px-2 py-2 text-gray-500 font-medium">State</th>
                  <th className="px-2 py-2 text-gray-500 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => (
                  <tr key={r.id} className="border-b border-gray-100">
                    <td className="px-2 py-2 text-gray-900">{applicantName(r.applicant_id)}</td>
                    <td className="px-2 py-2 text-gray-600">{r.total_score}</td>
                    <td className="px-2 py-2"><span className="px-2 py-1 rounded text-xs font-medium bg-gray-100 text-gray-600">{r.state}</span></td>
                    <td className="px-2 py-2 text-right">
                      {r.state !== 'approved' && r.state !== 'published' && (
                        <button onClick={() => run(() => api.post('/screening-results', { action: 'approve', result_id: r.id }), 'Result approved.')} className="text-brand-600 hover:underline font-medium">Approve</button>
                      )}
                    </td>
                  </tr>
                ))}
                {!results.length && <tr><td colSpan={4} className="px-2 py-6 text-center text-gray-500">No results computed yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
