import { getStore } from '@netlify/blobs';
import { actionHandler } from './_portal.mjs';
export default (req) => actionHandler(req, { store: getStore('portal'), env: process.env });
export const config = { path: '/api/portal-action' };
