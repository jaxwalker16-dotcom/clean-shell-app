// Runs every 15 minutes on Netlify and reads the RSS feeds added in Scout settings.
import { getStore } from '@netlify/blobs';
import { runFeeds } from './_leads.mjs';
export default async () => new Response(JSON.stringify(await runFeeds({ store: getStore('leads') })));
export const config = { schedule: '*/15 * * * *' };
