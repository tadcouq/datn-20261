import assert from 'node:assert/strict';
import { it } from 'node:test';
import { convertFormDataAsync } from 'expo/src/winter/fetch/convertFormData';
import { bytesPart } from './upload-part';

// Expo 57 replaces global fetch with expo/fetch, which serialises FormData itself.
const formData = (entries: [string, unknown][]) => ({ entries: () => entries }) as unknown as FormData;

it('a React Native { uri } part is what expo/fetch rejects', async () => {
  await assert.rejects(
    convertFormDataAsync(formData([['file', { uri: 'file:///deck.pdf', name: 'deck.pdf', type: 'application/pdf' }]])),
    /Unsupported FormDataPart implementation/
  );
});

it('bytesPart sends the original filename, MIME type and file bytes', async () => {
  const part = bytesPart('Bài giảng 1.pdf', 'application/pdf', async () => new TextEncoder().encode('%PDF-1.7'));
  const { body } = await convertFormDataAsync(formData([['file', part], ['kind', 'EXERCISE']]), 'b');
  const text = new TextDecoder().decode(body);
  assert.match(text, /content-disposition: form-data; name="file"; filename="B%C3%A0i%20gi%E1%BA%A3ng%201\.pdf"/);
  assert.match(text, /content-type: application\/pdf\r\n\r\n%PDF-1\.7\r\n/);
  assert.match(text, /name="kind"\r\n\r\nEXERCISE\r\n--b--/);
});
