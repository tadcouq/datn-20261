import assert from 'node:assert/strict';
import { it } from 'node:test';
import { rebaseMediaUrls } from './media-url';

const BASE = 'https://macbook.tail056eab.ts.net/v1';

it('puts every media link on the server address the app uses', () => {
  const data = {
    url: 'http://localhost:3000/v1/media?k=a&e=1&s=b',
    slides: [{ id: 's1', thumbnailUrl: '/v1/media?k=c&e=2&s=d', title: 'không phải link' }],
    other: 'https://example.com/v1/media-kit?x=1',
    count: 3,
    none: null
  };
  assert.deepEqual(rebaseMediaUrls(data, BASE), {
    url: `${BASE}/media?k=a&e=1&s=b`,
    slides: [{ id: 's1', thumbnailUrl: `${BASE}/media?k=c&e=2&s=d`, title: 'không phải link' }],
    other: 'https://example.com/v1/media-kit?x=1',
    count: 3,
    none: null
  });
});

it('leaves old presigned MinIO links alone', () => {
  const minio = 'http://localhost:19000/studysnap/users/u/a.webp?X-Amz-Signature=abc';
  assert.equal(rebaseMediaUrls(minio, BASE), minio);
});
