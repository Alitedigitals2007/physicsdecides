export interface PositionLike {
  id: string;
  max_selections?: number | null;
  seats?: number | null;
}

export interface ResultRowLike {
  id?: string;
  election_id?: string;
  position_id?: string | null;
  candidate_id?: string | null;
  total_votes?: number | string | null;
  percentage?: string | number | null;
  state?: string | null;
  [key: string]: unknown;
}

function toVotes(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Resolve the undecided (abstain/blank) vote count for each position.
 *
 * Fresh decryptions persist an undecided row per position (candidate_id = null),
 * which is authoritative and works for multi-seat positions too. Results that
 * were decrypted before undecided rows were stored are backfilled for
 * single-choice positions: every ballot contributes at most one candidate
 * vote, so undecided = ballots cast - total candidate votes for the position.
 */
export function computeUndecidedByPosition(
  rows: ResultRowLike[],
  positions: PositionLike[],
  ballotsCast: number
): Map<string, number> {
  const stored = new Map<string, number>();
  const candidateVotes = new Map<string, number>();
  for (const row of rows) {
    if (!row.position_id) continue;
    const votes = toVotes(row.total_votes);
    if (row.candidate_id) {
      candidateVotes.set(row.position_id, (candidateVotes.get(row.position_id) ?? 0) + votes);
    } else {
      stored.set(row.position_id, (stored.get(row.position_id) ?? 0) + votes);
    }
  }

  const out = new Map<string, number>();
  const safeBallots = Math.max(0, toVotes(ballotsCast));
  for (const position of positions) {
    if (stored.has(position.id)) {
      out.set(position.id, stored.get(position.id) ?? 0);
      continue;
    }
    if (Number(position.max_selections ?? 1) <= 1) {
      const castForPosition = candidateVotes.get(position.id) ?? 0;
      out.set(position.id, Math.max(0, safeBallots - castForPosition));
    }
  }
  return out;
}

function inferResultState(rows: ResultRowLike[]): string {
  const states = rows.map((row) => String(row.state ?? '')).filter(Boolean);
  if (!states.length) return 'preliminary';
  if (states.every((state) => state === 'certified' || state === 'officially_declared')) {
    return states[0];
  }
  if (states.includes('preliminary')) return 'preliminary';
  return states[0];
}

/**
 * Return result rows with undecided rows guaranteed for positions where a
 * count can be resolved (stored undecided row, or legacy single-choice
 * backfill). Used by admin/public results endpoints so older decrypted
 * elections show undecided votes too.
 */
export function ensureUndecidedResultRows<T extends ResultRowLike>(
  electionId: string,
  rows: T[],
  positions: PositionLike[],
  ballotsCast: number
): Array<T | Record<string, unknown>> {
  const undecidedByPosition = computeUndecidedByPosition(rows, positions, ballotsCast);
  const storedUndecidedPositions = new Set(
    rows.filter((row) => row.position_id && !row.candidate_id).map((row) => row.position_id as string)
  );
  const candidateRowsByPosition = new Map<string, T[]>();
  for (const row of rows) {
    if (!row.position_id || !row.candidate_id) continue;
    const list = candidateRowsByPosition.get(row.position_id) ?? [];
    list.push(row);
    candidateRowsByPosition.set(row.position_id, list);
  }

  const synthetic: Record<string, unknown>[] = [];
  for (const position of positions) {
    if (storedUndecidedPositions.has(position.id)) continue;
    const undecided = undecidedByPosition.get(position.id);
    if (undecided === undefined) continue;
    const candidateRows = candidateRowsByPosition.get(position.id) ?? [];
    const ballots = Math.max(0, toVotes(ballotsCast));
    synthetic.push({
      id: `derived-undecided-${position.id}`,
      election_id: electionId,
      position_id: position.id,
      candidate_id: null,
      total_votes: undecided,
      percentage: ballots > 0 ? ((undecided / ballots) * 100).toFixed(2) : '0.00',
      state: inferResultState(candidateRows),
      derived: true,
    });
  }
  return synthetic.length ? [...rows, ...synthetic] : rows;
}
