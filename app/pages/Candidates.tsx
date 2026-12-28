import { useState, useEffect, useCallback } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { api } from '../lib/api';
import { ArrowLeft } from 'lucide-react';

export default function Candidates() {
  const { id } = useParams();
  const location = useLocation();
  const scoped = location.pathname.startsWith('/elections/');
  const editMode = location.pathname.startsWith('/candidates/');
  const electionId = scoped ? id : undefined;

  const [candidates, setCandidates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { register, handleSubmit, reset } = useForm<{
    full_name: string;
    email: string;
    position_id: string;
    election_id: string;
    manifesto: string;
    biography: string;
    is_approved: boolean;
  }>({ defaultValues: electionId ? { election_id: electionId } : undefined });

  const load = useCallback(() => {
    if (editMode) return;
    api
      .get(`/candidates${electionId ? `?election_id=${electionId}` : ''}`)
      .then((d: any) => {
        setCandidates(d.candidates || []);
        setLoading(false);
      })
      .catch((err: any) => {
        setError(err.data?.error || 'Could not load candidates');
        setLoading(false);
      });
  }, [electionId, editMode]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (editMode && id) {
      api
        .get(`/candidates?id=${id}`)
        .then((d: any) => {
          setCandidates(d.candidate ? [d.candidate] : []);
          reset(d.candidate || {});
          setLoading(false);
        })
        .catch((err: any) => {
          setError(err.data?.error || 'Candidate not found');
          setLoading(false);
        });
    }
  }, [editMode, id, reset]);

  const onSubmit = async (data: any) => {
    setError('');
    try {
      const payload = {
        ...data,
        election_id: data.election_id || electionId,
        is_approved: Boolean(data.is_approved),
      };
      if (editMode && id) {
        await api.patch(`/candidates?id=${id}`, payload);
      } else {
        await api.post('/candidates', payload);
        reset(electionId ? { election_id: electionId } : undefined);
      }
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not save candidate');
    }
  };

  const toggleApproved = async (c: any) => {
    setError('');
    try {
      await api.patch(`/candidates?id=${c.id}`, { is_approved: !c.is_approved });
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not update candidate');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <Link to={scoped ? `/elections/${electionId}` : '/dashboard'} className="text-brand-600 hover:underline text-sm font-medium flex items-center gap-1">
          <ArrowLeft size={16} /> Back
        </Link>
        <h1 className="text-2xl font-bold text-gray-900">{editMode ? 'Edit Candidate' : 'Candidates'}</h1>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
        {error && <div className="text-sm text-red-600 bg-red-50 p-2 rounded mb-4">{error}</div>}
        <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Full name</label>
            <input {...register('full_name')} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none" placeholder="Jane Doe" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input {...register('email')} type="email" className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Position ID</label>
            <input {...register('position_id')} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none" />
          </div>
          {!scoped && (
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Election ID</label>
              <input {...register('election_id')} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none" />
            </div>
          )}
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Manifesto</label>
            <input {...register('manifesto')} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none" />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Biography</label>
            <input {...register('biography')} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none" />
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700 md:col-span-1 md:mt-6">
            <input type="checkbox" {...register('is_approved')} /> Approved
          </label>
          <button type="submit" className="md:col-span-1 md:mt-6 px-4 py-2 bg-gray-900 hover:bg-gray-800 text-white text-sm font-medium rounded-lg transition">
            {editMode ? 'Save Candidate' : 'Add Candidate'}
          </button>
        </form>

        {!editMode && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left">
                  <th className="px-4 py-3 text-gray-500 font-medium">Name</th>
                  <th className="px-4 py-3 text-gray-500 font-medium">Email</th>
                  <th className="px-4 py-3 text-gray-500 font-medium">Position</th>
                  <th className="px-4 py-3 text-gray-500 font-medium">Approved</th>
                  <th className="px-4 py-3 text-gray-500 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-500">Loading...</td></tr>
                ) : candidates.length ? (
                  candidates.map((c) => (
                    <tr key={c.id} className="border-b border-gray-100 hover:bg-gray-50 transition">
                      <td className="px-4 py-3 text-gray-900 font-medium">{c.full_name}</td>
                      <td className="px-4 py-3 text-gray-600">{c.email}</td>
                      <td className="px-4 py-3 text-gray-600">{c.position_id}</td>
                      <td className="px-4 py-3">
                        <button onClick={() => toggleApproved(c)} className={`px-2 py-1 rounded text-xs font-medium ${c.is_approved ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                          {c.is_approved ? 'Approved' : 'Pending'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link to={`/candidates/${c.id}`} className="text-brand-600 hover:underline font-medium">Edit</Link>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-500">No candidates found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
