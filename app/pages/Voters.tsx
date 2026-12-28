import { useState, useEffect, useCallback } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { api } from '../lib/api';
import { ArrowLeft, Mail } from 'lucide-react';

export default function Voters() {
  const { id } = useParams();
  const location = useLocation();
  const scoped = location.pathname.startsWith('/elections/');
  const editMode = location.pathname.startsWith('/voters/');
  const electionId = scoped ? id : undefined;

  const [voters, setVoters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const { register, handleSubmit, reset } = useForm<{
    full_name: string;
    email: string;
    departmental_identifier: string;
    election_id: string;
  }>({ defaultValues: electionId ? { election_id: electionId } : undefined });

  const load = useCallback(() => {
    if (editMode) return;
    api
      .get(`/voters${electionId ? `?election_id=${electionId}` : ''}`)
      .then((d: any) => {
        setVoters(d.voters || []);
        setLoading(false);
      })
      .catch((err: any) => {
        setError(err.data?.error || 'Could not load voters');
        setLoading(false);
      });
  }, [electionId, editMode]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (editMode && id) {
      api
        .get(`/voters?id=${id}`)
        .then((d: any) => {
          setVoters(d.voter ? [d.voter] : []);
          reset(d.voter || {});
          setLoading(false);
        })
        .catch((err: any) => {
          setError(err.data?.error || 'Voter not found');
          setLoading(false);
        });
    }
  }, [editMode, id, reset]);

  const onSubmit = async (data: any) => {
    setError('');
    try {
      if (editMode && id) {
        await api.patch(`/voters?id=${id}`, data);
      } else {
        await api.post('/voters', { ...data, election_id: data.election_id || electionId });
        reset(electionId ? { election_id: electionId } : undefined);
      }
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not save voter');
    }
  };

  const issue = async (voter: any) => {
    setError('');
    setMessage('');
    try {
      const res: any = await api.post('/accreditation', {
        action: 'issue',
        voter_id: voter.id,
        election_id: voter.election_id,
      });
      setMessage(res.emailSent ? `Accreditation email sent to ${voter.email}` : `Accreditation link: ${res.link}`);
    } catch (err: any) {
      setError(err.data?.error || 'Could not issue accreditation');
    }
  };

  const issueAll = async () => {
    if (!electionId) return;
    setError('');
    setMessage('');
    try {
      const res: any = await api.post('/accreditation', { action: 'issue_bulk', election_id: electionId });
      setMessage(`Issued ${res.issuedCount} accreditation credentials.`);
    } catch (err: any) {
      setError(err.data?.error || 'Could not issue bulk accreditation');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <Link to={scoped ? `/elections/${electionId}` : '/dashboard'} className="text-brand-600 hover:underline text-sm font-medium flex items-center gap-1">
          <ArrowLeft size={16} /> Back
        </Link>
        <h1 className="text-2xl font-bold text-gray-900">{editMode ? 'Edit Voter' : 'Voters'}</h1>
      </div>

      {message && <div className="text-sm text-green-700 bg-green-50 border border-green-200 p-3 rounded-lg break-all">{message}</div>}
      {error && <div className="text-sm text-red-600 bg-red-50 border border-red-200 p-3 rounded-lg">{error}</div>}

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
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
            <label className="block text-sm font-medium text-gray-700 mb-1">Departmental identifier</label>
            <input {...register('departmental_identifier')} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none" placeholder="PHYS-2024-001" />
          </div>
          {!scoped && (
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Election ID</label>
              <input {...register('election_id')} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none" />
            </div>
          )}
          <button type="submit" className="md:col-span-1 md:mt-6 px-4 py-2 bg-gray-900 hover:bg-gray-800 text-white text-sm font-medium rounded-lg transition">
            {editMode ? 'Save Voter' : 'Add Voter'}
          </button>
        </form>

        {!editMode && (
          <>
            {electionId && (
              <div className="flex justify-end mb-3">
                <button onClick={issueAll} className="px-3 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg">
                  Issue accreditation to all
                </button>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-left">
                    <th className="px-4 py-3 text-gray-500 font-medium">Name</th>
                    <th className="px-4 py-3 text-gray-500 font-medium">Email</th>
                    <th className="px-4 py-3 text-gray-500 font-medium">Identifier</th>
                    <th className="px-4 py-3 text-gray-500 font-medium">Accredited</th>
                    <th className="px-4 py-3 text-gray-500 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-500">Loading...</td></tr>
                  ) : voters.length ? (
                    voters.map((v) => (
                      <tr key={v.id} className="border-b border-gray-100 hover:bg-gray-50 transition">
                        <td className="px-4 py-3 text-gray-900 font-medium">{v.full_name}</td>
                        <td className="px-4 py-3 text-gray-600">{v.email}</td>
                        <td className="px-4 py-3 text-gray-600">{v.departmental_identifier}</td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-1 rounded text-xs font-medium ${v.is_accredited ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                            {v.is_accredited ? 'Yes' : 'No'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right space-x-2">
                          {v.election_id && !v.is_accredited && (
                            <button onClick={() => issue(v)} className="text-brand-600 hover:underline font-medium inline-flex items-center gap-1">
                              <Mail size={14} /> Accredit
                            </button>
                          )}
                          <Link to={`/voters/${v.id}`} className="text-brand-600 hover:underline font-medium">Edit</Link>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-500">No voters found.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
