import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { nextReminderDate } from './reminder';

describe('nextReminderDate', () => {
  it('uses the selected time on the due date when the card is already due before that time', () => {
    const result = nextReminderDate(
      new Date('2026-10-17T10:00:00'),
      { hour: 20, minute: 0 },
      new Date('2026-10-16T12:00:00')
    );
    assert.equal(result.getTime(), new Date('2026-10-17T20:00:00').getTime());
  });

  it('never schedules before the card is due', () => {
    const result = nextReminderDate(
      new Date('2026-10-17T21:00:00'),
      { hour: 20, minute: 0 },
      new Date('2026-10-16T12:00:00')
    );
    assert.equal(result.getTime(), new Date('2026-10-18T20:00:00').getTime());
  });

  it('moves an overdue card to the next selected time', () => {
    const result = nextReminderDate(
      new Date('2026-10-15T10:00:00'),
      { hour: 20, minute: 0 },
      new Date('2026-10-16T12:00:00')
    );
    assert.equal(result.getTime(), new Date('2026-10-16T20:00:00').getTime());
  });
});

it('prepares seven distinct reminders at the selected time separated by retry days', async () => {
  const { reminderWindow } = await import('./reminder');
  const dates = reminderWindow(new Date('2026-10-17T10:00:00'), { hour: 8, minute: 15 }, new Date('2026-10-16T12:00:00'), 2);
  assert.equal(dates.length, 7);
  assert.equal(dates[0]!.getTime(), new Date('2026-10-18T08:15:00').getTime());
  assert.equal(dates[6]!.getTime(), new Date('2026-10-30T08:15:00').getTime());
  assert.equal(new Set(dates.map(Number)).size, 7);
  assert.throws(() => reminderWindow(new Date(), { hour: 8, minute: 0 }, new Date(), 0));
});

it('preserves retry cadence when the application is reopened between notifications', async () => {
  const { reminderWindow } = await import('./reminder');
  const dates = reminderWindow(new Date('2026-10-17T10:00:00'), { hour: 20, minute: 30 }, new Date('2026-10-18T08:00:00'), 2);
  assert.equal(dates[0]!.getTime(), new Date('2026-10-19T20:30:00').getTime());
});
