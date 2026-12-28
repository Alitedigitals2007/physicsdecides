import type { Req, Res } from '../server/lib/response';
import { dispatch } from '../server/router';

export default async function handler(req: Req, res: Res) {
  await dispatch(req, res);
}
