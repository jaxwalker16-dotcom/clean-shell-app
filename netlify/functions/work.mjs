import { getStore } from '@netlify/blobs';
import { workFeedHandler } from './_work.mjs';
export default (req) => workFeedHandler(req, { store: getStore('portal'), env: process.env });
export const config = { path: '/api/work' };
