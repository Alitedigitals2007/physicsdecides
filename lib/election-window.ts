export type VotingWindowState = 'not_scheduled' | 'upcoming' | 'open' | 'ended';

/** Lifecycle statuses that only occur after voting has closed. */
export const POST_ELECTION_STATUSES = ['tally', 'verification', 'certified', 'archived'] as const;

export function normalizeScheduleValue(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) {
    throw new Error('Invalid date/time value');
  }
  return date;
}

export function validateElectionSchedule(
  startsAtValue: unknown,
  endsAtValue: unknown
): { starts_at: Date | null; ends_at: Date | null } {
  const starts_at = normalizeScheduleValue(startsAtValue);
  const ends_at = normalizeScheduleValue(endsAtValue);
  if (starts_at && ends_at && ends_at.getTime() <= starts_at.getTime()) {
    throw new Error('End time must be after start time');
  }
  return { starts_at, ends_at };
}

export function getVotingWindowState(
  election: { starts_at?: Date | string | null; ends_at?: Date | string | null },
  now: Date = new Date()
): VotingWindowState {
  const starts = election.starts_at ? new Date(election.starts_at) : null;
  const ends = election.ends_at ? new Date(election.ends_at) : null;
  if (!starts && !ends) return 'not_scheduled';
  const t = now.getTime();
  if (starts && t < starts.getTime()) return 'upcoming';
  if (ends && t >= ends.getTime()) return 'ended';
  return 'open';
}

/**
 * True only once the election is over and results/analysis/reports may be
 * unlocked. Pre-election statuses stay locked even if old dates are set; an
 * active `voting` election unlocks when its scheduled end time has passed or
 * an admin moves it into a post-election status (e.g. tally via close voting).
 */
export function isElectionOver(
  election: {
    status?: string | null;
    starts_at?: Date | string | null;
    ends_at?: Date | string | null;
  },
  now: Date = new Date()
): boolean {
  const status = String(election.status || '');
  if ((POST_ELECTION_STATUSES as readonly string[]).includes(status)) return true;
  if (status === 'voting') return getVotingWindowState(election, now) === 'ended';
  return false;
}

export function votingWindowMessage(state: VotingWindowState, startsAt?: Date | string | null, endsAt?: Date | string | null): string | null {
  if (state === 'not_scheduled') return null;
  const fmt = (d: Date | string) =>
    new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  if (state === 'upcoming' && startsAt) return `Voting opens ${fmt(startsAt)}`;
  if (state === 'ended' && endsAt) return `Voting closed ${fmt(endsAt)}`;
  return null;
}
