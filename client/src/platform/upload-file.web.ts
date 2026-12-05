/** On web the picker gives a blob: or data: URI; send its bytes as a File with the original name. */
export async function filePart(uri: string, name: string, type: string): Promise<Blob> {
  const blob = await (await fetch(uri)).blob();
  return new File([blob], name, { type });
}
