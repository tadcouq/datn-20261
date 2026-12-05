import * as FileSystem from 'expo-file-system/legacy';
// Picker URIs live in the cache directory, which iOS may purge before a queued
// upload runs; keep our own copy until the server has accepted the file.
const directory = `${FileSystem.documentDirectory}deck-uploads/`;
export async function persistDeckUpload(uri: string, id: string, filename: string): Promise<string> {
  if (!FileSystem.documentDirectory) throw new Error('App storage is unavailable');
  const extension = /\.[a-z0-9]{1,8}$/i.exec(filename)?.[0].toLowerCase() ?? '';
  const destination = `${directory}${id}${extension}`;
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  await FileSystem.copyAsync({ from: uri, to: destination });
  return destination;
}
export async function removeDeckUpload(uri: string): Promise<void> {
  if (uri.startsWith(directory)) await FileSystem.deleteAsync(uri, { idempotent: true });
}
export async function removeAllDeckUploads(): Promise<void> {
  if (FileSystem.documentDirectory) await FileSystem.deleteAsync(directory, { idempotent: true });
}
