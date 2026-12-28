import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { ShieldCheck, CheckCircle2, AlertCircle } from 'lucide-react';

export default function Accreditation() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const [verified, setVerified] = useState(false);
  const [credential, setCredential] = useState<any>(null);
  const [anon, setAnon] = useState<{ electionId: string; credential: string } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    api
      .get(`/accreditation?token=${encodeURIComponent(token)}`)
      .then((data: any) => {
        if (data.valid) {
          setCredential({ voter: data.voter, election: data.election, credentialId: data.credentialId });
          setVerified(true);
        } else {
          setError(data.error || 'Invalid credential');
        }
      })
      .catch((err: any) => setError(err.data?.error || err.message || 'Verification failed'))
      .finally(() => setLoading(false));
  }, [token]);

  const useCredential = async () => {
    setLoading(true);
    setError('');
    try {
      const res: any = await api.post('/accreditation', { action: 'use', credentialId: credential.credentialId });
      setAnon({ electionId: res.electionId, credential: res.anonymousCredential });
    } catch (err: any) {
      setError(err.data?.error || err.message || 'Could not accredit');
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center bg-gray-100">
        <div className="text-center">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-gray-900">Invalid accreditation link</h2>
          <p className="text-gray-600">No accreditation token was provided.</p>
          <Link to="/public" className="mt-4 inline-block text-brand-600 hover:underline font-medium">Public elections</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center bg-gray-100">
      <div className="w-full max-w-md bg-white p-8 rounded-xl shadow border border-gray-200">
        {anon ? (
          <>
            <div className="text-center">
              <CheckCircle2 className="w-12 h-12 text-green-600 mx-auto mb-4" />
              <h2 className="text-xl font-bold text-gray-900">Accreditation complete</h2>
              <p className="text-gray-600 text-sm mt-2">
                Your eligibility has been verified. You now have a one-time anonymous voting credential.
              </p>
            </div>
            <Link
              to={`/vote?election_id=${anon.electionId}&credential=${encodeURIComponent(anon.credential)}`}
              className="mt-6 block text-center w-full py-3 bg-brand-600 hover:bg-brand-700 text-white font-medium rounded-lg transition"
            >
              Continue to ballot
            </Link>
          </>
        ) : loading ? (
          <p className="text-center text-gray-600">Checking accreditation...</p>
        ) : error ? (
          <>
            <div className="text-center">
              <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
              <h2 className="text-xl font-bold text-gray-900">Accreditation failed</h2>
              <p className="text-gray-600 text-sm mt-2">{error}</p>
            </div>
            <div className="mt-8 text-center">
              <Link to="/public" className="text-brand-600 hover:underline font-medium">Public elections</Link>
            </div>
          </>
        ) : verified && credential ? (
          <>
            <div className="text-center mb-6">
              <ShieldCheck className="w-12 h-12 text-brand-600 mx-auto mb-4" />
              <h2 className="text-xl font-bold text-gray-900">Verify your accreditation</h2>
              <p className="text-gray-600 text-sm">Election: <span className="font-medium">{credential.election?.name}</span></p>
            </div>
            <p className="text-sm text-gray-600 mb-6">
              Click below to verify your eligibility and access the ballot for <strong>{credential.voter?.full_name}</strong>.
            </p>
            <button
              onClick={useCredential}
              disabled={loading}
              className="w-full py-3 bg-brand-600 hover:bg-brand-700 text-white font-medium rounded-lg transition disabled:opacity-70"
            >
              Verify &amp; Access Ballot
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}
