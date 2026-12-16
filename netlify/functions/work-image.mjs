import { getStore } from '@netlify/blobs';
import { workImageHandler } from './_work.mjs';
export default (req) => workImageHandler(req, { store: getStore('portal'), env: process.env });
export const config = { path: '/api/work-image' };
