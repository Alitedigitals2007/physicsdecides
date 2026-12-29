import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { fileToResizedDataUrl } from '../lib/image';
import { formatDateRange, formatDateTime } from '../lib/schedule';
import {
  ArrowLeft, Plus, X, RefreshCw, Trash2, Pencil, Save, ClipboardCheck, Copy, Users,
  ListChecks, UserCheck, Award, ImagePlus, AlertCircle, CheckCircle2, Send,
  Lock, Clock3, Mail, MapPin, FileText, ChevronDown,
} from 'lucide-react';

function stateTone(state: string) {
  switch (state) {
    case 'published':
      return 'badge-success';
    case 'closed':
      return 'badge-warning';
    case 'open':
    case 'active':
      return 'badge-info';
    default:
      return 'badge-neutral';
  }
}

function resultTone(state: string) {
  switch (state) {
    case 'published':
      return 'badge-success';
    case 'approved':
      return 'badge-info';
    case 'rejected':
      return 'badge-danger';
    default:
      return 'badge-neutral';
  }
}

function initials(name: string) {
  return String(name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || '?';
}

function criteriaMeta(field: any) {
  const c = field?.scoring_criteria && typeof field.scoring_criteria === 'object' ? field.scoring_criteria : {};
  return {
    explanation: c.explanation ? String(c.explanation) : '',
    position: c.position ? String(c.position) : '',
  };
}

const emptyFieldForm = {
  editingFieldId: null as string | null,
  section_id: '',
  name: '',
  type: 'score',
  max_score: '10',
  explanation: '',
  position: '',
};

const emptyApplicantForm = {
  full_name: '',
  email: '',
  departmental_identifier: '',
  position: '',
  biography: '',
  manifesto: '',
  details: '',
  photo_url: '',
};

export default function ScreeningDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const isOwner = user?.role === 'platform_owner';

  const [exercise, setExercise] = useState<any>(null);
  const [applicants, setApplicants] = useState<any[]>([]);
  const [sections, setSections] = useState<any[]>([]);
  const [fields, setFields] = useState<any[]>([]);
  const [results, setResults] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [assessments, setAssessments] = useState<any[]>([]);
  const [scores, setScores] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [officers, setOfficers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState('');
  const [tab, setTab] = useState<'sheet' | 'applicants' | 'assignments' | 'scoring' | 'results'>('sheet');

  const [sectionTitle, setSectionTitle] = useState('');
  const [fieldForm, setFieldForm] = useState({ ...emptyFieldForm });
  const [applicantForm, setApplicantForm] = useState({ ...emptyApplicantForm });
  const [applicantEditingId, setApplicantEditingId] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [assignmentForm, setAssignmentForm] = useState({ applicant_id: '', officer_id: '' });
  const [selectedApplicantId, setSelectedApplicantId] = useState<string | null>(null);
  const [draftScores, setDraftScores] = useState<Record<string, string>>({});
  const [draftComments, setDraftComments] = useState<Record<string, string>>({});

  const fieldFormRef = useRef<HTMLFormElement>(null);
  const applicantFormRef = useRef<HTMLFormElement>(null);
  const scoringRef = useRef<HTMLDivElement>(null);

  const loadAll = useCallback(
    async (showSpinner = false) => {
      if (!id) return;
      if (showSpinner) setLoading(true);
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
        setExercise((ex as any).exercise);
        setApplicants((ap as any).applicants || []);
        setSections((sec as any).sections || []);
        setFields((fl as any).fields || []);
        setResults((res as any).results || []);
        setSubmissions((subs as any).submissions || []);
        setAssessments((ass as any).assessments || []);
        setScores((sc as any).scores || []);
        setAssignments((asg as any).assignments || []);
        if (isOwner) {
          try {
            const off: any = await api.get('/officers');
            setOfficers(off.officers || []);
          } catch {
            setOfficers([]);
          }
        }
        setError('');
      } catch (err: any) {
        setError(err.data?.error || 'Could not load screening exercise');
      } finally {
        setLoading(false);
      }
    },
    [id, isOwner]
  );

  useEffect(() => {
    loadAll(true);
  }, [loadAll]);

  useEffect(() => {
    if (sections.length && !fieldForm.section_id) {
      setFieldForm((prev) => (prev.section_id ? prev : { ...prev, section_id: sections[0].id }));
    }
  }, [sections, fieldForm.section_id]);

  const run = async (fn: () => Promise<any>, successMsg?: string, busyKey?: string) => {
    setError('');
    setMessage('');
    if (busyKey) setBusy(busyKey);
    try {
      const res = await fn();
      if (successMsg) setMessage(successMsg);
      await loadAll(false);
      return res;
    } catch (err: any) {
      setError(err.data?.error || err.message || 'Action failed');
      return null;
    } finally {
      if (busyKey) setBusy('');
    }
  };

  const applicantIds = useMemo(() => new Set(applicants.map((a) => a.id)), [applicants]);
  const latestSubmissionByApplicant = useMemo(() => {
    const map: Record<string, any> = {};
    for (const sub of submissions) {
      if (!applicantIds.has(sub.applicant_id)) continue;
      const current = map[sub.applicant_id];
      if (!current || new Date(sub.submitted_at || 0).getTime() >= new Date(current.submitted_at || 0).getTime()) {
        map[sub.applicant_id] = sub;
      }
    }
    return map;
  }, [submissions, applicantIds]);

  const sectionIds = useMemo(() => new Set(sections.map((s) => s.id)), [sections]);
  const exerciseFields = useMemo(() => fields.filter((f) => sectionIds.has(f.section_id)), [fields, sectionIds]);

  const fieldsForSection = (sectionId: string) =>
    exerciseFields
      .filter((f) => f.section_id === sectionId)
      .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0));

  const orderedFields = useMemo(
    () =>
      sections.flatMap((s) =>
        exerciseFields
          .filter((f) => f.section_id === s.id)
          .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))
      ),
    [sections, exerciseFields]
  );

  const submissionIds = useMemo(
    () => new Set(submissions.filter((s) => applicantIds.has(s.applicant_id)).map((s) => s.id)),
    [submissions, applicantIds]
  );
  const exerciseAssessments = useMemo(
    () => assessments.filter((a) => submissionIds.has(a.submission_id)),
    [assessments, submissionIds]
  );
  const myAssessments = useMemo(
    () => exerciseAssessments.filter((a) => !user?.id || a.officer_id === user.id),
    [exerciseAssessments, user?.id]
  );
  const assessmentIds = useMemo(() => new Set(exerciseAssessments.map((a) => a.id)), [exerciseAssessments]);
  const exerciseScores = useMemo(
    () => scores.filter((s) => assessmentIds.has(s.assessment_id)),
    [scores, assessmentIds]
  );

  const exerciseAssignments = useMemo(
    () => assignments.filter((a) => applicantIds.has(a.applicant_id)),
    [assignments, applicantIds]
  );
  const screeningOfficers = useMemo(
    () => officers.filter((o) => o.role === 'screening_officer' && o.is_active !== false),
    [officers]
  );

  const activeApplicant = applicants.find((a) => a.id === selectedApplicantId) || null;
  const activeSubmission = activeApplicant ? latestSubmissionByApplicant[activeApplicant.id] || null : null;
  const activeAssessment = activeSubmission
    ? myAssessments.find((a) => a.submission_id === activeSubmission.id) || null
    : null;
  const activeScores = activeAssessment
    ? exerciseScores.filter((s) => s.assessment_id === activeAssessment.id)
    : [];
  const activeData = activeApplicant
    ? { ...(activeApplicant.submission_data || {}), ...(activeSubmission?.submission_data || {}) }
    : {};

  const dataForApplicant = (applicant: any) => {
    const sub = latestSubmissionByApplicant[applicant.id];
    return { ...(applicant.submission_data || {}), ...(sub?.submission_data || {}) };
  };

  const applicantName = (applicantId: string) =>
    applicants.find((a) => a.id === applicantId)?.full_name || applicantId;

  const officerLabel = (officerId: string) => {
    const officer = officers.find((o) => o.id === officerId);
    if (!officer) return officerId;
    return `${officer.name || officer.email}${officer.email ? ` (${officer.email})` : ''}`;
  };

  const assessmentStatusFor = (applicantId: string) => {
    const submission = latestSubmissionByApplicant[applicantId];
    if (!submission) return { label: 'No submission', tone: 'badge-neutral', assessment: null as any, submission: null as any };
    const assessment = myAssessments.find((a) => a.submission_id === submission.id) || null;
    if (!assessment) return { label: 'Not started', tone: 'badge-neutral', assessment: null, submission };
    if (assessment.is_draft) return { label: 'Draft', tone: 'badge-warning', assessment, submission };
    return { label: 'Submitted', tone: 'badge-success', assessment, submission };
  };

  useEffect(() => {
    if (!activeAssessment) {
      setDraftScores({});
      setDraftComments({});
      return;
    }
    const existing = scores.filter((s) => s.assessment_id === activeAssessment.id);
    const scoreMap: Record<string, string> = {};
    const commentMap: Record<string, string> = {};
    existing.forEach((s) => {
      scoreMap[s.field_id] = s.score !== null && s.score !== undefined ? String(s.score) : '';
      if (s.comment) commentMap[s.field_id] = String(s.comment);
    });
    setDraftScores(scoreMap);
    setDraftComments(commentMap);
  }, [activeAssessment?.id, scores]);

  const currentTotal = useMemo(() => {
    let total = 0;
    for (const field of exerciseFields) {
      const raw = (draftScores[field.id] ?? '').trim();
      if (raw !== '' && Number.isFinite(Number(raw))) total += Number(raw);
    }
    return total;
  }, [draftScores, exerciseFields]);

  const maxTotal = useMemo(
    () =>
      orderedFields.reduce((sum, field) => {
        const max = field.max_score !== null && field.max_score !== undefined ? Number(field.max_score) : 0;
        return sum + (Number.isFinite(max) ? max : 0);
      }, 0),
    [orderedFields]
  );

  const addSection = async () => {
    if (!sectionTitle.trim()) {
      setError('Enter a section title');
      return;
    }
    const res = await run(
      () => api.post('/screening-sections', { exercise_id: id, title: sectionTitle.trim(), order: sections.length }),
      'Section added.',
      'section'
    );
    if (res) setSectionTitle('');
  };

  const removeSection = async (section: any) => {
    if (!window.confirm(`Remove section "${section.title}" and its criteria?`)) return;
    await run(() => api.del(`/screening-sections?id=${section.id}`), 'Section removed.');
    if (fieldForm.section_id === section.id) {
      setFieldForm({ ...emptyFieldForm });
    }
  };

  const editField = (field: any) => {
    const meta = criteriaMeta(field);
    setError('');
    setMessage('');
    setFieldForm({
      editingFieldId: field.id,
      section_id: field.section_id,
      name: field.name || '',
      type: field.type || 'score',
      max_score: field.max_score !== null && field.max_score !== undefined ? String(field.max_score) : '',
      explanation: meta.explanation,
      position: meta.position,
    });
    setTimeout(() => fieldFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const resetFieldForm = () => {
    setFieldForm({ ...emptyFieldForm, section_id: sections[0]?.id || '' });
  };

  const saveField = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!fieldForm.section_id) {
      setError('Choose a section for this criterion');
      return;
    }
    if (!fieldForm.name.trim()) {
      setError('Criterion name is required');
      return;
    }
    const maxScore = fieldForm.max_score.trim() === '' ? null : Number(fieldForm.max_score);
    if (maxScore !== null && (!Number.isFinite(maxScore) || maxScore <= 0)) {
      setError('Max score must be greater than zero');
      return;
    }
    const payload = {
      name: fieldForm.name.trim(),
      type: fieldForm.type,
      max_score: maxScore,
      explanation: fieldForm.explanation.trim(),
      position: fieldForm.position.trim(),
      required: false,
    };
    setBusy('field');
    try {
      if (fieldForm.editingFieldId) {
        await api.patch(`/screening-fields?id=${fieldForm.editingFieldId}`, payload);
        setMessage('Criterion updated.');
      } else {
        await api.post('/screening-fields', {
          section_id: fieldForm.section_id,
          ...payload,
          order: fieldsForSection(fieldForm.section_id).length,
        });
        setMessage('Criterion added.');
      }
      resetFieldForm();
      await loadAll(false);
    } catch (err: any) {
      setError(err.data?.error || err.message || 'Could not save criterion');
    } finally {
      setBusy('');
    }
  };

  const removeField = async (field: any) => {
    if (!window.confirm(`Delete criterion "${field.name}"?`)) return;
    await run(() => api.del(`/screening-fields?id=${field.id}`), 'Criterion removed.');
    if (fieldForm.editingFieldId === field.id) resetFieldForm();
  };

  const editApplicant = (applicant: any) => {
    const data = dataForApplicant(applicant);
    setError('');
    setMessage('');
    setApplicantEditingId(applicant.id);
    setApplicantForm({
      full_name: applicant.full_name || '',
      email: applicant.email || '',
      departmental_identifier: applicant.departmental_identifier || '',
      position: data.position || '',
      biography: data.biography || '',
      manifesto: data.manifesto || '',
      details: data.details || '',
      photo_url: data.photo_url || '',
    });
    setTimeout(() => applicantFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const resetApplicantForm = () => {
    setApplicantEditingId(null);
    setApplicantForm({ ...emptyApplicantForm });
  };

  const onPhotoSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    setPhotoBusy(true);
    try {
      const dataUrl = await fileToResizedDataUrl(file);
      setApplicantForm((prev) => ({ ...prev, photo_url: dataUrl }));
    } catch (err: any) {
      setError(err.message || 'Could not process photo');
    } finally {
      setPhotoBusy(false);
    }
  };

  const saveApplicant = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    const fullName = applicantForm.full_name.trim();
    const email = applicantForm.email.trim().toLowerCase();
    if (!fullName) {
      setError('Applicant name is required');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('A valid email address is required');
      return;
    }
    setBusy('applicant');
    const payload: Record<string, any> = {
      full_name: fullName,
      email,
      position: applicantForm.position.trim(),
      biography: applicantForm.biography.trim(),
      manifesto: applicantForm.manifesto.trim(),
      details: applicantForm.details.trim(),
      photo_url: applicantForm.photo_url || '',
    };
    if (applicantForm.departmental_identifier.trim()) {
      payload.departmental_identifier = applicantForm.departmental_identifier.trim();
    }
    try {
      if (applicantEditingId) {
        await api.patch(`/screening-applicants?id=${applicantEditingId}`, payload);
        setMessage('Applicant updated.');
      } else {
        await api.post('/screening-applicants', { exercise_id: id, ...payload });
        setMessage('Applicant added and submission prepared.');
      }
      resetApplicantForm();
      await loadAll(false);
    } catch (err: any) {
      setError(err.data?.error || err.message || 'Could not save applicant');
    } finally {
      setBusy('');
    }
  };

  const removeApplicant = async (applicant: any) => {
    if (!window.confirm(`Delete applicant "${applicant.full_name}" and their reviews?`)) return;
    const res = await run(() => api.del(`/screening-applicants?id=${applicant.id}`), 'Applicant removed.');
    if (res && selectedApplicantId === applicant.id) {
      setSelectedApplicantId(null);
    }
    if (res && applicantEditingId === applicant.id) resetApplicantForm();
  };

  const addAssignment = async () => {
    if (!assignmentForm.applicant_id || !assignmentForm.officer_id) {
      setError('Choose both an applicant and a screening officer');
      return;
    }
    const res = await run(
      () => api.post('/screening-assignments', assignmentForm),
      'Applicant assigned.',
      'assign'
    );
    if (res) setAssignmentForm({ applicant_id: '', officer_id: '' });
  };

  const removeAssignment = async (assignment: any) => {
    if (!window.confirm('Remove this assignment?')) return;
    await run(() => api.del(`/screening-assignments?id=${assignment.id}`), 'Assignment removed.');
  };

  const resultAction = async (
    action: 'close' | 'compute' | 'publish',
    successMsg: string,
    confirmMsg?: string
  ) => {
    if (confirmMsg && !window.confirm(confirmMsg)) return;
    await run(
      () => api.post('/screening-results', { action, exercise_id: id }),
      successMsg,
      `result-${action}`
    );
  };

  const approveResult = async (result: any) => {
    await run(
      () => api.post('/screening-results', { action: 'approve', result_id: result.id }),
      'Result approved.',
      `approve-${result.id}`
    );
  };

  const selectApplicant = (applicantId: string) => {
    setSelectedApplicantId(applicantId);
    setError('');
    setMessage('');
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setTimeout(() => scoringRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    }
  };

  const openScoring = (applicantId: string) => {
    setSelectedApplicantId(applicantId);
    setError('');
    setMessage('');
    setTab('scoring');
    setTimeout(() => scoringRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };

  const beginAssessment = async () => {
    if (!activeApplicant) return;
    setError('');
    setMessage('');
    setBusy('begin');
    try {
      let submissionId = activeSubmission?.id;
      if (!submissionId) {
        const res: any = await api.post('/screening-submissions', {
          applicant_id: activeApplicant.id,
          submission_data: activeApplicant.submission_data || {},
        });
        submissionId = res.submission?.id;
      }
      if (!submissionId) throw new Error('Could not prepare the applicant submission');
      await api.post('/screening-assessments', { submission_id: submissionId });
      await loadAll(false);
      setMessage('Assessment ready. Enter scores for each criterion.');
    } catch (err: any) {
      setError(err.data?.error || err.message || 'Could not start assessment');
    } finally {
      setBusy('');
    }
  };

  const persistScores = async (requireAll: boolean) => {
    if (!activeAssessment) return;
    const existingByField = new Map<string, any>();
    exerciseScores
      .filter((s) => s.assessment_id === activeAssessment.id)
      .forEach((s) => existingByField.set(s.field_id, s));
    for (const field of orderedFields.length ? orderedFields : exerciseFields) {
      const raw = (draftScores[field.id] ?? '').trim();
      const comment = (draftComments[field.id] ?? '').trim();
      const existing = existingByField.get(field.id);
      if (!raw) {
        if (requireAll) throw new Error(`Enter a score for "${field.name}"`);
        if (existing && comment !== (existing.comment || '')) {
          await api.patch(`/screening-scores?id=${existing.id}`, { comment });
        }
        continue;
      }
      const value = Number(raw);
      if (!Number.isFinite(value) || value < 0) {
        throw new Error(`Enter a valid non-negative score for "${field.name}"`);
      }
      const max =
        field.max_score !== null && field.max_score !== undefined ? Number(field.max_score) : null;
      if (max !== null && value > max) {
        throw new Error(`Score for "${field.name}" cannot exceed the maximum of ${max}`);
      }
      if (existing) {
        await api.patch(`/screening-scores?id=${existing.id}`, { score: value, comment });
      } else {
        await api.post('/screening-scores', {
          assessment_id: activeAssessment.id,
          field_id: field.id,
          score: value,
          comment,
        });
      }
    }
  };

  const saveDraft = async () => {
    if (!activeAssessment || !activeAssessment.is_draft) return;
    setError('');
    setMessage('');
    setBusy('scores');
    try {
      await persistScores(false);
      setMessage('Draft scores saved.');
      await loadAll(false);
    } catch (err: any) {
      setError(err.data?.error || err.message || 'Could not save scores');
    } finally {
      setBusy('');
    }
  };

  const submitAssessment = async () => {
    if (!activeAssessment || !activeAssessment.is_draft) return;
    setError('');
    setMessage('');
    if (!exerciseFields.length) {
      setError('No criteria have been configured yet');
      return;
    }
    if (!window.confirm('Submit this assessment? It will become read-only.')) return;
    setBusy('submit');
    try {
      await persistScores(true);
      await api.patch(`/screening-assessments?id=${activeAssessment.id}`, { is_draft: false });
      setMessage('Assessment submitted.');
      await loadAll(false);
    } catch (err: any) {
      setError(err.data?.error || err.message || 'Could not submit assessment');
    } finally {
      setBusy('');
    }
  };

  const activeTab = isOwner ? tab : 'scoring';
  const submittedReviews = exerciseAssessments.filter((a) => !a.is_draft).length;

  if (loading && !exercise) {
    return (
      <div className="space-y-4">
        <div className="h-5 w-32 animate-pulse rounded bg-ink-100" />
        <div className="h-28 animate-pulse rounded-2xl bg-white/70" />
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="h-64 animate-pulse rounded-2xl bg-white/70" />
          <div className="h-64 animate-pulse rounded-2xl bg-white/70" />
        </div>
      </div>
    );
  }

  if (!exercise) {
    return (
      <div className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </div>
        )}
        <Link to="/screening" className="link inline-flex items-center gap-1.5">
          <ArrowLeft className="h-4 w-4" /> Back to Screening Centre
        </Link>
      </div>
    );
  }

  const ownerTabs = [
    { key: 'sheet', label: 'Sheet & criteria', icon: ListChecks },
    { key: 'applicants', label: 'Applicants', icon: Users },
    { key: 'assignments', label: 'Assignments', icon: UserCheck },
    { key: 'scoring', label: 'Scoring', icon: ClipboardCheck },
    { key: 'results', label: 'Results', icon: Award },
  ] as const;

  const scoringSection = (
    <div ref={scoringRef} className="scroll-mt-24 space-y-4">
      {exercise.instructions && (
        <div className="flex items-start gap-3 rounded-2xl border border-brand-100 bg-brand-50/70 p-4 text-sm text-brand-900">
          <FileText className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
          <div>
            <p className="font-semibold">Scoring instructions</p>
            <p className="mt-1 whitespace-pre-line text-brand-800/90">{exercise.instructions}</p>
          </div>
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
        <div className="surface h-fit p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h2 className="section-title text-base">Applicant queue</h2>
            <span className="badge-neutral">{applicants.length}</span>
          </div>
          {applicants.length ? (
            <div className="mt-3 space-y-2">
              {applicants.map((applicant) => {
                const data = dataForApplicant(applicant);
                const status = assessmentStatusFor(applicant.id);
                const active = selectedApplicantId === applicant.id;
                return (
                  <button
                    key={applicant.id}
                    type="button"
                    onClick={() => selectApplicant(applicant.id)}
                    className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition ${
                      active
                        ? 'border-brand-300 bg-brand-50/70 ring-2 ring-brand-100'
                        : 'border-ink-100 bg-white hover:border-brand-200 hover:bg-brand-50/40'
                    }`}
                  >
                    {data.photo_url ? (
                      <img src={data.photo_url} alt={applicant.full_name} className="h-11 w-11 shrink-0 rounded-xl object-cover ring-1 ring-ink-200" />
                    ) : (
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-100 font-display text-sm font-bold text-brand-700">
                        {initials(applicant.full_name)}
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-ink-900">{applicant.full_name}</span>
                      <span className="mt-0.5 block truncate text-xs text-ink-500">{data.position || applicant.email}</span>
                      <span className={`${status.tone} mt-1.5`}>{status.label}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="mt-4 text-sm text-ink-500">
              {isOwner ? 'Add applicants in the Applicants tab to build the scoring queue.' : 'No applicants have been added yet.'}
            </p>
          )}
        </div>

        {!activeApplicant ? (
          <div className="flex min-h-[320px] flex-col items-center justify-center rounded-2xl border border-dashed border-ink-200 bg-white/60 p-8 text-center">
            <ClipboardCheck className="h-9 w-9 text-ink-300" />
            <h2 className="mt-3 font-display text-base font-bold text-ink-800">Select an applicant</h2>
            <p className="mt-1 max-w-sm text-sm text-ink-500">
              Choose an applicant from the queue to view their details and score them against the screening criteria.
            </p>
          </div>
        ) : (
          <div className="surface overflow-hidden">
            <div className="border-b border-ink-100 bg-ink-50/60 p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                {activeData.photo_url ? (
                  <img
                    src={activeData.photo_url}
                    alt={activeApplicant.full_name}
                    className="h-20 w-20 shrink-0 rounded-2xl object-cover ring-1 ring-ink-200"
                  />
                ) : (
                  <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-brand-100 font-display text-2xl font-bold text-brand-700">
                    {initials(activeApplicant.full_name)}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-xl font-bold text-ink-900">{activeApplicant.full_name}</h2>
                    {activeData.position && <span className="badge-info">{activeData.position}</span>}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-500">
                    <span className="inline-flex items-center gap-1"><Mail className="h-3.5 w-3.5" /> {activeApplicant.email}</span>
                    {activeApplicant.departmental_identifier && (
                      <span className="inline-flex items-center gap-1 font-mono">{activeApplicant.departmental_identifier}</span>
                    )}
                  </div>
                  {activeData.biography && (
                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-600">{activeData.biography}</p>
                  )}
                </div>
              </div>
              {(activeData.manifesto || activeData.details) && (
                <details className="group mt-4 rounded-xl border border-ink-200/70 bg-white/70">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-2.5 text-sm font-semibold text-ink-700">
                    Manifesto &amp; supporting details
                    <ChevronDown className="h-4 w-4 text-ink-400 transition group-open:rotate-180" />
                  </summary>
                  <div className="space-y-3 border-t border-ink-100 px-4 py-3 text-sm leading-relaxed text-ink-600">
                    {activeData.manifesto && (
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Manifesto</p>
                        <p className="mt-1 whitespace-pre-line">{activeData.manifesto}</p>
                      </div>
                    )}
                    {activeData.details && (
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Additional details</p>
                        <p className="mt-1 whitespace-pre-line">{activeData.details}</p>
                      </div>
                    )}
                  </div>
                </details>
              )}
            </div>

            <div className="p-5">
              {!activeSubmission || !activeAssessment ? (
                <div className="rounded-2xl border border-dashed border-ink-200 p-6 text-center">
                  <ClipboardCheck className="mx-auto h-8 w-8 text-ink-300" />
                  <h3 className="mt-2 font-display text-base font-bold text-ink-800">
                    {!activeSubmission ? 'Prepare this applicant for scoring' : 'Start your assessment'}
                  </h3>
                  <p className="mx-auto mt-1 max-w-md text-sm text-ink-500">
                    {!activeSubmission
                      ? 'No submission exists yet. Create one from the applicant profile, then begin scoring.'
                      : 'No assessment has been started for this applicant yet. Start one to enter scores and feedback.'}
                  </p>
                  <button onClick={beginAssessment} disabled={busy === 'begin'} className="btn-primary mt-4">
                    {busy === 'begin' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                    {busy === 'begin' ? 'Preparing...' : !activeSubmission ? 'Prepare submission & start' : 'Start assessment'}
                  </button>
                </div>
              ) : !activeAssessment.is_draft ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="badge-success"><CheckCircle2 className="h-3.5 w-3.5" /> Submitted</span>
                      {activeAssessment.submitted_at && (
                        <span className="text-xs text-ink-500">{formatDateTime(activeAssessment.submitted_at)}</span>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs text-ink-500">
                      <Lock className="h-3.5 w-3.5" /> Read-only
                    </span>
                  </div>
                  {!sections.length ? (
                    <p className="text-sm text-ink-500">No screening criteria have been configured yet.</p>
                  ) : (
                    <div className="space-y-4">
                      {sections.map((section) => {
                        const sectionFields = fieldsForSection(section.id);
                        if (!sectionFields.length) return null;
                        return (
                          <div key={section.id}>
                            <h3 className="font-display text-sm font-bold uppercase tracking-wide text-ink-500">{section.title}</h3>
                            <div className="mt-2 space-y-2">
                              {sectionFields.map((field) => {
                                const scoreRow = activeScores.find((s) => s.field_id === field.id);
                                const meta = criteriaMeta(field);
                                return (
                                  <div key={field.id} className="rounded-xl border border-ink-100 bg-ink-50/50 p-4">
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <p className="text-sm font-semibold text-ink-900">{field.name}</p>
                                        {meta.explanation && <p className="mt-1 text-xs leading-relaxed text-ink-500">{meta.explanation}</p>}
                                      </div>
                                      <span className="badge-info shrink-0">
                                        {scoreRow ? scoreRow.score : '—'}
                                        {field.max_score !== null && field.max_score !== undefined ? ` / ${field.max_score}` : ''}
                                      </span>
                                    </div>
                                    {scoreRow?.comment && (
                                      <p className="mt-2 whitespace-pre-line rounded-lg bg-white px-3 py-2 text-sm text-ink-600">
                                        {scoreRow.comment}
                                      </p>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="badge-warning"><Clock3 className="h-3.5 w-3.5" /> Draft assessment</span>
                    <span className="text-sm font-semibold text-ink-700">
                      Current total: {currentTotal}
                      {maxTotal > 0 ? ` / ${maxTotal}` : ''}
                    </span>
                  </div>
                  {!orderedFields.length ? (
                    <div className="rounded-2xl border border-dashed border-ink-200 p-6 text-center">
                      <p className="text-sm text-ink-500">
                        {isOwner
                          ? 'Add sections and criteria in the Sheet & criteria tab before scoring.'
                          : 'No criteria have been configured yet. Please check back when the platform owner has set them up.'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-5">
                      {sections.map((section) => {
                        const sectionFields = fieldsForSection(section.id);
                        if (!sectionFields.length) return null;
                        return (
                          <div key={section.id}>
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <h3 className="font-display text-sm font-bold uppercase tracking-wide text-ink-500">{section.title}</h3>
                              {section.description && <p className="text-xs text-ink-400">{section.description}</p>}
                            </div>
                            <div className="mt-2.5 space-y-3">
                              {sectionFields.map((field) => {
                                const meta = criteriaMeta(field);
                                const raw = draftScores[field.id] ?? '';
                                const max =
                                  field.max_score !== null && field.max_score !== undefined ? Number(field.max_score) : null;
                                const over = raw.trim() !== '' && max !== null && Number(raw) > max;
                                return (
                                  <div key={field.id} className="rounded-2xl border border-ink-100 bg-white p-4">
                                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                      <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <p className="text-sm font-semibold text-ink-900">{field.name}</p>
                                          {meta.position && (
                                            <span className="badge-info inline-flex items-center gap-1">
                                              <MapPin className="h-3 w-3" /> {meta.position}
                                            </span>
                                          )}
                                          {max !== null && <span className="badge-neutral">Max {max}</span>}
                                        </div>
                                        {meta.explanation && (
                                          <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink-600">
                                            {meta.explanation}
                                          </p>
                                        )}
                                      </div>
                                      <div className="w-full shrink-0 sm:w-28">
                                        <label className="label text-xs">
                                          Score{max !== null ? ` (0–${max})` : ''}
                                        </label>
                                        <input
                                          type="number"
                                          min="0"
                                          max={max ?? undefined}
                                          step="0.01"
                                          value={raw}
                                          disabled={busy === 'scores' || busy === 'submit'}
                                          onChange={(e) => setDraftScores({ ...draftScores, [field.id]: e.target.value })}
                                          className={`input ${over ? 'border-red-300 focus:border-red-400 focus:ring-red-500/10' : ''}`}
                                          placeholder="0"
                                        />
                                        {over && <p className="mt-1 text-[11px] font-medium text-red-600">Exceeds max {max}</p>}
                                      </div>
                                    </div>
                                    <div className="mt-3">
                                      <label className="label text-xs">Comment (optional)</label>
                                      <textarea
                                        rows={2}
                                        value={draftComments[field.id] ?? ''}
                                        disabled={busy === 'scores' || busy === 'submit'}
                                        onChange={(e) => setDraftComments({ ...draftComments, [field.id]: e.target.value })}
                                        className="input"
                                        placeholder="Feedback supporting this score..."
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {orderedFields.length > 0 && (
                    <div className="flex flex-wrap justify-end gap-2 border-t border-ink-100 pt-4">
                      <button onClick={saveDraft} disabled={busy === 'scores' || busy === 'submit'} className="btn-secondary">
                        {busy === 'scores' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                        {busy === 'scores' ? 'Saving...' : 'Save draft'}
                      </button>
                      <button onClick={submitAssessment} disabled={busy === 'scores' || busy === 'submit'} className="btn-primary">
                        {busy === 'submit' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                        {busy === 'submit' ? 'Submitting...' : 'Submit assessment'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link to="/screening" className="link inline-flex items-center gap-1.5">
            <ArrowLeft className="h-4 w-4" /> Screening Centre
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="page-title">{exercise.title}</h1>
            <span className={`${stateTone(exercise.state)} capitalize`}>{exercise.state}</span>
          </div>
          {exercise.description && <p className="page-subtitle">{exercise.description}</p>}
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-ink-500">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-ink-100 px-2.5 py-1 font-medium text-ink-600">
              {formatDateRange(exercise.starts_at, exercise.ends_at)}
            </span>
            {exercise.pass_mark !== null && exercise.pass_mark !== undefined && Number(exercise.pass_mark) > 0 && (
              <span className="rounded-full bg-ink-100 px-2.5 py-1 font-medium text-ink-600">
                Pass mark {exercise.pass_mark}
              </span>
            )}
            {!isOwner && (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 font-semibold text-brand-700">
                <ClipboardCheck className="h-3.5 w-3.5" /> Screening officer — scoring access
              </span>
            )}
          </div>
        </div>
        {exercise.state === 'published' && (
          <div className="mt-3 flex items-center gap-2">
            <code className="min-w-0 break-all rounded-lg border border-ink-200 bg-white px-3 py-2 text-xs text-ink-700 font-mono">
              {`${window.location.origin}/public/screening/${exercise.id}`}
            </code>
            <button type="button" onClick={async () => {
              try {
                await navigator.clipboard.writeText(`${window.location.origin}/public/screening/${exercise.id}`);
              } catch {
                setError('Could not copy link. Select and copy it manually.');
              }
            }} className="btn-secondary btn-sm shrink-0">
              <Copy className="h-3.5 w-3.5" /> Copy public link
            </button>
          </div>
        )}
      </div>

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

      {isOwner && (
        <div className="flex gap-1 overflow-x-auto rounded-2xl border border-ink-200 bg-white p-1 shadow-soft no-scrollbar">
          {ownerTabs.map((item) => (
            <button
              key={item.key}
              onClick={() => setTab(item.key as typeof tab)}
              className={`flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                activeTab === item.key ? 'bg-brand-600 text-white shadow-sm' : 'text-ink-600 hover:bg-ink-50'
              }`}
            >
              <item.icon className="h-4 w-4" /> {item.label}
            </button>
          ))}
        </div>
      )}

      {isOwner && activeTab === 'sheet' && (
        <div className="space-y-5">
          <div className="surface animate-fade-up p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <ListChecks className="h-4 w-4" />
              </span>
              <h2 className="section-title">Build the screening sheet</h2>
            </div>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <input
                value={sectionTitle}
                onChange={(e) => setSectionTitle(e.target.value)}
                placeholder="New section title (e.g. Communication skills)"
                className="input flex-1"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSection();
                  }
                }}
              />
              <button onClick={addSection} disabled={busy === 'section'} className="btn-secondary shrink-0">
                {busy === 'section' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Add section
              </button>
            </div>
            <div className="mt-5 border-t border-ink-100 pt-5">
              <form ref={fieldFormRef} onSubmit={saveField} className="scroll-mt-24 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-base font-bold text-ink-900">
                      {fieldForm.editingFieldId ? 'Edit criterion' : 'Add a criterion'}
                    </h3>
                    {fieldForm.editingFieldId && (
                      <span className="badge-warning">Editing</span>
                    )}
                  </div>
                  {fieldForm.editingFieldId && (
                    <button type="button" onClick={resetFieldForm} className="inline-flex items-center gap-1 text-xs font-medium text-ink-500 hover:text-ink-800">
                      <X className="h-3.5 w-3.5" /> Cancel edit
                    </button>
                  )}
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                  <div>
                    <label className="label">Section *</label>
                    <select
                      value={fieldForm.section_id}
                      onChange={(e) => setFieldForm({ ...fieldForm, section_id: e.target.value })}
                      disabled={Boolean(fieldForm.editingFieldId)}
                      className="input"
                    >
                      <option value="">Select section...</option>
                      {sections.map((s) => (
                        <option key={s.id} value={s.id}>{s.title}</option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-1 lg:col-span-2">
                    <label className="label">Criterion name *</label>
                    <input
                      value={fieldForm.name}
                      onChange={(e) => setFieldForm({ ...fieldForm, name: e.target.value })}
                      className="input"
                      placeholder="e.g. Subject knowledge"
                    />
                  </div>
                  <div>
                    <label className="label">Type</label>
                    <select
                      value={fieldForm.type}
                      onChange={(e) => setFieldForm({ ...fieldForm, type: e.target.value })}
                      className="input"
                    >
                      <option value="score">Score</option>
                      <option value="number">Number</option>
                      <option value="text">Text</option>
                      <option value="textarea">Long text</option>
                      <option value="select">Select</option>
                      <option value="checkbox">Checkbox</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">Max score</label>
                    <input
                      value={fieldForm.max_score}
                      onChange={(e) => setFieldForm({ ...fieldForm, max_score: e.target.value })}
                      type="number"
                      min="0"
                      step="0.01"
                      className="input"
                      placeholder="e.g. 10"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-2">
                    <label className="label">Position / role tag</label>
                    <input
                      value={fieldForm.position}
                      onChange={(e) => setFieldForm({ ...fieldForm, position: e.target.value })}
                      className="input"
                      placeholder="e.g. Teaching Assistant"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="label">Explanation for officers</label>
                    <textarea
                      value={fieldForm.explanation}
                      onChange={(e) => setFieldForm({ ...fieldForm, explanation: e.target.value })}
                      rows={2}
                      className="input"
                      placeholder="Explain what to look for and how to award marks..."
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button type="submit" disabled={busy === 'field'} className="btn-primary">
                    {busy === 'field' ? <RefreshCw className="h-4 w-4 animate-spin" /> : fieldForm.editingFieldId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                    {busy === 'field' ? 'Saving...' : fieldForm.editingFieldId ? 'Update criterion' : 'Add criterion'}
                  </button>
                </div>
              </form>
            </div>
          </div>

          {sections.length ? (
            <div className="space-y-4">
              {sections.map((section) => {
                const sectionFields = fieldsForSection(section.id);
                return (
                  <div key={section.id} className="surface p-5 sm:p-6">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-display text-base font-bold text-ink-900">{section.title}</h3>
                        {section.description && <p className="mt-1 text-sm text-ink-500">{section.description}</p>}
                      </div>
                      <button
                        onClick={() => removeSection(section)}
                        className="rounded-lg p-2 text-ink-400 hover:bg-red-50 hover:text-red-600"
                        title="Remove section"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-4 space-y-2.5">
                      {sectionFields.map((field) => {
                        const meta = criteriaMeta(field);
                        return (
                          <div key={field.id} className="rounded-xl border border-ink-100 bg-ink-50/50 p-4">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-sm font-semibold text-ink-900">{field.name}</p>
                                  <span className="badge-neutral capitalize">{field.type}</span>
                                  {field.max_score !== null && field.max_score !== undefined && (
                                    <span className="badge-info">Max {field.max_score}</span>
                                  )}
                                  {meta.position && (
                                    <span className="badge-neutral inline-flex items-center gap-1">
                                      <MapPin className="h-3 w-3" /> {meta.position}
                                    </span>
                                  )}
                                </div>
                                {meta.explanation && (
                                  <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink-600">
                                    {meta.explanation}
                                  </p>
                                )}
                              </div>
                              <div className="flex shrink-0 gap-1">
                                <button
                                  onClick={() => editField(field)}
                                  className="rounded-lg p-2 text-ink-400 hover:bg-brand-50 hover:text-brand-600"
                                  title="Edit criterion"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  onClick={() => removeField(field)}
                                  className="rounded-lg p-2 text-ink-400 hover:bg-red-50 hover:text-red-600"
                                  title="Delete criterion"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      {!sectionFields.length && (
                        <p className="rounded-xl border border-dashed border-ink-200 p-4 text-sm text-ink-500">
                          No criteria in this section yet. Add one above.
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-ink-200 bg-white/60 p-10 text-center">
              <ListChecks className="mx-auto h-8 w-8 text-ink-300" />
              <p className="mt-2 text-sm text-ink-500">No sections yet. Add a section above to start building the screening sheet.</p>
            </div>
          )}
        </div>
      )}

      {isOwner && activeTab === 'applicants' && (
        <div className="space-y-5">
          <form ref={applicantFormRef} onSubmit={saveApplicant} className="surface animate-fade-up scroll-mt-24 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  {applicantEditingId ? <Pencil className="h-4 w-4" /> : <Users className="h-4 w-4" />}
                </span>
                <h2 className="section-title">{applicantEditingId ? 'Edit applicant' : 'Add an applicant'}</h2>
              </div>
              {applicantEditingId && (
                <button type="button" onClick={resetApplicantForm} className="inline-flex items-center gap-1 text-xs font-medium text-ink-500 hover:text-ink-800">
                  <X className="h-3.5 w-3.5" /> Cancel edit
                </button>
              )}
            </div>
            <div className="mt-4 grid gap-5 lg:grid-cols-[180px_minmax(0,1fr)]">
              <div className="flex flex-col items-center rounded-2xl border border-dashed border-ink-200 bg-ink-50/60 p-4">
                {applicantForm.photo_url ? (
                  <img src={applicantForm.photo_url} alt="Applicant photo preview" className="h-28 w-28 rounded-2xl object-cover ring-1 ring-ink-200" />
                ) : (
                  <div className="flex h-28 w-28 items-center justify-center rounded-2xl bg-white text-ink-300 ring-1 ring-ink-200">
                    <ImagePlus className="h-8 w-8" />
                  </div>
                )}
                <label className={`btn-secondary btn-sm mt-3 w-full cursor-pointer ${photoBusy ? 'pointer-events-none opacity-60' : ''}`}>
                  {photoBusy ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
                  {photoBusy ? 'Processing...' : applicantForm.photo_url ? 'Change photo' : 'Upload photo'}
                  <input type="file" accept="image/*" onChange={onPhotoSelected} className="hidden" />
                </label>
                {applicantForm.photo_url && (
                  <button
                    type="button"
                    onClick={() => setApplicantForm({ ...applicantForm, photo_url: '' })}
                    className="mt-2 text-xs font-medium text-red-600 hover:underline"
                  >
                    Remove photo
                  </button>
                )}
                <p className="mt-2 text-center text-[11px] leading-snug text-ink-400">Images are resized automatically for fast mobile viewing.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">Full name *</label>
                  <input value={applicantForm.full_name} onChange={(e) => setApplicantForm({ ...applicantForm, full_name: e.target.value })} className="input" placeholder="Jane Doe" />
                </div>
                <div>
                  <label className="label">Email *</label>
                  <input value={applicantForm.email} onChange={(e) => setApplicantForm({ ...applicantForm, email: e.target.value })} type="email" className="input" placeholder="jane@physics.edu" />
                </div>
                <div>
                  <label className="label">Identifier</label>
                  <input value={applicantForm.departmental_identifier} onChange={(e) => setApplicantForm({ ...applicantForm, departmental_identifier: e.target.value })} className="input" placeholder="Auto from email if blank" />
                </div>
                <div>
                  <label className="label">Position applied for</label>
                  <input value={applicantForm.position} onChange={(e) => setApplicantForm({ ...applicantForm, position: e.target.value })} className="input" placeholder="e.g. Graduate Teaching Assistant" />
                </div>
                <div className="sm:col-span-2">
                  <label className="label">Biography</label>
                  <textarea value={applicantForm.biography} onChange={(e) => setApplicantForm({ ...applicantForm, biography: e.target.value })} rows={2} className="input" placeholder="Short academic/professional background..." />
                </div>
                <div className="sm:col-span-2">
                  <label className="label">Manifesto / motivation</label>
                  <textarea value={applicantForm.manifesto} onChange={(e) => setApplicantForm({ ...applicantForm, manifesto: e.target.value })} rows={3} className="input" placeholder="Why are they applying?" />
                </div>
                <div className="sm:col-span-2">
                  <label className="label">Additional details</label>
                  <textarea value={applicantForm.details} onChange={(e) => setApplicantForm({ ...applicantForm, details: e.target.value })} rows={2} className="input" placeholder="Qualifications, experience, notes for reviewers..." />
                </div>
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <button type="submit" disabled={busy === 'applicant'} className="btn-primary">
                {busy === 'applicant' ? <RefreshCw className="h-4 w-4 animate-spin" /> : applicantEditingId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                {busy === 'applicant' ? 'Saving...' : applicantEditingId ? 'Save applicant' : 'Add applicant'}
              </button>
            </div>
          </form>

          {applicants.length ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {applicants.map((applicant) => {
                const data = dataForApplicant(applicant);
                const submission = latestSubmissionByApplicant[applicant.id];
                const reviews = exerciseAssessments.filter(
                  (a) => submission && a.submission_id === submission.id && !a.is_draft
                ).length;
                return (
                  <div key={applicant.id} className="surface animate-fade-up flex flex-col p-4 sm:p-5">
                    <div className="flex items-start gap-3">
                      {data.photo_url ? (
                        <img src={data.photo_url} alt={applicant.full_name} className="h-16 w-16 shrink-0 rounded-2xl object-cover ring-1 ring-ink-200" />
                      ) : (
                        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-brand-50 font-display text-lg font-bold text-brand-700">
                          {initials(applicant.full_name)}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-ink-900">{applicant.full_name}</p>
                        <p className="truncate text-xs text-ink-500">{applicant.email}</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {data.position && <span className="badge-info">{data.position}</span>}
                          {applicant.departmental_identifier && (
                            <span className="badge-neutral font-mono">{applicant.departmental_identifier}</span>
                          )}
                        </div>
                      </div>
                    </div>
                    {(data.biography || data.manifesto || data.details) && (
                      <div className="mt-3 space-y-1.5 text-xs leading-relaxed text-ink-600">
                        {data.biography && (
                          <p className="line-clamp-2"><span className="font-semibold text-ink-700">Bio:</span> {data.biography}</p>
                        )}
                        {data.manifesto && (
                          <p className="line-clamp-2"><span className="font-semibold text-ink-700">Manifesto:</span> {data.manifesto}</p>
                        )}
                        {data.details && (
                          <p className="line-clamp-2"><span className="font-semibold text-ink-700">Details:</span> {data.details}</p>
                        )}
                      </div>
                    )}
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <span className={submission ? 'badge-success' : 'badge-warning'}>
                        {submission ? 'Submission ready' : 'No submission'}
                      </span>
                      {reviews > 0 && <span className="badge-neutral">{reviews} submitted review{reviews === 1 ? '' : 's'}</span>}
                    </div>
                    <div className="mt-auto pt-4">
                      <div className="flex flex-wrap items-center gap-2 border-t border-ink-100 pt-3">
                        <button onClick={() => openScoring(applicant.id)} className="btn-secondary btn-sm">
                          <ClipboardCheck className="h-3.5 w-3.5" /> Score
                        </button>
                        <button onClick={() => editApplicant(applicant)} className="btn-ghost btn-sm">
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </button>
                        <button
                          onClick={() => removeApplicant(applicant)}
                          className="ml-auto rounded-lg p-2 text-ink-400 hover:bg-red-50 hover:text-red-600"
                          aria-label={`Delete ${applicant.full_name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-ink-200 bg-white/60 p-10 text-center">
              <Users className="mx-auto h-8 w-8 text-ink-300" />
              <p className="mt-2 text-sm text-ink-500">No applicants yet. Add one above to include their photo, position and details for reviewers.</p>
            </div>
          )}
        </div>
      )}

      {isOwner && activeTab === 'assignments' && (
        <div className="space-y-5">
          <div className="surface animate-fade-up p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <UserCheck className="h-4 w-4" />
              </span>
              <h2 className="section-title">Assign applicants to screening officers</h2>
            </div>
            <p className="mt-1.5 text-sm text-ink-500">
              Assignments help organise review queues. Screening officers only see and submit their own scores.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
              <div>
                <label className="label">Applicant</label>
                <select
                  value={assignmentForm.applicant_id}
                  onChange={(e) => setAssignmentForm({ ...assignmentForm, applicant_id: e.target.value })}
                  className="input"
                >
                  <option value="">Select applicant...</option>
                  {applicants.map((a) => (
                    <option key={a.id} value={a.id}>{a.full_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Screening officer</label>
                <select
                  value={assignmentForm.officer_id}
                  onChange={(e) => setAssignmentForm({ ...assignmentForm, officer_id: e.target.value })}
                  className="input"
                >
                  <option value="">Select officer...</option>
                  {screeningOfficers.map((o) => (
                    <option key={o.id} value={o.id}>{o.name || o.email} ({o.email})</option>
                  ))}
                </select>
                {!screeningOfficers.length && (
                  <p className="field-hint">
                    No screening officers yet. <Link to="/officers" className="link">Invite one from Officers</Link> with the screening officer role.
                  </p>
                )}
              </div>
              <div className="flex items-end">
                <button onClick={addAssignment} disabled={busy === 'assign'} className="btn-primary w-full sm:w-auto">
                  {busy === 'assign' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  Assign
                </button>
              </div>
            </div>
          </div>

          <div className="surface p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="section-title text-base">Current assignments</h2>
              <span className="badge-neutral">{exerciseAssignments.length}</span>
            </div>
            {exerciseAssignments.length ? (
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {exerciseAssignments.map((assignment) => (
                  <div key={assignment.id} className="flex items-start justify-between gap-3 rounded-xl border border-ink-100 bg-ink-50/50 p-4">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink-900">{applicantName(assignment.applicant_id)}</p>
                      <p className="mt-1 truncate text-xs text-ink-500">Assigned to {officerLabel(assignment.officer_id)}</p>
                    </div>
                    <button
                      onClick={() => removeAssignment(assignment)}
                      className="rounded-lg p-2 text-ink-400 hover:bg-red-50 hover:text-red-600"
                      title="Remove assignment"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-4 rounded-xl border border-dashed border-ink-200 p-6 text-center text-sm text-ink-500">
                No assignments yet. Use the form above to assign applicants.
              </p>
            )}
          </div>
        </div>
      )}

      {isOwner && activeTab === 'results' && (
        <div className="space-y-5">
          <div className="surface animate-fade-up p-5 sm:p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-2xl">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                    <Award className="h-4 w-4" />
                  </span>
                  <h2 className="section-title">Results workflow</h2>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-500">
                  Close submissions when review is complete, compute averages from submitted assessments, approve individual
                  results, then publish approved results.
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
                <button
                  onClick={() => resultAction('close', 'Submissions closed.', 'Close submissions for this exercise?')}
                  disabled={busy === 'result-close'}
                  className="btn-secondary"
                >
                  {busy === 'result-close' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                  Close submissions
                </button>
                <button
                  onClick={() => resultAction('compute', 'Results computed.')}
                  disabled={busy === 'result-compute'}
                  className="btn-primary"
                >
                  {busy === 'result-compute' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  Compute results
                </button>
                <button
                  onClick={() => resultAction('publish', 'Approved results published.', 'Publish all approved results? This may notify applicants.')}
                  disabled={busy === 'result-publish'}
                  className="btn-dark"
                >
                  {busy === 'result-publish' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  Publish approved
                </button>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2 text-xs text-ink-500">
              <span className="rounded-full bg-ink-100 px-2.5 py-1 font-medium text-ink-600">Submitted reviews: {submittedReviews}</span>
              <span className="rounded-full bg-ink-100 px-2.5 py-1 font-medium text-ink-600">Applicants: {applicants.length}</span>
              <span className="rounded-full bg-ink-100 px-2.5 py-1 font-medium text-ink-600">Results: {results.length}</span>
            </div>
          </div>

          <div className="surface p-5 sm:p-6">
            <h2 className="section-title text-base">Computed results</h2>
            {results.length ? (
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {results.map((result) => (
                  <div key={result.id} className="rounded-xl border border-ink-100 bg-white p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-ink-900">{applicantName(result.applicant_id)}</p>
                        <p className="mt-0.5 text-xs text-ink-500">Average score</p>
                      </div>
                      <span className="font-display text-2xl font-bold text-ink-900">{result.total_score}</span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-3">
                      <span className={`${resultTone(result.state)} capitalize`}>{result.state}</span>
                      {result.state !== 'approved' && result.state !== 'published' && (
                        <button
                          onClick={() => approveResult(result)}
                          disabled={busy === `approve-${result.id}`}
                          className="btn-secondary btn-sm"
                        >
                          {busy === `approve-${result.id}` ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                          Approve
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-4 rounded-2xl border border-dashed border-ink-200 p-8 text-center">
                <Award className="mx-auto h-8 w-8 text-ink-300" />
                <p className="mt-2 text-sm text-ink-500">No results computed yet. Use “Compute results” after assessments are submitted.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'scoring' && scoringSection}
    </div>
  );
}
