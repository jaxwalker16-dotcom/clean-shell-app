import { getStore } from '@netlify/blobs';
import { workPublishHandler } from './_work.mjs';
export default (req) => workPublishHandler(req, { store: getStore('portal'), env: process.env });
export const config = { path: '/api/work-publish' };
