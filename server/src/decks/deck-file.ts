const PDF_MIME = 'application/pdf';
const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

export type SupportedDeckFile = {
  mimeType: typeof PDF_MIME | typeof PPTX_MIME;
  extension: 'pdf' | 'pptx';
};

export function detectDeckFile(buffer: Buffer): SupportedDeckFile | null {
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return { mimeType: PDF_MIME, extension: 'pdf' };
  }

  if (
    buffer.length >= 4
    && buffer[0] === 0x50
    && buffer[1] === 0x4b
    && buffer[2] === 0x03
    && buffer[3] === 0x04
    && buffer.includes(Buffer.from('[Content_Types].xml'))
    && buffer.includes(Buffer.from('ppt/'))
  ) {
    return { mimeType: PPTX_MIME, extension: 'pptx' };
  }

  return null;
}
