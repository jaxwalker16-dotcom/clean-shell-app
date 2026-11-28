import { getStore } from '@netlify/blobs';
import { sendHandler } from './_sms.mjs';
export default (req) => sendHandler(req, { store: getStore('sms'), env: process.env });
export const config = { path: '/api/sms-send' };
