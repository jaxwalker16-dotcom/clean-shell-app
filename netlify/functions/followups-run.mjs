// Runs every 10 minutes on Netlify and sends any follow-up texts that are due.
import { getStore } from '@netlify/blobs';
import { followupsRun } from './_portal.mjs';
import { sendHandler } from './_sms.mjs';
export default async () => {
  const env = process.env, smsStore = getStore('sms');
  const send = async (to, body) => {
    const r = await sendHandler(new Request('https://local/api/sms-send', { method: 'POST', headers: { 'x-app-key': env.APP_KEY }, body: JSON.stringify({ to, body }) }), { store: smsStore, env });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'send failed');
  };
  const out = await followupsRun({ store: getStore('portal'), env, send });
  return new Response(JSON.stringify(out));
};
export const config = { schedule: '*/10 * * * *' };
