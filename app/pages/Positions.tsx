import { useState, useEffect, useCallback } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { api } from '../lib/api';
import { ArrowLeft } from 'lucide-react';

export default function Positions() {
  const { id } = useParams();
  const location = useLocation();
  const scoped = location.pathname.startsWith('/elections/');
  const editMode = location.pathname.startsWith('/positions/');
  const electionId = scoped ? id : undefined;

  const [positions, setPositions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { register, handleSubmit, reset } = useForm<{
    name: string;
    description: string;
    seats: string;
    election_id: string;
  }>({ defaultValues: electionId ? { election_id: electionId, seats: '1' } : { seats: '1' } });

  const load = useCallback(() => {
    if (editMode) return;
    api
      .get(`/positions${electionId ? `?election_id=${electionId}` : ''}`)
      .then((d: any) => {
        setPositions(d.positions || []);
        setLoading(false);
      })
      .catch((err: any) => {
        setError(err.data?.error || 'Could not load positions');
        setLoading(false);
      });
  }, [electionId, editMode]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (editMode && id) {
      api
        .get(`/positions?id=${id}`)
        .then((d: any) => {
          setPositions(d.position ? [d.position] : []);
          reset(d.position || {});
          setLoading(false);
        })
        .catch((err: any) => {
          setError(err.data?.error || 'Position not found');
          setLoading(false);
        });
    }
  }, [editMode, id, reset]);

  const onSubmit = async (data: any) => {
    setError('');
    try {
      const payload = { ...data, seats: Number(data.seats || 1), election_id: data.election_id || electionId };
      if (editMode && id) {
        await api.patch(`/positions?id=${id}`, payload);
      } else {
        await api.post('/positions', payload);
        reset(electionId ? { election_id: electionId, seats: '1' } : { seats: '1' });
      }
      load();
    } catch (err: any) {
      setError(err.data?.error || 'Could not save position');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <Link to={scoped ? `/elections/${electionId}` : '/dashboard'} className="text-brand-600 hover:underline text-sm font-medium flex items-center gap-1">
          <ArrowLeft size={16} /> Back
        </Link>
        <h1 className="text-2xl font-bold text-gray-900">{editMode ? 'Edit Position' : 'Positions'}</h1>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
        {error && <div className="text-sm text-red-600 bg-red-50 p-2 rounded mb-4">{error}</div>}
        <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Position name</label>
            <input {...register('name')} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none" placeholder="Class Representative" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Seats</label>
            <input {...register('seats')} type="number" min="1" className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none" />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <input {...register('description')} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none" />
          </div>
          {!scoped && (
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Election ID</label>
              <input {...register('election_id')} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none" placeholder="election id" />
            </div>
          )}
          <button type="submit" className="md:col-span-1 md:mt-6 px-4 py-2 bg-gray-900 hover:bg-gray-800 text-white text-sm font-medium rounded-lg transition">
            {editMode ? 'Save Position' : 'Add Position'}
          </button>
        </form>

        {!editMode && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left">
                  <th className="px-4 py-3 text-gray-500 font-medium">Name</th>
                  <th className="px-4 py-3 text-gray-500 font-medium">Seats</th>
                  <th className="px-4 py-3 text-gray-500 font-medium">Election</th>
                  <th className="px-4 py-3 text-gray-500 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-gray-500">Loading...</td></tr>
                ) : positions.length ? (
                  positions.map((p) => (
                    <tr key={p.id} className="border-b border-gray-100 hover:bg-gray-50 transition">
                      <td className="px-4 py-3 text-gray-900 font-medium">{p.name}</td>
                      <td className="px-4 py-3 text-gray-600">{p.seats}</td>
                      <td className="px-4 py-3 text-gray-600">{p.election_id}</td>
                      <td className="px-4 py-3 text-right">
                        <Link to={`/positions/${p.id}`} className="text-brand-600 hover:underline font-medium">Edit</Link>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-gray-500">No positions found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
