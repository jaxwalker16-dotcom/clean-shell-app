import { lookupHandler } from './_lookup.mjs';
export default (req) => lookupHandler(req, { env: process.env });
export const config = { path: '/api/product-lookup' };
