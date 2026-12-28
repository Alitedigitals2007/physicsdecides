import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { api } from '../lib/api';
import { Plus, Search } from 'lucide-react';

export default function Elections() {
  const [elections, setElections] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { register, handleSubmit, reset } = useForm<{
    name: string;
    type: string;
    session: string;
    description: string;
  }>();

  useEffect(() => {
    api.get('/elections').then((d: any) => {
      setElections(d.elections || []);
      setLoading(false);
    });
  }, []);

  const onSubmit = async (data: any) => {
    await api.post('/elections', data);
    reset();
    api.get('/elections').then((d: any) => setElections(d.elections || []));
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">Elections</h1>
        <Link to="/elections/new" className="inline-flex items-center gap-2 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg transition">
          <Plus size={18} /> Create Election
        </Link>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
        <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div className="col-span-2 md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Election name</label>
            <input {...register('name')} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none" placeholder="Physics Students' Association" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
            <input {...register('type')} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none" placeholder="Association" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Session</label>
            <input {...register('session')} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none" placeholder="2024-2025" />
          </div>
          <div className="col-span-2 md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <input {...register('description')} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none" />
          </div>
          <button type="submit" className="col-span-2 md:col-span-1 px-4 py-2 bg-gray-900 hover:bg-gray-800 text-white text-sm font-medium rounded-lg transition">
            Create
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left">
                <th className="px-4 py-3 text-gray-500 font-medium">Name</th>
                <th className="px-4 py-3 text-gray-500 font-medium">Type</th>
                <th className="px-4 py-3 text-gray-500 font-medium">Session</th>
                <th className="px-4 py-3 text-gray-500 font-medium">Status</th>
                <th className="px-4 py-3 text-gray-500 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-500">Loading...</td></tr>
              ) : elections.length ? (
                elections.map((e) => (
                  <tr key={e.id} className="border-b border-gray-100 hover:bg-gray-50 transition">
                    <td className="px-4 py-3 text-gray-900 font-medium">{e.name}</td>
                    <td className="px-4 py-3 text-gray-600">{e.type}</td>
                    <td className="px-4 py-3 text-gray-600">{e.session}</td>
                    <td className="px-4 py-3"><span className="px-2 py-1 rounded text-xs font-medium bg-gray-100 text-gray-600">{e.status}</span></td>
                    <td className="px-4 py-3 text-right">
                      <Link to={`/elections/${e.id}`} className="text-brand-600 hover:underline font-medium">Manage</Link>
                    </td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-500">No elections found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
