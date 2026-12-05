import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DeleteObjectsCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { StorageService } from './storage.service';

function storage(send: (command: unknown) => Promise<unknown>) {
  const service = Object.create(StorageService.prototype) as StorageService;
  Object.defineProperty(service, 'client', { value: { send } });
  Object.defineProperty(service, 'bucket', { value: 'bucket' });
  return service;
}

describe('StorageService.deletePrefix', () => {
  it('deletes every page of objects under the prefix', async () => {
    const deleted: string[][] = [];
    const pages = [
      { Contents: [{ Key: 'users/u/a' }, { Key: 'users/u/b' }], IsTruncated: true, NextContinuationToken: 't1' },
      { Contents: [{ Key: 'users/u/c' }], IsTruncated: false }
    ];
    const tokens: Array<string | undefined> = [];
    const service = storage(async (command) => {
      if (command instanceof ListObjectsV2Command) {
        assert.equal(command.input.Prefix, 'users/u/');
        tokens.push(command.input.ContinuationToken);
        return pages.shift();
      }
      if (command instanceof DeleteObjectsCommand) {
        deleted.push(command.input.Delete!.Objects!.map((object) => object.Key!));
        return {};
      }
      throw new Error('unexpected command');
    });

    assert.equal(await service.deletePrefix('users/u/'), 3);
    assert.deepEqual(tokens, [undefined, 't1']);
    assert.deepEqual(deleted, [['users/u/a', 'users/u/b'], ['users/u/c']]);
  });

  it('refuses prefixes that could match other users', async () => {
    const service = storage(async () => { throw new Error('must not call S3'); });
    await assert.rejects(service.deletePrefix('users/u'), /unsafe prefix/);
    await assert.rejects(service.deletePrefix('/'), /unsafe prefix/);
  });

  it('surfaces partial delete failures', async () => {
    const service = storage(async (command) => (
      command instanceof ListObjectsV2Command
        ? { Contents: [{ Key: 'users/u/a' }], IsTruncated: false }
        : { Errors: [{ Key: 'users/u/a', Code: 'AccessDenied' }] }
    ));
    await assert.rejects(service.deletePrefix('users/u/'), /Failed to delete 1 object/);
  });
});
