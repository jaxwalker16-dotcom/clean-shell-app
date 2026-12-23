import { getStore } from '@netlify/blobs';
import { bookingHandler } from './_booking.mjs';
import { scheduleReader } from './_sync.mjs';
import { sendPush } from './_leads.mjs';
export default (req) => bookingHandler(req, { store: getStore({ name: 'portal', consistency: 'strong' }), load: scheduleReader(getStore({ name: 'sync', consistency: 'strong' })), notify: p => sendPush(getStore('leads'), p, process.env) });
export const config = { path: '/api/booking' };
