import { getStore } from '@netlify/blobs';
import { ingestHandler } from './_leads.mjs';
export default (req) => ingestHandler(req, { store: getStore('leads'), env: process.env });
export const config = { path: '/api/leads-ingest' };
