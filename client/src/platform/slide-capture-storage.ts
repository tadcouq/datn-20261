import * as FileSystem from 'expo-file-system/legacy';
// Slide captures never leave the device; only their OCR text is sent to the server.
const directory = `${FileSystem.documentDirectory}slide-captures/`;
export async function persistSlideCapture(uri: string, id: string): Promise<string> {
  if (!FileSystem.documentDirectory) throw new Error('App storage is unavailable');
  const destination = `${directory}${id}.jpg`;
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  await FileSystem.copyAsync({ from: uri, to: destination });
  return destination;
}
export async function removeSlideCapture(uri: string): Promise<void> {
  if (uri.startsWith(directory)) await FileSystem.deleteAsync(uri, { idempotent: true });
}
export async function removeAllSlideCaptures(): Promise<void> {
  if (FileSystem.documentDirectory) await FileSystem.deleteAsync(directory, { idempotent: true });
}
