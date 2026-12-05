import { File } from 'expo-file-system';
import { bytesPart } from '../api/upload-part';

/** A local file as a multipart part, keeping the original filename (the copy on disk may be renamed). */
export async function filePart(uri: string, name: string, type: string): Promise<Blob> {
  const file = new File(uri);
  return bytesPart(name, type, () => file.bytes());
}
