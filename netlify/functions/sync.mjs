import { getStore } from '@netlify/blobs';
import { syncHandler } from './_sync.mjs';
export default (req) => syncHandler(req, { store: getStore({ name: 'sync', consistency: 'strong' }), env: process.env });
export const config = { path: '/api/sync' };
