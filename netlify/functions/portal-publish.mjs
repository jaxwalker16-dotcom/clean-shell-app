import { getStore } from '@netlify/blobs';
import { publishHandler } from './_portal.mjs';
export default (req) => publishHandler(req, { store: getStore('portal'), env: process.env });
export const config = { path: '/api/portal-publish' };
