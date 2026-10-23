// Saved data URLs include a capture parameter so identical photos can coexist.
// Keep that identity in storage, but send a standard image MIME type to consumers.
export async function readImageBlob(uri: string): Promise<Blob> {
  if (!uri.startsWith('data:image/') && !uri.startsWith('blob:')) throw new Error('Invalid capture URI');
  const response = await fetch(uri);
  if (!response.ok) throw new Error('Cannot read capture');
  const blob = await response.blob();
  const type = blob.type.split(';', 1)[0]!.trim().toLowerCase();
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(type)) throw new Error('Unsupported capture format');
  return blob.type === type ? blob : blob.slice(0, blob.size, type);
}
