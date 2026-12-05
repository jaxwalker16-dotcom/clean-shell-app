import { getStore } from '@netlify/blobs';
import { quoteHandler } from './_portal.mjs';
export default (req) => quoteHandler(req, { store: getStore('portal') });
export const config = { path: '/api/quote' };
