import { readImageBlob } from './read-image.web';

// Store a durable image data URL in the same SQLite row as its metadata.
// Blob URLs alone expire on reload; deleting the row also deletes the image.
export async function persistCapture(uri: string, id: string): Promise<string> {
  const blob = await readImageBlob(uri);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error('Cannot read capture'));
    // A MIME parameter distinguishes identical captures while retaining a valid data URL.
    reader.onload = () => resolve(String(reader.result).replace(';base64,', `;capture=${encodeURIComponent(id)};base64,`));
    reader.readAsDataURL(blob);
  });
}
export async function removeCapture(_uri: string): Promise<void> {}
export async function removeAllCaptures(): Promise<void> {}
