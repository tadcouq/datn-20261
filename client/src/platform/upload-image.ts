export async function appendUploadImage(body: FormData, uri: string, filename: string): Promise<void> {
  body.append('image', { uri, name: filename, type: 'image/jpeg' } as unknown as Blob);
}
