// Repeat reminders: due one interval after the latest job, or after the day the reminder was turned on if that's later.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const line = html.split('\n').find(l => l.startsWith('function nextDue('));
const custLine = html.split('\n').find(l => l.startsWith('function custJobs('));
const DAY = 864e5, jobDate = j => +new Date(j.date + 'T12:00');
const { nextDue } = new Function('DAY', 'jobDate', custLine + '\n' + line + '; return { nextDue };')(DAY, jobDate);

test('off means no reminder', () => assert.equal(nextDue({ id: 'a', interval: 0 }, []), null));
test('counts from the latest job', () => {
  const jobs = [{ customerId: 'a', date: '2026-01-01' }, { customerId: 'a', date: '2026-06-01' }];
  assert.equal(nextDue({ id: 'a', interval: 13 }, jobs), jobDate(jobs[1]) + 13 * 7 * DAY);
});
test('turning it on today counts from today, not an old job', () => {
  const on = jobDate({ date: '2026-12-18' });
  assert.equal(nextDue({ id: 'a', interval: 13, intervalSince: on }, [{ customerId: 'a', date: '2026-04-01' }]), on + 13 * 7 * DAY);
  assert.equal(nextDue({ id: 'a', interval: 13, intervalSince: on }, []), on + 13 * 7 * DAY);
});
test('a newer job still wins over the turn-on day', () => {
  const jobs = [{ customerId: 'a', date: '2027-01-25' }];
  assert.equal(nextDue({ id: 'a', interval: 13, intervalSince: jobDate({ date: '2026-12-18' }) }, jobs), jobDate(jobs[0]) + 13 * 7 * DAY);
});
test('clients with no turn-on day and no jobs behave as before', () => assert.equal(nextDue({ id: 'a', interval: 13 }, []), null));
