import * as FileSystem from 'expo-file-system/legacy';
const directory = `${FileSystem.documentDirectory}captures/`;
export async function persistCapture(uri: string, id: string): Promise<string> {
  if (!FileSystem.documentDirectory) throw new Error('App storage is unavailable');
  const destination = `${directory}${id}.jpg`;
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  await FileSystem.copyAsync({ from: uri, to: destination });
  return destination;
}
export async function removeCapture(uri: string): Promise<void> {
  await FileSystem.deleteAsync(uri, { idempotent: true });
}
export async function removeAllCaptures(): Promise<void> {
  if (FileSystem.documentDirectory) await FileSystem.deleteAsync(directory, { idempotent: true });
}
