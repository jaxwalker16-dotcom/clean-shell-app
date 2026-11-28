import { getStore } from '@netlify/blobs';
import { followupsSyncHandler } from './_portal.mjs';
export default (req) => followupsSyncHandler(req, { store: getStore('portal'), env: process.env });
export const config = { path: '/api/followups-sync' };
