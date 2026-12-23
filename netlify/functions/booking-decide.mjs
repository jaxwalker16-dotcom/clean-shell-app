import { getStore } from '@netlify/blobs';
import { bookingDecideHandler } from './_booking.mjs';
export default (req) => bookingDecideHandler(req, { store: getStore({ name: 'portal', consistency: 'strong' }), env: process.env });
export const config = { path: '/api/booking-decide' };
