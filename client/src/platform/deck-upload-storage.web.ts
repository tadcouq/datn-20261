// The web build has no document directory; the picker URI is used as-is.
export async function persistDeckUpload(uri: string, _id: string, _filename: string): Promise<string> {
  return uri;
}
export async function removeDeckUpload(_uri: string): Promise<void> {}
export async function removeAllDeckUploads(): Promise<void> {}
