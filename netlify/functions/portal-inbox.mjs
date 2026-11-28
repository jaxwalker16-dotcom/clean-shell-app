import { getStore } from '@netlify/blobs';
import { inboxHandler } from './_portal.mjs';
export default (req) => inboxHandler(req, { store: getStore('portal'), env: process.env });
export const config = { path: '/api/portal-inbox' };
