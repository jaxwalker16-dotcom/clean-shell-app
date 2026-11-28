import { getStore } from '@netlify/blobs';
import { bookingHandler } from './_portal.mjs';
export default (req) => bookingHandler(req, { store: getStore('portal'), env: process.env });
export const config = { path: '/api/booking' };
