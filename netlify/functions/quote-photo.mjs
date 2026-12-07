import { getStore } from '@netlify/blobs';
import { quotePhotoHandler } from './_portal.mjs';
export default (req) => quotePhotoHandler(req, { store: getStore('portal') });
export const config = { path: '/api/quote-photo' };
