import mammoth from 'mammoth';

const MAX_FILE_BYTES = 12 * 1024 * 1024; // 12 MB limit

export interface ParsedFileResult {
  name: string;
  mimeType: string;
  size: number;
  base64Data?: string;
  extractedText?: string;
}

const TEXT_EXTENSIONS = new Set([
  'txt', 'md', 'csv', 'json', 'ts', 'tsx', 'js', 'jsx', 'py', 'html', 'css', 'sql', 'yaml', 'yml', 'xml', 'log',
]);

export async function parseUploadedAttachment(input: {
  name: string;
  mimeType: string;
  base64Data: string;
}): Promise<ParsedFileResult> {
  const name = (input.name || 'document').slice(0, 180);
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const cleanBase64 = input.base64Data.includes(',')
    ? input.base64Data.split(',')[1]
    : input.base64Data;

  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_FILE_BYTES) {
    throw new Error(`File "${name}" exceeds the 12 MB limit or is empty.`);
  }

  const mime = input.mimeType || inferMimeFromExt(ext);

  // Images: keep base64 for multimodal vision models
  if (mime.startsWith('image/')) {
    return {
      name,
      mimeType: mime,
      size: buffer.byteLength,
      base64Data: cleanBase64,
    };
  }

  // DOCX extraction via mammoth
  if (
    ext === 'docx' ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const result = await mammoth.extractRawText({ buffer });
    const text = (result.value || '').trim().slice(0, 60000);
    return {
      name,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      size: buffer.byteLength,
      extractedText: text || '[Empty DOCX document]',
    };
  }

  // PDF extraction via pdfjs-dist + retain base64 for native Gemini PDF understanding
  if (ext === 'pdf' || mime === 'application/pdf') {
    let extractedText = '';
    try {
      const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
      const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
      const pdfDoc = await loadingTask.promise;
      const pagesToRead = Math.min(pdfDoc.numPages, 25);
      const chunks: string[] = [];
      for (let i = 1; i <= pagesToRead; i++) {
        const page = await pdfDoc.getPage(i);
        const textContent = await page.getTextContent();
        const pageStr = textContent.items
          .map((item: any) => (typeof item?.str === 'string' ? item.str : ''))
          .join(' ');
        if (pageStr.trim()) {
          chunks.push(`[Page ${i}]\n${pageStr.trim()}`);
        }
      }
      extractedText = chunks.join('\n\n').slice(0, 60000);
    } catch {
      extractedText = '';
    }
    return {
      name,
      mimeType: 'application/pdf',
      size: buffer.byteLength,
      base64Data: cleanBase64,
      extractedText: extractedText || undefined,
    };
  }

  // Plain text / code files
  if (mime.startsWith('text/') || mime === 'application/json' || TEXT_EXTENSIONS.has(ext)) {
    const decoded = buffer.toString('utf8').slice(0, 60000);
    return {
      name,
      mimeType: mime.startsWith('text/') ? mime : 'text/plain',
      size: buffer.byteLength,
      extractedText: decoded,
    };
  }

  throw new Error(`Unsupported file type "${mime || ext}". Supported: PDF, DOCX, TXT, MD, CSV, JSON, code files, and images.`);
}

function inferMimeFromExt(ext: string): string {
  switch (ext) {
    case 'pdf':
      return 'application/pdf';
    case 'docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'webp':
      return 'image/webp';
    case 'json':
      return 'application/json';
    case 'csv':
      return 'text/csv';
    default:
      return 'text/plain';
  }
}
