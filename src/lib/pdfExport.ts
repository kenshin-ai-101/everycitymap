/**
 * [INPUT]: 零外部依赖，仅使用标准 TypedArray 与 Canvas 2D
 * [OUTPUT]: 对外提供 buildSinglePagePrintPdf、canvasToPrintPdfBlob 与 pngBlobToPrintPdfBlob，离线封装精确物理印刷尺寸（300 DPI）的单页 PDF 1.4 文档
 * [POS]: lib 的零依赖印刷级 PDF 导出器，被平面海报、3D 剖面海报与分屏对比海报导出共同消费
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

const PDF_ENCODER = new TextEncoder();

function encodeAscii(text: string): Uint8Array {
  return PDF_ENCODER.encode(text);
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

/**
 * 将高分辨率 JPEG 字节流按指定 DPI 封装为标准单页 PDF 1.4 二进制文档（精确物理英寸/毫米 MediaBox），
 * 零第三方库，直接兼容 macOS 预览、Adobe Acrobat 与商业印刷厂。
 */
export function buildSinglePagePrintPdf(
  jpegBytes: Uint8Array,
  imgWidthPx: number,
  imgHeightPx: number,
  dpi = 300
): Uint8Array {
  const safeDpi = Math.max(72, dpi);
  const wPx = Math.max(1, Math.round(imgWidthPx));
  const hPx = Math.max(1, Math.round(imgHeightPx));
  const pageW = Number(((wPx / safeDpi) * 72).toFixed(2));
  const pageH = Number(((hPx / safeDpi) * 72).toFixed(2));

  const contentStream = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
  const contentBytes = encodeAscii(contentStream);

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0]; // object 0 is free head
  let cursor = 0;

  const push = (bytes: Uint8Array) => {
    chunks.push(bytes);
    cursor += bytes.length;
  };

  const pushObj = (objNum: number, bodyChunks: Uint8Array[]) => {
    offsets[objNum] = cursor;
    push(encodeAscii(`${objNum} 0 obj\n`));
    for (const part of bodyChunks) push(part);
    push(encodeAscii('\nendobj\n'));
  };

  // PDF 1.4 binary header
  push(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  pushObj(1, [encodeAscii('<< /Type /Catalog /Pages 2 0 R >>')]);
  pushObj(2, [encodeAscii('<< /Type /Pages /Kids [3 0 R] /Count 1 >>')]);
  pushObj(3, [
    encodeAscii(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`
    ),
  ]);
  pushObj(4, [
    encodeAscii(
      `<< /Type /XObject /Subtype /Image /Width ${wPx} /Height ${hPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
    ),
    jpegBytes,
    encodeAscii('\nendstream'),
  ]);
  pushObj(5, [
    encodeAscii(`<< /Length ${contentBytes.length} >>\nstream\n`),
    contentBytes,
    encodeAscii('endstream'),
  ]);

  const xrefOffset = cursor;
  let xref = `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  push(encodeAscii(xref));

  return concatBytes(chunks);
}

/** 将渲染完毕的高分辨率海报 Canvas 编码为 300 DPI 单页印刷 PDF Blob */
export async function canvasToPrintPdfBlob(
  canvas: HTMLCanvasElement,
  dpi = 300,
  jpegQuality = 0.96
): Promise<Blob> {
  const jpegBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('JPEG encoding for PDF failed'));
      },
      'image/jpeg',
      jpegQuality
    );
  });
  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
  const pdfBytes = buildSinglePagePrintPdf(jpegBytes, canvas.width, canvas.height, dpi);
  return new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}

/** 将已渲染的高分辨率 PNG Blob 转换为精确 300 DPI 单页印刷 PDF Blob */
export async function pngBlobToPrintPdfBlob(
  pngBlob: Blob,
  dpi = 300,
  jpegQuality = 0.96
): Promise<Blob> {
  const url = URL.createObjectURL(pngBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode PNG for PDF export'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    return await canvasToPrintPdfBlob(canvas, dpi, jpegQuality);
  } finally {
    URL.revokeObjectURL(url);
  }
}
