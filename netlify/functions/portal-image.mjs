import { getStore } from '@netlify/blobs';
import { imageHandler } from './_portal.mjs';
export default (req) => imageHandler(req, { store: getStore('portal'), env: process.env });
export const config = { path: '/api/portal-image' };
