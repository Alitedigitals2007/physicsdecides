import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { api } from '../lib/api';
import { ArrowLeft } from 'lucide-react';

export default function ElectionNew() {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const { register, handleSubmit } = useForm<{
    name: string;
    type: string;
    session: string;
    description: string;
    voting_method: string;
  }>();

  const onSubmit = async (data: any) => {
    setError('');
    try {
      const res: any = await api.post('/elections', data);
      navigate(`/elections/${res.election.id}`);
    } catch (err: any) {
      setError(err.data?.error || 'Could not create election');
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <Link to="/elections" className="text-brand-600 hover:underline text-sm font-medium flex items-center gap-1">
        <ArrowLeft size={16} /> Back to elections
      </Link>
      <h1 className="text-2xl font-bold text-gray-900">Create Election</h1>
      <form onSubmit={handleSubmit(onSubmit)} className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm space-y-4">
        {error && <div className="text-sm text-red-600 bg-red-50 p-2 rounded">{error}</div>}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Election name</label>
          <input {...register('name', { required: true })} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500" />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
            <input {...register('type', { required: true })} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Session</label>
            <input {...register('session', { required: true })} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Voting method</label>
          <select {...register('voting_method')} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500">
            <option value="first_past_the_post">First Past The Post</option>
            <option value="approval">Approval</option>
            <option value="ranked_choice">Ranked Choice</option>
            <option value="single_transferable_vote">Single Transferable Vote</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
          <textarea {...register('description')} rows={3} className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-brand-500" />
        </div>
        <button type="submit" className="px-5 py-2 bg-brand-600 hover:bg-brand-700 text-white font-medium rounded-lg">Create Election</button>
      </form>
    </div>
  );
}
