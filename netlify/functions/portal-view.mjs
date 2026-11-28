import { getStore } from '@netlify/blobs';
import { viewHandler } from './_portal.mjs';
export default (req) => viewHandler(req, { store: getStore('portal'), env: process.env });
export const config = { path: '/api/portal-view' };
