import type { Req, Res } from '../lib/response';
import { json } from '../lib/response';
import { syncElectionLifecycle } from '../../lib/lifecycle';

export default async function handler(req: Req, res: Res) {
  if (req.method !== 'GET') {
    return json(res, 405, { error: 'Method not allowed' });
  }
  try {
    await syncElectionLifecycle();
    return json(res, 200, { ok: true });
  } catch (error: any) {
    return json(res, 500, { error: error?.message ?? 'Lifecycle sync failed' });
  }
}
