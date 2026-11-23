/**
 * A multipart file part that Expo's fetch (expo/fetch, the global fetch since Expo 57) can send: it reads
 * `name`, `type` and `bytes()`. A React Native `{ uri, name, type }` part throws "Unsupported FormDataPart
 * implementation".
 */
export function bytesPart(name: string, type: string, read: () => Promise<Uint8Array>): Blob {
  return { name, type, bytes: read } as unknown as Blob;
}
