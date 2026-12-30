import { describe, it, expect } from 'vitest';
import {
  normalizeScheduleValue,
  validateElectionSchedule,
  getVotingWindowState,
  isElectionOver,
  votingWindowMessage,
} from '../../lib/election-window';

describe('election window helpers', () => {
  it('normalizes empty values to null and parses valid dates', () => {
    expect(normalizeScheduleValue(null)).toBeNull();
    expect(normalizeScheduleValue('')).toBeNull();
    const date = normalizeScheduleValue('2026-05-01T10:00:00.000Z');
    expect(date?.toISOString()).toBe('2026-05-01T10:00:00.000Z');
  });

  it('rejects invalid dates', () => {
    expect(() => normalizeScheduleValue('not-a-date')).toThrow('Invalid date/time value');
  });

  it('validates that the end time is after the start time', () => {
    expect(validateElectionSchedule('2026-05-01T10:00:00Z', '2026-05-01T12:00:00Z')).toEqual({
      starts_at: new Date('2026-05-01T10:00:00Z'),
      ends_at: new Date('2026-05-01T12:00:00Z'),
    });
    expect(() => validateElectionSchedule('2026-05-01T12:00:00Z', '2026-05-01T12:00:00Z')).toThrow(
      'End time must be after start time'
    );
    expect(() => validateElectionSchedule('2026-05-01T12:00:00Z', '2026-05-01T10:00:00Z')).toThrow(
      'End time must be after start time'
    );
  });

  it('allows open-ended schedules', () => {
    expect(validateElectionSchedule(null, null)).toEqual({ starts_at: null, ends_at: null });
    expect(validateElectionSchedule('2026-05-01T10:00:00Z', null)).toEqual({
      starts_at: new Date('2026-05-01T10:00:00Z'),
      ends_at: null,
    });
    expect(validateElectionSchedule(null, '2026-05-01T10:00:00Z')).toEqual({
      starts_at: null,
      ends_at: new Date('2026-05-01T10:00:00Z'),
    });
  });

  it('reports voting window states correctly', () => {
    const now = new Date('2026-05-01T11:00:00Z');
    expect(getVotingWindowState({}, now)).toBe('not_scheduled');
    expect(getVotingWindowState({ starts_at: '2026-05-01T12:00:00Z' }, now)).toBe('upcoming');
    expect(getVotingWindowState({ starts_at: '2026-05-01T10:00:00Z', ends_at: '2026-05-01T12:00:00Z' }, now)).toBe('open');
    expect(getVotingWindowState({ ends_at: '2026-05-01T10:00:00Z' }, now)).toBe('ended');
    expect(getVotingWindowState({ starts_at: '2026-05-01T10:00:00Z', ends_at: '2026-05-01T11:00:00Z' }, now)).toBe('ended');
  });

  it('locks results until the election is over', () => {
    const now = new Date('2026-05-01T11:00:00Z');
    const window = { starts_at: '2026-05-01T10:00:00Z', ends_at: '2026-05-01T12:00:00Z' };
    expect(isElectionOver({ status: 'draft', ...window }, now)).toBe(false);
    expect(isElectionOver({ status: 'campaign', ...window }, now)).toBe(false);
    expect(isElectionOver({ status: 'accreditation', ...window }, now)).toBe(false);
    expect(isElectionOver({ status: 'voting', ...window }, now)).toBe(false);
    expect(isElectionOver({ status: 'voting', ...window }, new Date('2026-05-01T12:00:00Z'))).toBe(true);
    expect(isElectionOver({ status: 'voting', starts_at: '2026-05-01T10:00:00Z', ends_at: null }, now)).toBe(false);
    expect(isElectionOver({ status: 'draft', ends_at: '2026-05-01T09:00:00Z' }, now)).toBe(false);
    for (const status of ['tally', 'verification', 'certified', 'archived']) {
      expect(isElectionOver({ status }, now)).toBe(true);
    }
  });

  it('builds user-facing messages only for scheduled boundaries', () => {
    const start = '2026-05-01T12:00:00Z';
    const end = '2026-05-01T10:00:00Z';
    expect(votingWindowMessage('open', start, end)).toBeNull();
    expect(votingWindowMessage('not_scheduled', start, end)).toBeNull();
    expect(votingWindowMessage('upcoming', start, end)).toMatch(/^Voting opens /);
    expect(votingWindowMessage('ended', start, end)).toMatch(/^Voting closed /);
  });
});
