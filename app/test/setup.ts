import { vi, afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

vi.mock('../lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    del: vi.fn(),
  },
}));

afterEach(() => {
  cleanup();
});
