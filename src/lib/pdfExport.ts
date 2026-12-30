/**
 * [INPUT]: 依赖 ./svgPosterBuilder 的 computeSvgBleedGeometry 与标准 TypedArray / Canvas 2D（零第三方库）
 * [OUTPUT]: 对外提供 PrintPdfBleedOptions、buildSinglePagePrintPdf、canvasToPrintPdfBlob 与 pngBlobToPrintPdfBlob，离线封装精确 300 DPI 单页 PDF 1.4（支持印厂 3mm 出血、/TrimBox、/BleedBox 与矢量裁切/套准标记）
 * [POS]: lib 的零依赖印刷级 PDF 导出器，被平面海报、3D 剖面海报、分屏对比与多城三联画导出共同消费
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { computeSvgBleedGeometry } from './svgPosterBuilder';

const PDF_ENCODER = new TextEncoder();
const PT_PER_MM = 72 / 25.4;

export interface PrintPdfBleedOptions {
  /** 开启专业印厂 3mm 出血、/BleedBox、/TrimBox 与矢量外置裁切/套准标记 */
  includePrintMarks?: boolean;
  /** 可选自定义出血毫米数（开启 includePrintMarks 时默认 3mm） */
  bleedMm?: number;
  /** 若图像已包含边缘镜像出血像素，可显式传入净成品像素宽高以确保 /TrimBox 精确无漂移 */
  trimWidthPx?: number;
  trimHeightPx?: number;
}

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

function fmtPt(v: number): string {
  return Number(v.toFixed(2)).toString();
}

function buildPdfVectorPrintMarks(
  mediaW: number,
  mediaH: number,
  trimInset: number,
  bleedPt: number
): string {
  const tx0 = trimInset;
  const ty0 = trimInset;
  const tx1 = mediaW - trimInset;
  const ty1 = mediaH - trimInset;
  const gap = bleedPt + 1.2 * PT_PER_MM;
  const markLen = 5.0 * PT_PER_MM;
  const regR = 1.6 * PT_PER_MM;
  const regK = regR * 0.55228475; // cubic Bezier circle kappa
  const regArm = regR * 1.7;
  const regOffset = bleedPt + 3.5 * PT_PER_MM;
  const midX = (tx0 + tx1) * 0.5;
  const midY = (ty0 + ty1) * 0.5;

  const ops: string[] = ['q', '0.35 w', '0 0 0 RG'];

  // 8 external L-shaped crop marks pointing strictly to /TrimBox corners
  const lines: Array<[number, number, number, number]> = [
    [tx0 - gap - markLen, ty0, tx0 - gap, ty0],
    [tx0, ty0 - gap - markLen, tx0, ty0 - gap],
    [tx1 + gap, ty0, tx1 + gap + markLen, ty0],
    [tx1, ty0 - gap - markLen, tx1, ty0 - gap],
    [tx0 - gap - markLen, ty1, tx0 - gap, ty1],
    [tx0, ty1 + gap, tx0, ty1 + gap + markLen],
    [tx1 + gap, ty1, tx1 + gap + markLen, ty1],
    [tx1, ty1 + gap, tx1, ty1 + gap + markLen],
  ];
  for (const [x1, y1, x2, y2] of lines) {
    ops.push(`${fmtPt(x1)} ${fmtPt(y1)} m ${fmtPt(x2)} ${fmtPt(y2)} l S`);
  }

  // 4 midpoint vector registration targets (circle + crosshair)
  const regs: Array<[number, number]> = [
    [midX, Math.max(regArm + 1, ty0 - regOffset)],
    [midX, Math.min(mediaH - regArm - 1, ty1 + regOffset)],
    [Math.max(regArm + 1, tx0 - regOffset), midY],
    [Math.min(mediaW - regArm - 1, tx1 + regOffset), midY],
  ];
  for (const [cx, cy] of regs) {
    ops.push(
      `${fmtPt(cx + regR)} ${fmtPt(cy)} m ` +
        `${fmtPt(cx + regR)} ${fmtPt(cy + regK)} ${fmtPt(cx + regK)} ${fmtPt(cy + regR)} ${fmtPt(cx)} ${fmtPt(cy + regR)} c ` +
        `${fmtPt(cx - regK)} ${fmtPt(cy + regR)} ${fmtPt(cx - regR)} ${fmtPt(cy + regK)} ${fmtPt(cx - regR)} ${fmtPt(cy)} c ` +
        `${fmtPt(cx - regR)} ${fmtPt(cy - regK)} ${fmtPt(cx - regK)} ${fmtPt(cy - regR)} ${fmtPt(cx)} ${fmtPt(cy - regR)} c ` +
        `${fmtPt(cx + regK)} ${fmtPt(cy - regR)} ${fmtPt(cx + regR)} ${fmtPt(cy - regK)} ${fmtPt(cx + regR)} ${fmtPt(cy)} c S`
    );
    ops.push(`${fmtPt(cx - regArm)} ${fmtPt(cy)} m ${fmtPt(cx + regArm)} ${fmtPt(cy)} l S`);
    ops.push(`${fmtPt(cx)} ${fmtPt(cy - regArm)} m ${fmtPt(cx)} ${fmtPt(cy + regArm)} l S`);
  }

  ops.push('Q');
  return `${ops.join('\n')}\n`;
}

/**
 * 将高分辨率 JPEG 字节流按指定 DPI 封装为标准单页 PDF 1.4 二进制文档（精确物理英寸/毫米 MediaBox），
 * 开启 includePrintMarks 时自动复用 computeSvgBleedGeometry 写入 /BleedBox、/TrimBox 与矢量裁切/套准标。
 */
export function buildSinglePagePrintPdf(
  jpegBytes: Uint8Array,
  imgWidthPx: number,
  imgHeightPx: number,
  dpi = 300,
  printOpts?: PrintPdfBleedOptions
): Uint8Array {
  const safeDpi = Math.max(72, dpi);
  const wPx = Math.max(1, Math.round(imgWidthPx));
  const hPx = Math.max(1, Math.round(imgHeightPx));
  const trimWPx = Math.max(1, Math.round(printOpts?.trimWidthPx ?? wPx));
  const trimHPx = Math.max(1, Math.round(printOpts?.trimHeightPx ?? hPx));
  const trimWidthMm = (trimWPx / safeDpi) * 25.4;
  const trimHeightMm = (trimHPx / safeDpi) * 25.4;
  const includePrintMarks = Boolean(printOpts?.includePrintMarks);

  const bleed = computeSvgBleedGeometry(
    trimWPx,
    trimHPx,
    trimWidthMm,
    trimHeightMm,
    printOpts?.bleedMm ?? 0,
    includePrintMarks
  );

  let pageBoxDecl: string;
  let contentStream: string;

  if (bleed.outerMarginMm > 0) {
    const mediaW = Number((bleed.totalWidthMm * PT_PER_MM).toFixed(2));
    const mediaH = Number((bleed.totalHeightMm * PT_PER_MM).toFixed(2));
    const trimInset = Number((bleed.outerMarginMm * PT_PER_MM).toFixed(2));
    const bleedPt = Number((bleed.effectiveBleedMm * PT_PER_MM).toFixed(2));
    const bleedInset = Number(
      ((bleed.outerMarginMm - bleed.effectiveBleedMm) * PT_PER_MM).toFixed(2)
    );
    const bleedW = Number((mediaW - bleedInset * 2).toFixed(2));
    const bleedH = Number((mediaH - bleedInset * 2).toFixed(2));

    pageBoxDecl =
      `/MediaBox [0 0 ${mediaW} ${mediaH}] ` +
      `/BleedBox [${bleedInset} ${bleedInset} ${fmtPt(mediaW - bleedInset)} ${fmtPt(mediaH - bleedInset)}] ` +
      `/TrimBox [${trimInset} ${trimInset} ${fmtPt(mediaW - trimInset)} ${fmtPt(mediaH - trimInset)}]`;

    const imgOp = `q\n${bleedW} 0 0 ${bleedH} ${bleedInset} ${bleedInset} cm\n/Im0 Do\nQ\n`;
    const marksOp = includePrintMarks
      ? buildPdfVectorPrintMarks(mediaW, mediaH, trimInset, bleedPt)
      : '';
    contentStream = `${imgOp}${marksOp}`;
  } else {
    const pageW = Number(((wPx / safeDpi) * 72).toFixed(2));
    const pageH = Number(((hPx / safeDpi) * 72).toFixed(2));
    pageBoxDecl = `/MediaBox [0 0 ${pageW} ${pageH}]`;
    contentStream = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
  }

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
      `<< /Type /Page /Parent 2 0 R ${pageBoxDecl} /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`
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

/** 为光栅海报四周镜像延展指定像素出血边，保证净裁切区内比例不变形且模切零露白 */
function createEdgeMirroredBleedCanvas(
  source: HTMLCanvasElement,
  bleedPx: number
): HTMLCanvasElement {
  const b = Math.max(2, Math.min(bleedPx, Math.floor(Math.min(source.width, source.height) * 0.25)));
  const out = document.createElement('canvas');
  out.width = source.width + b * 2;
  out.height = source.height + b * 2;
  const ctx = out.getContext('2d')!;
  const w = source.width;
  const h = source.height;

  // Center artwork
  ctx.drawImage(source, b, b);

  // Top & bottom mirrored strips
  ctx.save();
  ctx.translate(b, b);
  ctx.scale(1, -1);
  ctx.drawImage(source, 0, 0, w, b, 0, 0, w, b);
  ctx.restore();

  ctx.save();
  ctx.translate(b, b + h);
  ctx.scale(1, -1);
  ctx.drawImage(source, 0, h - b, w, b, 0, -b, w, b);
  ctx.restore();

  // Left & right mirrored strips (drawn from out itself so corners are also seamlessly filled)
  ctx.save();
  ctx.translate(b, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(out, b, 0, b, out.height, 0, 0, b, out.height);
  ctx.restore();

  ctx.save();
  ctx.translate(b + w, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(out, w, 0, b, out.height, -b, 0, b, out.height);
  ctx.restore();

  return out;
}

/** 将渲染完毕的高分辨率海报 Canvas 编码为 300 DPI 单页印刷 PDF Blob（可选印厂 3mm 出血与裁切线） */
export async function canvasToPrintPdfBlob(
  canvas: HTMLCanvasElement,
  dpi = 300,
  jpegQuality = 0.96,
  printOpts?: PrintPdfBleedOptions
): Promise<Blob> {
  const safeDpi = Math.max(72, dpi);
  const effectiveBleedMm = printOpts?.includePrintMarks
    ? Math.max(2, printOpts.bleedMm && printOpts.bleedMm > 0 ? printOpts.bleedMm : 3)
    : Math.max(0, printOpts?.bleedMm ?? 0);

  let targetCanvas = canvas;
  let optsForPdf = printOpts;

  if (effectiveBleedMm > 0) {
    const bleedPx = Math.max(4, Math.round((effectiveBleedMm / 25.4) * safeDpi));
    targetCanvas = createEdgeMirroredBleedCanvas(canvas, bleedPx);
    optsForPdf = {
      ...printOpts,
      bleedMm: effectiveBleedMm,
      trimWidthPx: canvas.width,
      trimHeightPx: canvas.height,
    };
  }

  const jpegBlob = await new Promise<Blob>((resolve, reject) => {
    targetCanvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('JPEG encoding for PDF failed'));
      },
      'image/jpeg',
      jpegQuality
    );
  });
  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
  const pdfBytes = buildSinglePagePrintPdf(
    jpegBytes,
    targetCanvas.width,
    targetCanvas.height,
    safeDpi,
    optsForPdf
  );
  return new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}

/** 将已渲染的高分辨率 PNG Blob 转换为精确 300 DPI 单页印刷 PDF Blob */
export async function pngBlobToPrintPdfBlob(
  pngBlob: Blob,
  dpi = 300,
  jpegQuality = 0.96,
  printOpts?: PrintPdfBleedOptions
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
    return await canvasToPrintPdfBlob(canvas, dpi, jpegQuality, printOpts);
  } finally {
    URL.revokeObjectURL(url);
  }
}
