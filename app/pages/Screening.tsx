import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { api } from '../lib/api';
import { ArrowLeft } from 'lucide-react';

export default function Screening() {
  const [exercises, setExercises] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { register, handleSubmit, reset } = useForm<{
    title: string;
    description: string;
    starts_at: string;
    ends_at: string;
  }>();

  useEffect(() => {
    api.get('/screening').then((d: any) => {
      setExercises(d.exercises || []);
      setLoading(false);
    });
  }, []);

  const onSubmit = async (data: any) => {
    await api.post('/screening', data);
    reset();
    api.get('/screening').then((d: any) => setExercises(d.exercises || []));
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <Link to="/dashboard" className="text-brand-600 hover:underline text-sm font-medium flex items-center gap-1">
          <ArrowLeft size={16} /> Back
        </Link>
        <h1 className="text-2xl font-bold text-gray-900">Screening Centre</h1>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
        <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div className="md:col-span-3">
            <label className="block text-sm font-medium text-gray-700 mb-1">Screening title</label>
            <input {...register('title')} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none" placeholder="Graduate Teaching Assistant Screening" />
          </div>
          <div className="md:col-span-3">
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <input {...register('description')} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Starts at</label>
            <input {...register('starts_at')} type="datetime-local" className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Ends at</label>
            <input {...register('ends_at')} type="datetime-local" className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none" />
          </div>
          <button type="submit" className="md:col-span-1 px-4 py-2 bg-gray-900 hover:bg-gray-800 text-white text-sm font-medium rounded-lg transition">Create Exercise</button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left">
                <th className="px-4 py-3 text-gray-500 font-medium">Title</th>
                <th className="px-4 py-3 text-gray-500 font-medium">State</th>
                <th className="px-4 py-3 text-gray-500 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? <tr><td colSpan={3} className="px-4 py-8 text-center text-gray-500">Loading...</td></tr> : exercises.length ? exercises.map((e) => (
                <tr key={e.id} className="border-b border-gray-100 hover:bg-gray-50 transition">
                  <td className="px-4 py-3 text-gray-900 font-medium">{e.title}</td>
                  <td className="px-4 py-3"><span className="px-2 py-1 rounded text-xs font-medium bg-gray-100 text-gray-600">{e.state}</span></td>
                  <td className="px-4 py-3 text-right"><Link to={`/screening/${e.id}`} className="text-brand-600 hover:underline font-medium">Manage</Link></td>
                </tr>
              )) : <tr><td colSpan={3} className="px-4 py-8 text-center text-gray-500">No screening exercises found.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
