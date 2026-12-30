import { Award, BarChart3, PieChart, UserCheck, Users, Vote } from 'lucide-react';

export interface ResultRow {
  id?: string;
  election_id: string;
  position_id?: string | null;
  candidate_id?: string | null;
  total_votes: number;
  percentage: string | number;
  state?: string;
}

export interface ResultStats {
  registeredVoters?: number;
  accreditedVoters?: number;
  ballotsCast?: number;
}

interface ElectionResultsProps {
  election: {
    id: string;
    name: string;
    type?: string | null;
    session?: string | null;
    status?: string | null;
  };
  positions: any[];
  candidates: any[];
  results: ResultRow[];
  stats?: ResultStats;
}

function initials(name: string) {
  return (
    String(name || '?')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || '?'
  );
}

function pctValue(value: unknown) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 0;
}

function pctLabel(value: unknown) {
  return `${Number(pctValue(value).toFixed(2))}%`;
}

function resultState(rows: ResultRow[]) {
  const states = new Set(rows.map((row) => String(row.state || '')));
  if (rows.length > 0 && [...states].every((state) => state === 'certified' || state === 'officially_declared')) {
    return {
      label: 'Certified result',
      tone: 'bg-emerald-300/95 text-emerald-950 ring-emerald-200/60',
    };
  }
  if (states.has('preliminary')) {
    return {
      label: 'Preliminary tally',
      tone: 'bg-amber-300/95 text-amber-950 ring-amber-200/60',
    };
  }
  return {
    label: 'Result available',
    tone: 'bg-white/20 text-white ring-white/30',
  };
}

export default function ElectionResults({
  election,
  positions,
  candidates,
  results,
  stats,
}: ElectionResultsProps) {
  const state = resultState(results);
  const turnout =
    stats?.ballotsCast !== undefined &&
    stats?.accreditedVoters !== undefined &&
    Number(stats.accreditedVoters) > 0
      ? `${((Number(stats.ballotsCast) / Number(stats.accreditedVoters)) * 100).toFixed(2)}%`
      : '—';
  const electionPositions = positions
    .filter((position) => position.election_id === election.id)
    .slice()
    .sort((a, b) => Number(a.display_order ?? 0) - Number(b.display_order ?? 0));

  const rowsByPosition = new Map<string, ResultRow[]>();
  for (const row of results) {
    if (!row.position_id) continue;
    const list = rowsByPosition.get(row.position_id) || [];
    list.push(row);
    rowsByPosition.set(row.position_id, list);
  }

  const orderedPositions = [
    ...electionPositions.filter((position) => rowsByPosition.has(position.id)),
    ...Array.from(rowsByPosition.keys())
      .filter((positionId) => !electionPositions.some((position) => position.id === positionId))
      .map((positionId) => ({
        id: positionId,
        name: positions.find((position) => position.id === positionId)?.name || 'Unknown position',
        seats: 1,
        description: null,
      })),
  ];

  const candidateById = new Map(candidates.map((candidate) => [candidate.id, candidate]));

  return (
    <section className="animate-fade-up overflow-hidden rounded-3xl border border-ink-200/70 bg-white shadow-soft">
      <div className="relative isolate overflow-hidden bg-gradient-to-br from-brand-800 via-brand-600 to-indigo-700 px-5 py-6 text-white sm:px-7 sm:py-7">
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-accent-400/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-48 w-48 rounded-full bg-sky-300/20 blur-3xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/70">
              <BarChart3 className="h-3.5 w-3.5" /> Election result
            </p>
            <h2 className="mt-2 break-words font-display text-2xl font-bold leading-tight sm:text-3xl">
              {election.name}
            </h2>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-medium">
              {election.type && (
                <span className="rounded-full bg-white/15 px-2.5 py-1 capitalize backdrop-blur">
                  {election.type}
                </span>
              )}
              {election.session && (
                <span className="rounded-full bg-white/15 px-2.5 py-1 backdrop-blur">
                  {election.session}
                </span>
              )}
              <span className="rounded-full bg-white/15 px-2.5 py-1 backdrop-blur">
                {orderedPositions.length} position{orderedPositions.length === 1 ? '' : 's'}
              </span>
            </div>
          </div>
          <span
            className={`inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold ring-1 ring-inset ${state.tone}`}
          >
            <Award className="h-3.5 w-3.5" /> {state.label}
          </span>
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-2 gap-3 border-b border-ink-100 bg-gradient-to-r from-brand-50/70 via-white to-emerald-50/50 p-4 sm:grid-cols-4 sm:p-5">
          <ResultStat
            icon={Users}
            label="Registered voters"
            value={stats.registeredVoters === undefined ? '—' : Number(stats.registeredVoters).toLocaleString()}
          />
          <ResultStat
            icon={UserCheck}
            label="Accredited voters"
            value={stats.accreditedVoters === undefined ? '—' : Number(stats.accreditedVoters).toLocaleString()}
            tone="emerald"
          />
          <ResultStat
            icon={Vote}
            label="Votes cast"
            value={stats.ballotsCast === undefined ? '—' : Number(stats.ballotsCast).toLocaleString()}
            tone="brand"
          />
          <ResultStat
            icon={PieChart}
            label="Turnout (accredited)"
            value={turnout}
            tone="amber"
          />
        </div>
      )}

      <div className="space-y-5 p-4 sm:p-6">
        {orderedPositions.map((position) => {
          const allPositionRows = rowsByPosition.get(position.id) || [];
          const positionRows = allPositionRows
            .filter((row) => Boolean(row.candidate_id))
            .slice()
            .sort((a, b) => {
              const voteDiff = Number(b.total_votes || 0) - Number(a.total_votes || 0);
              if (voteDiff !== 0) return voteDiff;
              const pctDiff = pctValue(b.percentage) - pctValue(a.percentage);
              if (pctDiff !== 0) return pctDiff;
              const aName = candidateById.get(a.candidate_id || '')?.full_name || '';
              const bName = candidateById.get(b.candidate_id || '')?.full_name || '';
              return aName.localeCompare(bName);
            });
          const storedUndecidedRows = allPositionRows.filter((row) => !row.candidate_id);
          let undecidedVotes = storedUndecidedRows.reduce(
            (sum, row) => sum + Number(row.total_votes || 0),
            0
          );
          if (
            !storedUndecidedRows.length &&
            stats?.ballotsCast !== undefined &&
            Number(position.max_selections ?? 1) <= 1
          ) {
            const candidateVotes = positionRows.reduce(
              (sum, row) => sum + Number(row.total_votes || 0),
              0
            );
            undecidedVotes = Math.max(0, Number(stats.ballotsCast) - candidateVotes);
          }

          const seats = Math.max(1, Number(position.seats) || 1);
          const positiveRows = positionRows.filter((row) => Number(row.total_votes || 0) > 0);
          const winnerIds = new Set<string>();
          let positionTie = false;
          if (positiveRows.length > 0) {
            const topVotes = Number(positiveRows[0].total_votes || 0);
            const topCount = positiveRows.filter(
              (row) => Number(row.total_votes || 0) === topVotes
            ).length;
            // Two or more candidates sharing the top vote count → tie, no winner declared
            if (topCount > 1) {
              positionTie = true;
            } else {
              const cutoffIndex = Math.min(seats, positiveRows.length) - 1;
              const cutoff = Number(positiveRows[cutoffIndex].total_votes || 0);
              const tiedAtCutoff = positiveRows.filter(
                (row) => Number(row.total_votes || 0) === cutoff
              ).length;
              // Tie at the cutoff boundary for multi-seat positions → no winner declared
              if (tiedAtCutoff > 1 && cutoffIndex + tiedAtCutoff > seats) {
                positionTie = true;
              } else {
                for (const row of positiveRows) {
                  if (Number(row.total_votes || 0) >= cutoff && row.candidate_id) {
                    winnerIds.add(row.candidate_id);
                  }
                }
              }
            }
          }
          const candidateCount = positionRows.length || candidates.filter((c) => c.position_id === position.id).length;

          return (
            <div key={position.id} className="rounded-2xl border border-ink-100 bg-ink-50/40 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-ink-100 pb-3">
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-bold text-ink-900">{position.name}</h3>
                  {position.description && (
                    <p className="mt-1 text-xs leading-relaxed text-ink-500">{position.description}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {positionTie && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                      <Award className="h-3 w-3" /> Tie — no winner
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                    Undecided: {undecidedVotes}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-ink-600 ring-1 ring-inset ring-ink-200">
                    <Users className="h-3 w-3" /> {candidateCount} candidate{candidateCount === 1 ? '' : 's'}
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-ink-600 ring-1 ring-inset ring-ink-200">
                    {seats} seat{seats === 1 ? '' : 's'}
                  </span>
                </div>
              </div>

              {positionRows.length ? (
                <div className="mt-3 space-y-2.5">
                  {positionRows.map((row, index) => {
                    const candidate = candidateById.get(row.candidate_id || '');
                    const name = candidate?.full_name || 'Unknown candidate';
                    const isWinner = Boolean(row.candidate_id && winnerIds.has(row.candidate_id));
                    const pct = pctValue(row.percentage);

                    return (
                      <div
                        key={row.id || `${row.candidate_id || 'candidate'}-${index}`}
                        className={`relative overflow-hidden rounded-2xl border p-3.5 transition sm:p-4 ${
                          isWinner
                            ? 'border-amber-300 bg-gradient-to-r from-amber-50 via-white to-white shadow-sm ring-1 ring-amber-200/70'
                            : 'border-ink-100 bg-white'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                              isWinner
                                ? 'bg-amber-400 text-amber-950 shadow-sm'
                                : 'bg-ink-100 text-ink-500'
                            }`}
                          >
                            {isWinner ? <Award className="h-4 w-4" /> : index + 1}
                          </span>

                          {candidate?.photo_url ? (
                            <img
                              src={candidate.photo_url}
                              alt={name}
                              className={`h-12 w-12 shrink-0 rounded-xl object-cover ring-2 ${
                                isWinner ? 'ring-amber-300' : 'ring-ink-100'
                              }`}
                            />
                          ) : (
                            <span
                              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl font-display text-sm font-bold ${
                                isWinner
                                  ? 'bg-amber-100 text-amber-800 ring-2 ring-amber-200'
                                  : 'bg-brand-50 text-brand-700 ring-2 ring-ink-100'
                              }`}
                            >
                              {initials(name)}
                            </span>
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              {isWinner && (
                                <span className="order-first inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-amber-950 shadow-sm">
                                  <Award className="h-3 w-3" /> Winner
                                </span>
                              )}
                              <p className="truncate text-sm font-semibold text-ink-900 sm:text-base">{name}</p>
                            </div>
                            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-ink-100">
                              <div
                                className={`h-full rounded-full ${
                                  isWinner
                                    ? 'bg-gradient-to-r from-amber-400 to-amber-500'
                                    : 'bg-brand-400'
                                }`}
                                style={{ width: `${pct > 0 ? Math.max(3, pct) : 0}%` }}
                              />
                            </div>
                          </div>

                          <div className="shrink-0 text-right">
                            <p className="font-display text-lg font-bold leading-none text-ink-900 sm:text-xl">
                              {Number(row.total_votes || 0)}
                            </p>
                            <p className="mt-1 text-[11px] font-medium text-ink-500">
                              vote{Number(row.total_votes) === 1 ? '' : 's'} • {pctLabel(row.percentage)}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-4 rounded-xl border border-dashed border-ink-200 bg-white/70 p-5 text-center text-sm text-ink-500">
                  No candidate votes recorded for this position yet.
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function ResultStat({
  icon: Icon,
  label,
  value,
  tone = 'ink',
}: {
  icon: typeof Users;
  label: string;
  value: string;
  tone?: 'ink' | 'emerald' | 'brand' | 'amber';
}) {
  const tones: Record<string, string> = {
    ink: 'bg-white text-ink-600 ring-ink-200',
    emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    brand: 'bg-brand-50 text-brand-700 ring-brand-200',
    amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  };
  return (
    <div className="rounded-2xl border border-ink-100 bg-white/90 p-3.5 shadow-sm">
      <div className="flex items-center gap-2">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${tones[tone]}`}>
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-ink-400">{label}</p>
          <p className="font-display text-xl font-bold leading-tight text-ink-900">{value}</p>
        </div>
      </div>
    </div>
  );
}
