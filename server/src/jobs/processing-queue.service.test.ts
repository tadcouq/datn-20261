import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ProcessingQueueService } from './processing-queue.service';

describe('ProcessingQueueService.remove', () => {
  it('returns false when BullMQ rejects removal of a locked job', async () => {
    const service = Object.create(ProcessingQueueService.prototype) as ProcessingQueueService;
    Object.defineProperty(service, 'queue', {
      value: {
        getJob: async () => ({
          remove: async () => {
            throw new Error('Job is locked by another worker');
          }
        })
      }
    });

    assert.equal(await service.remove('9c5feae3-449c-4672-b486-cafbe96f693a'), false);
  });

  it('does not hide unrelated BullMQ removal failures', async () => {
    const service = Object.create(ProcessingQueueService.prototype) as ProcessingQueueService;
    Object.defineProperty(service, 'queue', {
      value: {
        getJob: async () => ({
          remove: async () => {
            throw new Error('Redis connection closed');
          }
        })
      }
    });

    await assert.rejects(
      service.remove('9c5feae3-449c-4672-b486-cafbe96f693a'),
      /Redis connection closed/
    );
  });
});
