// The web build has no document directory; the picked image URI is used as-is.
export async function persistSlideCapture(uri: string, _id: string): Promise<string> {
  return uri;
}
export async function removeSlideCapture(_uri: string): Promise<void> {}
export async function removeAllSlideCaptures(): Promise<void> {}
