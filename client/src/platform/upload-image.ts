import { filePart } from './upload-file';

export async function appendUploadImage(body: FormData, uri: string, filename: string): Promise<void> {
  body.append('image', await filePart(uri, filename, 'image/jpeg'));
}
