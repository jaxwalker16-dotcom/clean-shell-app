import { getStore } from '@netlify/blobs';
import { threadsHandler } from './_sms.mjs';
export default (req) => threadsHandler(req, { store: getStore('sms'), env: process.env });
export const config = { path: '/api/sms-threads' };
