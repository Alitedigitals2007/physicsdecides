import { describe, expect, it } from 'vitest';
import {
  computeUndecidedByPosition,
  ensureUndecidedResultRows,
} from '../../server/lib/undecided';

describe('undecided vote resolution', () => {
  it('uses stored undecided rows as authoritative', () => {
    const map = computeUndecidedByPosition(
      [
        { position_id: 'p1', candidate_id: 'c1', total_votes: 5 },
        { position_id: 'p1', candidate_id: null, total_votes: 3 },
      ],
      [{ id: 'p1', max_selections: 2 }],
      10
    );
    expect(map.get('p1')).toBe(3);
  });

  it('derives undecided votes for legacy single-choice results', () => {
    const map = computeUndecidedByPosition(
      [
        { position_id: 'p1', candidate_id: 'c1', total_votes: 4 },
        { position_id: 'p1', candidate_id: 'c2', total_votes: 2 },
      ],
      [{ id: 'p1', max_selections: 1 }],
      10
    );
    expect(map.get('p1')).toBe(4);
  });

  it('adds synthetic undecided rows with matching certified state', () => {
    const rows = ensureUndecidedResultRows(
      'e1',
      [
        {
          position_id: 'p1',
          candidate_id: 'c1',
          total_votes: 7,
          percentage: '70.00',
          state: 'certified',
        },
      ],
      [{ id: 'p1', max_selections: 1 }],
      10
    );
    expect(rows).toHaveLength(2);
    const undecidedRow = rows[1] as Record<string, unknown>;
    expect(undecidedRow.candidate_id).toBeNull();
    expect(undecidedRow.position_id).toBe('p1');
    expect(undecidedRow.total_votes).toBe(3);
    expect(undecidedRow.percentage).toBe('30.00');
    expect(undecidedRow.state).toBe('certified');
  });

  it('does not duplicate stored undecided rows', () => {
    const rows = ensureUndecidedResultRows(
      'e1',
      [
        { position_id: 'p1', candidate_id: 'c1', total_votes: 6, state: 'preliminary' },
        { position_id: 'p1', candidate_id: null, total_votes: 2, state: 'preliminary' },
      ],
      [{ id: 'p1', max_selections: 1 }],
      8
    );
    expect(rows).toHaveLength(2);
  });
});
