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
