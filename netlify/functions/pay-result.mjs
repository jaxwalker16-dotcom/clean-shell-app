import { getStore } from '@netlify/blobs';
import { payResultHandler } from './_pay.mjs';
export default (req) => payResultHandler(req, { store: getStore('portal') });
export const config = { path: '/api/pay-result' };
