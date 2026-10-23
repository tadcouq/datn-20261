import assert from 'node:assert/strict';
import { it } from 'node:test';
import { addReviewDays, clockOffset, deviceTimezone } from './time';
import { reminderWindow } from './reminder';

it('treats an offset ISO timestamp and UTC as the same instant', () => {
  assert.equal(clockOffset('2026-10-21T20:00:00+07:00', Date.parse('2026-10-21T13:00:00Z') - 100, Date.parse('2026-10-21T13:00:00Z') + 100), 0);
  assert.throws(() => clockOffset('2026-10-21T20:00:00', 0, 0));
  assert.throws(() => clockOffset('invalidZ', 0, 0));
});
it('detects a fast or slow device using the request midpoint', () => {
  assert.equal(clockOffset('2026-10-21T13:02:00Z', Date.parse('2026-10-21T13:00:00Z'), Date.parse('2026-10-21T13:00:02Z')), 119000);
});
it('keeps review intervals UTC while reminders stay at local time across timezone and DST changes', () => {
  const previous = process.env.TZ;
  try {
    for (const timezone of ['UTC', 'Asia/Ho_Chi_Minh', 'America/New_York']) {
      process.env.TZ = timezone;
      const now = new Date('2026-03-07T17:00:00Z');
      assert.equal(addReviewDays(now, 1).toISOString(), '2026-03-08T17:00:00.000Z');
      const dates = reminderWindow(new Date('2026-03-07T10:00:00'), { hour: 20, minute: 15 }, new Date('2026-03-07T09:00:00'), 1);
      assert.ok(dates.every((date) => date.getHours() === 20 && date.getMinutes() === 15));
      assert.equal(dates[1]!.getDate(), 8);
    }
    process.env.TZ = 'Asia/Ho_Chi_Minh';
    assert.match(deviceTimezone(), /UTC\+07:00/);
    assert.equal(reminderWindow(new Date('2026-10-21T12:00:00Z'), { hour: 20, minute: 0 }, new Date('2026-10-21T11:00:00Z'), 1)[0]!.toISOString(), '2026-10-21T13:00:00.000Z');
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});
