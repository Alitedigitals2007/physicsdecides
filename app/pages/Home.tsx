import { Link } from 'react-router-dom';
import {
  ShieldCheck, Users, Vote, BarChart3, ClipboardList, FileText, Mail, Archive,
  ArrowRight, Globe, Lock, Star, Rocket,
} from 'lucide-react';

const features = [
  {
    icon: ShieldCheck,
    title: 'Secure anonymous voting',
    body: 'Ballots are encrypted per election and decrypted only when the trustee threshold is reached.',
  },
  {
    icon: Users,
    title: 'Trustee threshold decryption',
    body: 'Shamir secret sharing splits election keys across trustees; no single trustee can decrypt alone.',
  },
  {
    icon: BarChart3,
    title: 'Certified results',
    body: 'Publish preliminary and certified tallies with full audit trails and receipt verification.',
  },
  {
    icon: ClipboardList,
    title: 'Screening & assessment',
    body: 'Run applicant screening exercises with configurable fields, assessments, and officer scoring.',
  },
  {
    icon: Lock,
    title: 'Role-based access',
    body: 'Platform owners, election officers, and screening officers each see only what they need.',
  },
  {
    icon: Mail,
    title: 'Email & notifications',
    body: 'Magic links, invitations, accreditation credentials, complaints, appeals, and archive alerts.',
  },
];

const steps = [
  { number: '01', title: 'Create election', body: 'Set positions, candidates, voters, and voting windows.' },
  { number: '02', body: 'Voters cast secure anonymous ballots using accreditation credentials.', title: 'Cast ballots' },
  { number: '03', body: 'Trustees submit key shares to decrypt and certify the final tally.', title: 'Decertify & certify' },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <section className="bg-gradient-to-b from-brand-900 via-brand-800 to-brand-900 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 lg:py-32 relative overflow-hidden">
          <div className="absolute inset-0 opacity-10 bg-[url('https://www.svgbackgrounds.com/assets/patterns/physics.svg')] pointer-events-none" />
          <div className="relative z-10 max-w-2xl">
            <div className="flex items-center gap-2 mb-6">
              <div className="w-10 h-10 bg-brand-500 rounded-xl flex items-center justify-center text-white font-bold">E</div>
              <span className="text-sm font-semibold tracking-wide uppercase text-brand-200">Electionary</span>
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-tight mb-6">
              Run trusted department elections
            </h1>
            <p className="text-lg sm:text-xl text-brand-100 mb-8 max-w-xl leading-relaxed">
              Secure anonymous voting, trustee threshold decryption, certified results, and screening management for the Physics Department.
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              <Link to="/public" className="flex-1 bg-white text-brand-900 px-6 py-4 rounded-xl font-semibold text-lg hover:bg-brand-50 transition shadow-lg">
                View public elections
              </Link>
              <Link to="/login" className="flex-1 border border-brand-200 text-brand-100 px-6 py-4 rounded-xl font-semibold text-lg hover:bg-brand-800/50 transition">
                Sign in
              </Link>
            </div>
            <div className="mt-10 flex items-center gap-4 text-sm text-brand-200 font-medium">
              <div className="flex items-center gap-1">
                <Star className="w-4 h-4 fill-yellow-400" />
                <span>End-to-end verifiable receipts</span>
              </div>
              <span className="w-px h-4 bg-brand-700 mx-2" />
              <div className="flex items-center gap-1">
                <Lock className="w-4 h-4" />
                <span>X25519 ECIES ballot encryption</span>
              </div>
              <span className="w-px h-4 bg-brand-700 mx-2" />
              <div className="flex items-center gap-1">
                <ShieldCheck className="w-4 h-4" />
                <span>Shamir (t,n) trustee shares</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16 border-y border-gray-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold tracking-tight mb-4">Everything an election needs</h2>
            <p className="text-gray-600 max-w-2xl mx-auto">Encrypted ballots, officer invitations, screening archives, complaints, appeals, and exports.</p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {features.map((f, i) => (
              <div key={i} className="p-6 rounded-2xl border border-gray-200 bg-gray-50 hover:shadow-md transition">
                <div className="w-10 h-10 rounded-xl bg-brand-100 text-brand-600 flex items-center justify-center mb-4">
                  <f.icon size={20} />
                </div>
                <h3 className="font-bold text-gray-900 mb-2">{f.title}</h3>
                <p className="text-sm text-gray-600 leading-relaxed">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold tracking-tight mb-4">How it works</h2>
            <p className="text-gray-600 max-w-xl mx-auto">Create, vote, verify, certify — in four steps.</p>
          </div>
          <div className="grid md:grid-cols-3 gap-8">
            {steps.map((s, i) => (
              <div key={i} className="text-center">
                <div className="w-10 h-10 rounded-full bg-brand-600 text-white flex items-center justify-center mx-auto mb-4 font-bold">
                  {s.number}
                </div>
                <h3 className="font-bold text-gray-900 mb-2">{s.title}</h3>
                <p className="text-sm text-gray-600 leading-relaxed">{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 border-t border-gray-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div>
            <h2 className="text-2xl font-bold tracking-tight mb-2">Ready to run your election?</h2>
            <p className="text-gray-600">Sign in as platform owner or view published public elections.</p>
          </div>
          <div className="flex gap-3">
            <Link to="/login" className="bg-brand-900 text-white px-6 py-3 rounded-xl font-semibold hover:bg-brand-800 transition">
              Sign in
            </Link>
            <Link to="/public" className="border border-gray-200 text-gray-700 px-6 py-3 rounded-xl font-semibold hover:bg-gray-50 transition">
              View public elections
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-gray-200 bg-white py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row justify-between items-center gap-4 text-sm text-gray-500">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 bg-brand-600 rounded flex items-center justify-center text-white text-xs font-bold">E</div>
            <span className="font-semibold text-gray-900">Electionary</span>
          </div>
          <p>Physics Department Election &amp; Screening System</p>
          <div className="flex items-center gap-4">
            <Link to="/login" className="hover:text-brand-600">Sign in</Link>
            <Link to="/public" className="hover:text-brand-600">Public elections</Link>
            <Link to="/verify" className="hover:text-brand-600">Verify a ballot</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
