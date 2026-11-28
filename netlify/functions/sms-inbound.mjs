import { getStore } from '@netlify/blobs';
import { inboundHandler } from './_sms.mjs';
export default (req) => inboundHandler(req, { store: getStore('sms'), env: process.env });
export const config = { path: '/api/sms-inbound' };
