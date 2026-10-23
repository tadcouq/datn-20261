import { readImageBlob } from './read-image.web';

export async function appendUploadImage(body: FormData, uri: string, filename: string): Promise<void> {
  body.append('image', await readImageBlob(uri), filename);
}
