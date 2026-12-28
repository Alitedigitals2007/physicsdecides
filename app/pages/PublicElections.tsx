import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { Globe } from 'lucide-react';

export default function PublicElections() {
  const [elections, setElections] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/public').then((d: any) => setElections(d.elections || [])).finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Globe size={22} className="text-brand-600" />
        <h1 className="text-2xl font-bold text-gray-900">Public Elections</h1>
      </div>
      {loading ? (
        <p className="text-gray-500">Loading...</p>
      ) : elections.length ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {elections.map((e) => (
            <Link key={e.id} to={`/public/${e.id}`} className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm hover:shadow transition">
              <h2 className="font-semibold text-gray-900">{e.name}</h2>
              <p className="text-sm text-gray-600">{e.type} • {e.session}</p>
              <p className="text-sm text-gray-500 mt-2">{e.description}</p>
              <span className="mt-3 inline-block px-2 py-1 bg-brand-100 text-brand-700 text-xs font-medium rounded">{e.status}</span>
            </Link>
          ))}
        </div>
      ) : (
        <p className="text-gray-500">No public elections are published yet.</p>
      )}
    </div>
  );
}
