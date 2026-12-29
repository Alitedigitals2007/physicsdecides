import { getVotingWindowState, type VotingWindowState } from '../../lib/election-window';

export { getVotingWindowState };
export type { VotingWindowState };

export function pad2(n: number) {
  return String(n).padStart(2, '0');
}

export function toDateTimeLocalValue(value?: string | Date | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function localInputToIso(value?: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function formatDateTime(value?: string | Date | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateRange(start?: string | Date | null, end?: string | Date | null): string {
  if (!start && !end) return 'No voting window set';
  if (start && !end) return `From ${formatDateTime(start)}`;
  if (!start && end) return `Until ${formatDateTime(end)}`;
  return `${formatDateTime(start)} — ${formatDateTime(end)}`;
}

export function formatCountdown(target?: string | Date | null, now: Date = new Date()): string {
  if (!target) return '';
  const diff = new Date(target).getTime() - now.getTime();
  const abs = Math.abs(diff);
  const days = Math.floor(abs / 86_400_000);
  const hours = Math.floor((abs % 86_400_000) / 3_600_000);
  const minutes = Math.floor((abs % 3_600_000) / 60_000);
  const seconds = Math.floor((abs % 60_000) / 1000);
  if (days > 0) return `${days}d ${pad2(hours)}h ${pad2(minutes)}m`;
  if (hours > 0) return `${pad2(hours)}h ${pad2(minutes)}m ${pad2(seconds)}s`;
  return `${pad2(minutes)}m ${pad2(seconds)}s`;
}

export function describeElectionTimer(
  election: { starts_at?: string | Date | null; ends_at?: string | Date | null },
  now: Date = new Date()
): { state: VotingWindowState; label: string; countdown: string; detail: string } {
  const state = getVotingWindowState(election, now);
  const detail = formatDateRange(election.starts_at, election.ends_at);
  if (state === 'not_scheduled') {
    return { state, label: 'No voting window', countdown: '', detail };
  }
  if (state === 'upcoming') {
    return {
      state,
      label: 'Opens in',
      countdown: formatCountdown(election.starts_at, now),
      detail,
    };
  }
  if (state === 'ended') {
    return { state, label: 'Voting window ended', countdown: '', detail };
  }
  return {
    state,
    label: 'Closes in',
    countdown: election.ends_at ? formatCountdown(election.ends_at, now) : 'Open',
    detail,
  };
}
