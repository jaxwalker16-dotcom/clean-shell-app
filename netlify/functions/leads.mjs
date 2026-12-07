import { getStore } from '@netlify/blobs';
import { leadsHandler } from './_leads.mjs';
export default (req) => leadsHandler(req, { store: getStore('leads'), env: process.env });
export const config = { path: '/api/leads' };
