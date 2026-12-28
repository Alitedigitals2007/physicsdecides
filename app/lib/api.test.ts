import { describe, it, expect, vi } from 'vitest';
import { api } from '../lib/api';

vi.mock('../lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    del: vi.fn(),
  },
}));

describe('api mock', () => {
  it('get returns data', async () => {
    vi.mocked(api.get).mockResolvedValue({ ok: true });
    const data = await api.get('/elections');
    expect(data.ok).toBe(true);
    expect(vi.mocked(api.get)).toHaveBeenCalledWith('/elections');
  });
});
