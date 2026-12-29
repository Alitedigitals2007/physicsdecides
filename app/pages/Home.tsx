import { Link } from 'react-router-dom';
import {
  ShieldCheck, Users, BarChart3, ClipboardList, Mail, Lock, ArrowRight, Globe,
  Star, Sparkles, CheckCircle2, KeyRound, Timer, Image as ImageIcon,
} from 'lucide-react';

const features = [
  {
    icon: ShieldCheck,
    title: 'Anonymous encrypted voting',
    body: 'Ballots are encrypted per election and decrypted only when the trustee threshold is reached.',
    tint: 'from-brand-500 to-indigo-600',
  },
  {
    icon: KeyRound,
    title: 'Trustee threshold shares',
    body: 'Shamir secret sharing splits each election key; no single trustee can decrypt alone.',
    tint: 'from-violet-500 to-fuchsia-600',
  },
  {
    icon: BarChart3,
    title: 'Certified, verifiable results',
    body: 'Publish tallies with a full audit trail and receipt verification for every voter.',
    tint: 'from-emerald-500 to-teal-600',
  },
  {
    icon: ClipboardList,
    title: 'Structured screening',
    body: 'Admins build criteria sheets; officers only score with clear explanations and max marks.',
    tint: 'from-amber-500 to-orange-600',
  },
  {
    icon: Timer,
    title: 'Timed election windows',
    body: 'Set exact start and end times and let the platform enforce the voting window automatically.',
    tint: 'from-sky-500 to-cyan-600',
  },
  {
    icon: Mail,
    title: 'Accreditation at scale',
    body: 'Bulk add voters, accredit by default, and send or resend voting links in a click.',
    tint: 'from-rose-500 to-pink-600',
  },
];

const steps = [
  { number: '01', title: 'Set up in minutes', body: 'Create an election, add positions, upload candidate photos from your phone, and set the timer.' },
  { number: '02', title: 'Accredit & send links', body: 'Bulk import voters, auto-accredit them, and send voting links individually or to everyone.' },
  { number: '03', title: 'Vote anonymously', body: 'Voters verify their link and cast encrypted ballots from any device.' },
  { number: '04', title: 'Decrypt & certify', body: 'Trustees submit key shares, decrypt the tally, and publish certified results.' },
];

export default function Home() {
  return (
    <div className="min-h-screen overflow-hidden bg-ink-50 text-ink-900">
      <section className="relative overflow-hidden bg-gradient-to-br from-brand-950 via-brand-900 to-ink-950 text-white">
        <div className="grid-glow pointer-events-none absolute inset-0 opacity-70" />
        <div className="pointer-events-none absolute -left-24 top-10 h-72 w-72 animate-float-slow rounded-full bg-brand-500/30 blur-3xl" />
        <div className="pointer-events-none absolute right-[-6rem] top-24 h-96 w-96 animate-float-slow rounded-full bg-accent-500/20 blur-3xl [animation-delay:-3s]" />
        <div className="pointer-events-none absolute bottom-[-8rem] left-1/3 h-80 w-80 rounded-full bg-violet-500/20 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 pb-20 pt-16 sm:px-6 sm:pb-28 sm:pt-24 lg:px-8 lg:pt-28">
          <div className="grid items-center gap-12 lg:grid-cols-[1.15fr_0.85fr]">
            <div className="animate-fade-up">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-brand-100 backdrop-blur">
                <Sparkles className="h-3.5 w-3.5 text-accent-400" />
                Physics Department Election &amp; Screening System
              </div>
              <h1 className="text-balance mt-6 font-display text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
                Trusted elections,{' '}
                <span className="bg-gradient-to-r from-sky-300 via-cyan-200 to-white bg-clip-text text-transparent">
                  beautifully simple
                </span>{' '}
                to run.
              </h1>
              <p className="mt-6 max-w-xl text-base leading-relaxed text-brand-100/90 sm:text-lg">
                Set up positions and candidates in minutes, send accredited voters secure links, enforce the voting
                window, and decrypt results with trustee key shares.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link to="/public" className="btn bg-white px-6 py-3.5 text-base text-brand-900 shadow-xl transition hover:-translate-y-0.5 hover:bg-brand-50">
                  <Globe className="h-5 w-5" /> View public elections
                </Link>
                <Link to="/login" className="btn border border-white/20 bg-white/10 px-6 py-3.5 text-base text-white backdrop-blur transition hover:-translate-y-0.5 hover:bg-white/20">
                  <Lock className="h-4 w-4" /> Sign in to manage
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
              <div className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-brand-100/80 sm:text-sm">
                <span className="flex items-center gap-1.5"><Star className="h-4 w-4 fill-amber-300 text-amber-300" /> End-to-end verifiable receipts</span>
                <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-emerald-300" /> Mobile-first setup</span>
                <span className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-sky-300" /> Role-based access</span>
              </div>
            </div>

            <div className="relative hidden animate-fade-up [animation-delay:120ms] lg:block">
              <div className="rounded-3xl border border-white/15 bg-white/10 p-5 shadow-2xl backdrop-blur-xl">
                <div className="flex items-center justify-between rounded-2xl bg-ink-950/50 px-4 py-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-brand-300">Live election</p>
                    <p className="mt-0.5 font-display text-base font-bold">Physics Students&apos; Association</p>
                  </div>
                  <span className="rounded-full bg-emerald-400/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 ring-1 ring-inset ring-emerald-400/30">
                    Voting open
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  {[
                    { label: 'Positions', value: '6', icon: ClipboardList },
                    { label: 'Candidates', value: '18', icon: ImageIcon },
                    { label: 'Accredited', value: '324', icon: Users },
                    { label: 'Ballots cast', value: '87%', icon: BarChart3 },
                  ].map((item) => (
                    <div key={item.label} className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
                      <item.icon className="h-4 w-4 text-accent-400" />
                      <p className="mt-2 font-display text-2xl font-bold">{item.value}</p>
                      <p className="text-[11px] text-brand-200/90">{item.label}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-4 space-y-2.5 rounded-2xl border border-white/10 bg-white/5 p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-brand-200">Voting window</span>
                    <span className="font-mono text-cyan-200">09:00 — 18:00</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full w-[72%] rounded-full bg-gradient-to-r from-sky-400 to-cyan-300" />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-brand-200/80">
                    <span>Trustee threshold 2 of 3</span>
                    <span className="flex items-center gap-1 text-emerald-300"><ShieldCheck className="h-3.5 w-3.5" /> Encrypted</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-ink-200 bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-600">Everything included</p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">Built for real departmental elections</h2>
            <p className="mt-3 text-ink-500">From nomination screening to certified results, every step has a clear, secure workflow.</p>
          </div>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature, index) => (
              <div
                key={feature.title}
                className="surface surface-hover group animate-fade-up p-6"
                style={{ animationDelay: `${index * 70}ms` }}
              >
                <div className={`flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br ${feature.tint} text-white shadow-lg transition group-hover:scale-110`}>
                  <feature.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-display text-base font-bold text-ink-900">{feature.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-500">{feature.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-600">How it works</p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">From setup to certification</h2>
          </div>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((step, index) => (
              <div key={step.number} className="surface relative overflow-hidden p-6">
                <span className="pointer-events-none absolute -right-2 -top-3 font-display text-6xl font-extrabold text-brand-50">
                  {step.number}
                </span>
                <div className="relative">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-600 text-xs font-bold text-white shadow-glow">
                    {index + 1}
                  </div>
                  <h3 className="mt-4 font-display text-base font-bold">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-500">{step.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="px-4 pb-16 sm:px-6 sm:pb-20 lg:px-8">
        <div className="animated-gradient relative mx-auto max-w-7xl overflow-hidden rounded-3xl bg-gradient-to-r from-brand-800 via-brand-600 to-indigo-700 p-8 text-white shadow-lift sm:p-12">
          <div className="grid-glow pointer-events-none absolute inset-0 opacity-40" />
          <div className="relative flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Ready to run your election?</h2>
              <p className="mt-2 max-w-xl text-brand-100">
                Sign in as a platform owner or election officer, or explore published elections and verify a ballot.
              </p>
            </div>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <Link to="/login" className="btn bg-white px-5 py-3 text-brand-800 hover:bg-brand-50">
                Sign in <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/public" className="btn border border-white/25 bg-white/10 px-5 py-3 text-white hover:bg-white/20">
                Public elections
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-ink-200 bg-white py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-sm text-ink-500 sm:px-6 md:flex-row lg:px-8">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-600 text-xs font-bold text-white">E</div>
            <span className="font-display font-bold text-ink-900">Electionary</span>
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
