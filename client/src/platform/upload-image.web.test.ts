import assert from 'node:assert/strict';
import { it } from 'node:test';
import { appendUploadImage } from './upload-image.web';

it('web multipart contains image bytes and filename rather than a native URI object', async () => {
  const body = new FormData();
  await appendUploadImage(body, 'data:image/jpeg;base64,aW1hZ2U=', 'photo.jpg');
  const file = body.get('image') as File;
  assert.equal(file.name, 'photo.jpg');
  assert.equal(file.type, 'image/jpeg');
  assert.equal(await file.text(), 'image');
  await assert.rejects(appendUploadImage(body, 'https://example.com/image', 'photo.jpg'));
});

it('saved capture identities do not leak into multipart MIME types', async () => {
  for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
    const body = new FormData();
    await appendUploadImage(body, `data:${type};capture=photo-123;base64,aW1hZ2U=`, 'photo');
    const file = body.get('image') as File;
    assert.equal(file.type, type);
    assert.equal(await file.text(), 'image');
  }
  await assert.rejects(appendUploadImage(new FormData(), 'data:image/svg+xml,<svg/>', 'photo'));
});
