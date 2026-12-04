import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import type { UserProfile } from '../types';

export interface ParsedRikzenQr {
  v: 1 | 2;
  rikzenId: string;
  qrVersion: number;
  qrSecretToken?: string;
  uidHint?: string;
  issuedAt: string;
}

const QR_LOCAL_CACHE_PREFIX = 'rikzen_card_qr_v2_';
const WEBSITE_QR_ASSET_PATH = '/assets/aistudio/qrcode_rikzensafe.netlify.app_00400403.png';

// Exact CR80 PVC ID Card dimensions (ISO/IEC 7810 ID-1)
export const PVC_CARD_WIDTH_MM = 85.6;
export const PVC_CARD_HEIGHT_MM = 54.0;
// 600 DPI exact print canvas (85.6mm x 54.0mm at 600 DPI = 2022 x 1276 px)
const PRINT_CANVAS_W = 2022;
const PRINT_CANVAS_H = 1276;
const DESIGN_W = 1080;
const DESIGN_H = 681;

// Exact QR box position in design coordinates (shared between 600 DPI PNG and vector PDF)
const FRONT_QR_DESIGN_SIZE = 356;
const FRONT_QR_DESIGN_X = DESIGN_W - 48 - FRONT_QR_DESIGN_SIZE;
const FRONT_QR_DESIGN_Y = 132;

export function saveLocalQrSecret(rikzenId: string, qrVersion: number, secretToken: string) {
  try {
    window.localStorage.setItem(
      `${QR_LOCAL_CACHE_PREFIX}${rikzenId}`,
      JSON.stringify({ qrVersion, secretToken })
    );
  } catch {
    // Ignore storage quota / private mode
  }
}

export function getLocalQrSecret(rikzenId: string, expectedVersion?: number): string | null {
  try {
    const raw = window.localStorage.getItem(`${QR_LOCAL_CACHE_PREFIX}${rikzenId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { qrVersion?: number; secretToken?: string };
    if (!parsed?.secretToken) return null;
    if (expectedVersion && parsed.qrVersion !== expectedVersion) return null;
    return parsed.secretToken;
  } catch {
    return null;
  }
}

export function clearLocalQrSecret(rikzenId: string) {
  try {
    window.localStorage.removeItem(`${QR_LOCAL_CACHE_PREFIX}${rikzenId}`);
  } catch {
    // Ignore
  }
}

/**
 * Builds an ultra-compact, lifetime-fixed QR payload optimized for physical PVC card printing.
 * - Uses only immutable account fields (rikzenId + cloud-locked qrCredentialSalt, or immutable uidHint).
 * - Compact ~41-char string produces a low-density Version 4 (33x33) QR with thick modules (~0.68mm on PVC)
 *   and Level Q (25%) error correction so laminated/scratched PVC cards scan instantaneously.
 */
export function buildQrIdentityPayload(
  profile: UserProfile,
  qrSecretToken?: string | null
): string {
  const cloudSecret =
    profile.qrCredentialSalt && profile.qrCredentialSalt.trim().length >= 16
      ? profile.qrCredentialSalt.trim()
      : null;
  const providedSecret =
    qrSecretToken && qrSecretToken.trim().length >= 16 ? qrSecretToken.trim() : null;
  const secret =
    cloudSecret ?? providedSecret ?? getLocalQrSecret(profile.rikzenId, profile.qrVersion || 1);

  if (secret) {
    return `RKZ2:${profile.rikzenId}:${secret}`;
  }
  return `RKZ1:${profile.rikzenId}:${profile.userId.slice(0, 8)}`;
}

export type QrClassification =
  | { kind: 'website_qr'; url: string }
  | { kind: 'id_credential'; parsed: ParsedRikzenQr }
  | { kind: 'invalid'; reason: string };

export function classifyRawQrCode(raw: string): QrClassification {
  if (!raw || typeof raw !== 'string') {
    return { kind: 'invalid', reason: 'Empty or unreadable QR code.' };
  }
  const trimmed = raw.trim();

  // Explicitly reject website URLs (including the official RIKZEN SAFE website QR on card back)
  if (
    /^https?:\/\//i.test(trimmed) ||
    trimmed.toLowerCase().includes('rikzensafe.netlify.app')
  ) {
    return { kind: 'website_qr', url: trimmed };
  }

  // 1) Compact Lifetime PVC-Optimized Format v2: RKZ2:RKZ-XXXX-XXXX:<secret>
  const compactV2 = trimmed.match(/^RKZ2:(RKZ-[A-Z0-9]{4}-[A-Z0-9]{4}):([A-Za-z0-9_-]{16,128})$/);
  if (compactV2 && !compactV2[2].startsWith('fallback_token_')) {
    return {
      kind: 'id_credential',
      parsed: {
        v: 2,
        rikzenId: compactV2[1],
        qrVersion: 1,
        qrSecretToken: compactV2[2],
        issuedAt: '',
      },
    };
  }

  // 2) Compact Lifetime PVC-Optimized Format v1: RKZ1:RKZ-XXXX-XXXX:<uidHint>
  const compactV1 = trimmed.match(/^RKZ1:(RKZ-[A-Z0-9]{4}-[A-Z0-9]{4}):([A-Za-z0-9_-]{6,32})$/);
  if (compactV1) {
    return {
      kind: 'id_credential',
      parsed: {
        v: 1,
        rikzenId: compactV1[1],
        qrVersion: 1,
        uidHint: compactV1[2],
        issuedAt: '',
      },
    };
  }

  // 3) Backward-compatible JSON formats (v2 and v1 cards generated earlier)
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    if (parsed && typeof parsed === 'object') {
      if (
        parsed.app === 'RIKZEN_SAFE' &&
        parsed.v === 2 &&
        typeof parsed.id === 'string' &&
        /^RKZ-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(parsed.id) &&
        typeof parsed.k === 'string' &&
        parsed.k.trim().length >= 16 &&
        !parsed.k.startsWith('fallback_token_')
      ) {
        return {
          kind: 'id_credential',
          parsed: {
            v: 2,
            rikzenId: parsed.id,
            qrVersion: typeof parsed.ver === 'number' ? parsed.ver : 1,
            qrSecretToken: parsed.k.trim(),
            issuedAt: typeof parsed.iss === 'string' ? parsed.iss : '',
          },
        };
      }

      if (
        parsed.type === 'RIKZEN_SAFE_ID' &&
        parsed.v === 1 &&
        typeof parsed.rikzenId === 'string' &&
        /^RKZ-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(parsed.rikzenId) &&
        typeof parsed.uidHint === 'string' &&
        parsed.uidHint.length >= 6
      ) {
        return {
          kind: 'id_credential',
          parsed: {
            v: 1,
            rikzenId: parsed.rikzenId,
            qrVersion: 1,
            uidHint: parsed.uidHint,
            issuedAt: typeof parsed.issuedAt === 'string' ? parsed.issuedAt : '',
          },
        };
      }
    }
  } catch {
    // Not valid JSON credential
  }

  return {
    kind: 'invalid',
    reason: 'This QR code is not a valid RIKZEN SAFE Digital ID credential.',
  };
}

export function parseQrIdentityPayload(raw: string): ParsedRikzenQr | null {
  const classified = classifyRawQrCode(raw);
  return classified.kind === 'id_credential' ? classified.parsed : null;
}

export async function generateQrDataUrl(
  profile: UserProfile,
  size = 512,
  qrSecretToken?: string | null
): Promise<string> {
  const payload = buildQrIdentityPayload(profile, qrSecretToken);
  return QRCode.toDataURL(payload, {
    width: size,
    margin: 4,
    errorCorrectionLevel: 'Q',
    color: {
      dark: '#000000',
      light: '#FFFFFF',
    },
  });
}

/**
 * Draws a mathematically crisp, integer-pixel-aligned QR code directly onto a 2D canvas.
 * Eliminates raster downscaling artifacts that break PVC card scanning.
 */
function drawCrispQrOnCanvas(
  ctx: CanvasRenderingContext2D,
  payload: string,
  x: number,
  y: number,
  boxSize: number
) {
  const qr = QRCode.create(payload, { errorCorrectionLevel: 'Q' });
  const moduleCount = qr.modules.size;
  const quiet = 4;
  const totalModules = moduleCount + quiet * 2;
  const cellPx = Math.max(2, Math.floor(boxSize / totalModules));
  const actualSize = cellPx * totalModules;
  const offsetX = Math.round(x + (boxSize - actualSize) / 2);
  const offsetY = Math.round(y + (boxSize - actualSize) / 2);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(boxSize), Math.round(boxSize));

  ctx.fillStyle = '#000000';
  for (let row = 0; row < moduleCount; row++) {
    for (let col = 0; col < moduleCount; col++) {
      if (qr.modules.get(row, col)) {
        ctx.fillRect(
          offsetX + (col + quiet) * cellPx,
          offsetY + (row + quiet) * cellPx,
          cellPx,
          cellPx
        );
      }
    }
  }
}

/**
 * Draws a true infinite-DPI vector QR code directly onto a jsPDF document (in millimeters).
 * Guarantees razor-sharp black squares on any thermal/inkjet PVC card printer.
 */
function drawVectorQrOnPdf(
  doc: jsPDF,
  payload: string,
  xMm: number,
  yMm: number,
  boxSizeMm: number
) {
  const qr = QRCode.create(payload, { errorCorrectionLevel: 'Q' });
  const moduleCount = qr.modules.size;
  const quiet = 4;
  const totalModules = moduleCount + quiet * 2;
  const cellMm = boxSizeMm / totalModules;

  // Pure white backing
  doc.setFillColor(255, 255, 255);
  doc.rect(xMm, yMm, boxSizeMm, boxSizeMm, 'F');

  // Vector black modules (with tiny 0.015mm overlap to prevent hairline white seams in PDF viewers)
  doc.setFillColor(0, 0, 0);
  const overlap = 0.015;
  for (let row = 0; row < moduleCount; row++) {
    for (let col = 0; col < moduleCount; col++) {
      if (qr.modules.get(row, col)) {
        doc.rect(
          xMm + (col + quiet) * cellMm,
          yMm + (row + quiet) * cellMm,
          cellMm + overlap,
          cellMm + overlap,
          'F'
        );
      }
    }
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawShieldEmblem(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 100;
  ctx.scale(s, s);

  ctx.fillStyle = '#EFF6FF';
  ctx.strokeStyle = '#2563EB';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(50, 8);
  ctx.lineTo(86, 22);
  ctx.lineTo(86, 52);
  ctx.quadraticCurveTo(86, 78, 50, 92);
  ctx.quadraticCurveTo(14, 78, 14, 52);
  ctx.lineTo(14, 22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(50, 48, 16, 0, Math.PI * 2);
  ctx.strokeStyle = '#C5A34A';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  ctx.fillStyle = '#2563EB';
  ctx.beginPath();
  ctx.arc(50, 45, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(47.5, 48, 5, 10);
  ctx.restore();
}

export async function renderIdCardCanvas(
  profile: UserProfile,
  side: 'front' | 'back',
  qrSecretToken?: string | null
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = PRINT_CANVAS_W;
  canvas.height = PRINT_CANVAS_H;
  const ctx = canvas.getContext('2d')!;

  const scaleX = PRINT_CANVAS_W / DESIGN_W;
  const scaleY = PRINT_CANVAS_H / DESIGN_H;
  const width = DESIGN_W;
  const height = DESIGN_H;

  ctx.save();
  ctx.scale(scaleX, scaleY);

  // Card Base with pure white background
  drawRoundedRect(ctx, 0, 0, width, height, 32);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.clip();

  // Top header band
  ctx.fillStyle = '#F5F7FA';
  ctx.fillRect(0, 0, width, 116);

  // Double border
  drawRoundedRect(ctx, 14, 14, width - 28, height - 28, 26);
  ctx.strokeStyle = '#2563EB';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  drawRoundedRect(ctx, 22, 22, width - 44, height - 44, 20);
  ctx.strokeStyle = 'rgba(197, 163, 74, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (side === 'front') {
    // Top Brand Header
    drawShieldEmblem(ctx, 48, 32, 56);
    ctx.fillStyle = '#172033';
    ctx.font = '700 30px Inter, system-ui, sans-serif';
    ctx.fillText('RIKZEN SAFE', 118, 64);
    ctx.fillStyle = '#64748B';
    ctx.font = '500 15px Inter, system-ui, sans-serif';
    ctx.fillText('Personal Digital Identity Card', 118, 90);

    ctx.fillStyle = '#C5A34A';
    ctx.font = '700 22px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(profile.rikzenId, width - 48, 64);
    ctx.fillStyle = '#64748B';
    ctx.font = '500 14px Inter, system-ui, sans-serif';
    ctx.fillText(`Issued ${profile.issuedAt}  ·  Lifetime ID`, width - 48, 90);
    ctx.textAlign = 'left';

    ctx.strokeStyle = '#E5EAF1';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(42, 116);
    ctx.lineTo(width - 42, 116);
    ctx.stroke();

    // Profile Photo (172x172)
    const photoX = 48;
    const photoY = 148;
    const photoSize = 172;
    ctx.save();
    drawRoundedRect(ctx, photoX, photoY, photoSize, photoSize, 26);
    ctx.fillStyle = '#F5F7FA';
    ctx.fill();
    ctx.clip();
    if (profile.photoDataUrl) {
      try {
        const img = await loadImage(profile.photoDataUrl);
        ctx.drawImage(img, photoX, photoY, photoSize, photoSize);
      } catch {
        ctx.fillStyle = '#2563EB';
        ctx.font = '700 68px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          profile.fullName.charAt(0).toUpperCase(),
          photoX + photoSize / 2,
          photoY + 110
        );
        ctx.textAlign = 'left';
      }
    } else {
      ctx.fillStyle = '#2563EB';
      ctx.font = '700 68px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        profile.fullName.charAt(0).toUpperCase(),
        photoX + photoSize / 2,
        photoY + 110
      );
      ctx.textAlign = 'left';
    }
    ctx.restore();
    drawRoundedRect(ctx, photoX, photoY, photoSize, photoSize, 26);
    ctx.strokeStyle = '#C5A34A';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Cardholder Info
    ctx.fillStyle = '#64748B';
    ctx.font = '600 13px Inter, system-ui, sans-serif';
    ctx.fillText('CARDHOLDER NAME', 240, 158);
    ctx.fillStyle = '#172033';
    ctx.font = '700 34px Inter, system-ui, sans-serif';
    ctx.fillText(profile.fullName.slice(0, 22), 240, 198);

    ctx.fillStyle = '#64748B';
    ctx.font = '600 13px Inter, system-ui, sans-serif';
    ctx.fillText('MOBILE NUMBER', 240, 244);
    ctx.fillStyle = '#2563EB';
    ctx.font = '700 24px monospace';
    ctx.fillText(profile.mobile || 'Not provided', 240, 276);

    ctx.fillStyle = '#64748B';
    ctx.font = '600 13px Inter, system-ui, sans-serif';
    ctx.fillText('RIKZEN SAFE ID', 240, 320);
    ctx.fillStyle = '#C5A34A';
    ctx.font = '700 25px monospace';
    ctx.fillText(profile.rikzenId, 240, 352);

    ctx.fillStyle = '#64748B';
    ctx.font = '600 13px Inter, system-ui, sans-serif';
    ctx.fillText('ISSUED ON', 240, 396);
    ctx.fillStyle = '#172033';
    ctx.font = '700 20px monospace';
    ctx.fillText(profile.issuedAt, 240, 424);

    // QR frame border (QR itself is drawn after ctx.restore() in native 600 DPI integer pixels!)
    drawRoundedRect(
      ctx,
      FRONT_QR_DESIGN_X - 8,
      FRONT_QR_DESIGN_Y - 8,
      FRONT_QR_DESIGN_SIZE + 16,
      FRONT_QR_DESIGN_SIZE + 16,
      18
    );
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#2563EB';
    ctx.font = '700 15px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      'Scan to Unlock App',
      FRONT_QR_DESIGN_X + FRONT_QR_DESIGN_SIZE / 2,
      FRONT_QR_DESIGN_Y + FRONT_QR_DESIGN_SIZE + 30
    );
    ctx.textAlign = 'left';

    // Bottom Footer Strip: Verified User Badge + Authorized Signature
    ctx.fillStyle = '#FEF3C7';
    drawRoundedRect(ctx, 48, height - 70, 174, 42, 12);
    ctx.fill();
    ctx.strokeStyle = '#FCD34D';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#92400E';
    ctx.font = '700 14px Inter, system-ui, sans-serif';
    ctx.fillText('✔ Verified Member', 62, height - 44);

    ctx.fillStyle = '#172033';
    ctx.font = '700 24px cursive';
    ctx.textAlign = 'center';
    ctx.fillText(profile.fullName, width / 2 - 20, height - 48);
    ctx.font = '500 11px Inter, system-ui, sans-serif';
    ctx.fillStyle = '#64748B';
    ctx.fillText('Authorized Signature', width / 2 - 20, height - 30);
    ctx.textAlign = 'left';

    // Restore scale and draw the QR code at native 600 DPI exact integer pixels!
    ctx.restore();
    const payload = buildQrIdentityPayload(profile, qrSecretToken);
    drawCrispQrOnCanvas(
      ctx,
      payload,
      FRONT_QR_DESIGN_X * scaleX,
      FRONT_QR_DESIGN_Y * scaleY,
      FRONT_QR_DESIGN_SIZE * scaleX
    );
  } else {
    // BACK SIDE: OFFICIAL WEBSITE QR CODE + BRANDING + TAGLINE
    drawShieldEmblem(ctx, 48, 32, 52);
    ctx.fillStyle = '#172033';
    ctx.font = '700 26px Inter, system-ui, sans-serif';
    ctx.fillText('RIKZEN SAFE', 114, 60);
    ctx.fillStyle = '#2563EB';
    ctx.font = '600 14px Inter, system-ui, sans-serif';
    ctx.fillText('Digital Identity Card', 114, 83);

    ctx.fillStyle = '#C5A34A';
    ctx.font = '700 18px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(profile.rikzenId, width - 48, 60);
    ctx.fillStyle = '#64748B';
    ctx.font = '500 13px Inter, system-ui, sans-serif';
    ctx.fillText(profile.fullName, width - 48, 83);
    ctx.textAlign = 'left';

    ctx.strokeStyle = '#E5EAF1';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(42, 108);
    ctx.lineTo(width - 42, 108);
    ctx.stroke();

    // LEFT COLUMN: Tagline, Description & Website Link
    ctx.fillStyle = '#172033';
    ctx.font = '700 20px Inter, system-ui, sans-serif';
    ctx.fillText('RIKZEN SAFE — YOUR PERSONAL DIGITAL SAFE', 52, 150);

    ctx.fillStyle = '#475569';
    ctx.font = '500 16px Inter, system-ui, sans-serif';
    const descText =
      'Your personal digital safe for managing important records, accounts and personal information securely.';
    const words = descText.split(' ');
    let line = '';
    let lineY = 190;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > 520) {
        ctx.fillText(line, 52, lineY);
        line = word;
        lineY += 24;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, 52, lineY);

    ctx.fillStyle = '#2563EB';
    ctx.font = '700 15px monospace';
    ctx.fillText('https://rikzensafe.netlify.app/', 52, lineY + 36);

    ctx.fillStyle = '#64748B';
    ctx.font = '12px monospace';
    ctx.fillText('PVC Print Size : CR80 (85.6mm × 54mm) · 600 DPI', 52, lineY + 70);
    ctx.fillText('Card Validity : Lifetime Permanent QR', 52, lineY + 90);

    // RIGHT COLUMN: OFFICIAL WEBSITE QR IMAGE
    const qrSize = 340;
    const qrX = width - 52 - qrSize;
    const qrY = 128;

    drawRoundedRect(ctx, qrX - 10, qrY - 10, qrSize + 20, qrSize + 20, 20);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#E5EAF1';
    ctx.lineWidth = 2;
    ctx.stroke();

    try {
      const websiteQrImg = await loadImage(WEBSITE_QR_ASSET_PATH);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(websiteQrImg, qrX, qrY, qrSize, qrSize);
    } catch {
      ctx.fillStyle = '#172033';
      ctx.font = '16px Inter';
      ctx.fillText('Website QR', qrX + 120, qrY + 170);
    }

    ctx.fillStyle = '#C5A34A';
    ctx.font = '700 14px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Scan to Open Official Website', qrX + qrSize / 2, qrY + qrSize + 28);
    ctx.textAlign = 'left';

    // Bottom Strip
    ctx.fillStyle = '#F5F7FA';
    ctx.fillRect(22, height - 58, width - 44, 40);
    ctx.fillStyle = '#172033';
    ctx.font = '700 13px Inter, system-ui, sans-serif';
    ctx.fillText('Card Validity : Lifetime', 42, height - 33);
    ctx.fillStyle = '#2563EB';
    ctx.textAlign = 'right';
    ctx.fillText('Secure • Smart • Reliable', width - 42, height - 33);
    ctx.textAlign = 'left';

    ctx.restore();
  }

  return canvas;
}

export async function downloadIdCardPng(
  profile: UserProfile,
  side: 'front' | 'back',
  qrSecretToken?: string | null
) {
  const canvas = await renderIdCardCanvas(profile, side, qrSecretToken);
  const dataUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `RIKZEN-SAFE-PVC-${profile.rikzenId}-${side}-600dpi.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function drawCropMarks(doc: jsPDF, x: number, y: number, w: number, h: number) {
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.2);
  const m = 3.5;
  const gap = 1.5;
  // Top-left
  doc.line(x - gap - m, y, x - gap, y);
  doc.line(x, y - gap - m, x, y - gap);
  // Top-right
  doc.line(x + w + gap, y, x + w + gap + m, y);
  doc.line(x + w, y - gap - m, x + w, y - gap);
  // Bottom-left
  doc.line(x - gap - m, y + h, x - gap, y + h);
  doc.line(x, y + h + gap, x, y + h + gap + m);
  // Bottom-right
  doc.line(x + w + gap, y + h, x + w + gap + m, y + h);
  doc.line(x + w, y + h + gap, x + w, y + h + gap + m);
}

export async function downloadIdCardPdf(
  profile: UserProfile,
  qrSecretToken?: string | null
) {
  const frontCanvas = await renderIdCardCanvas(profile, 'front', qrSecretToken);
  const backCanvas = await renderIdCardCanvas(profile, 'back', qrSecretToken);
  const payload = buildQrIdentityPayload(profile, qrSecretToken);

  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const pageW = doc.internal.pageSize.getWidth();

  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, doc.internal.pageSize.getHeight(), 'F');

  doc.setTextColor(23, 32, 51);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('RIKZEN SAFE — PVC Print-Ready Digital ID Card', pageW / 2, 20, { align: 'center' });

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `${profile.fullName} · ID: ${profile.rikzenId} · Exact CR80 PVC Size (85.6mm × 54mm) · Lifetime Fixed Vector QR`,
    pageW / 2,
    27,
    { align: 'center' }
  );

  // Exact 1:1 CR80 PVC Card Size (85.6mm × 54mm) — print at 100% Actual Size with ZERO scaling
  const cardW = PVC_CARD_WIDTH_MM;
  const cardH = PVC_CARD_HEIGHT_MM;
  const x = (pageW - cardW) / 2;

  const frontY = 44;
  doc.setTextColor(37, 99, 235);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('FRONT SIDE — CR80 PVC (85.6mm × 54mm) · Vector Unlock QR', pageW / 2, frontY - 4, {
    align: 'center',
  });
  doc.addImage(frontCanvas.toDataURL('image/png'), 'PNG', x, frontY, cardW, cardH);

  // Overlay TRUE INFINITE-DPI VECTOR QR on top of Front Card for crystal-clear PVC thermal/inkjet printing!
  const qrXmm = x + (FRONT_QR_DESIGN_X / DESIGN_W) * cardW;
  const qrYmm = frontY + (FRONT_QR_DESIGN_Y / DESIGN_H) * cardH;
  const qrSizeMm = (FRONT_QR_DESIGN_SIZE / DESIGN_W) * cardW;
  drawVectorQrOnPdf(doc, payload, qrXmm, qrYmm, qrSizeMm);
  drawCropMarks(doc, x, frontY, cardW, cardH);

  const backY = frontY + cardH + 26;
  doc.setTextColor(37, 99, 235);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('BACK SIDE — CR80 PVC (85.6mm × 54mm) · Official Website QR', pageW / 2, backY - 4, {
    align: 'center',
  });
  doc.addImage(backCanvas.toDataURL('image/png'), 'PNG', x, backY, cardW, cardH);
  drawCropMarks(doc, x, backY, cardW, cardH);

  // Print Shop Instructions Box
  const noteY = backY + cardH + 18;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(229, 234, 241);
  doc.roundedRect(24, noteY, pageW - 48, 24, 3, 3, 'FD');
  doc.setTextColor(23, 32, 51);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('PVC Card Print Instructions (Important for Best QR Scanning):', 30, noteY + 7);
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(
    '1. Print at 100% Actual Size (Do Not Fit-to-Page / Do Not Shrink) on CR80 85.6mm × 54mm PVC.',
    30,
    noteY + 13
  );
  doc.text(
    '2. Matte or light gloss lamination recommended. Front QR is pure vector black with 25% scratch recovery.',
    30,
    noteY + 19
  );

  doc.save(`RIKZEN-SAFE-PVC-ID-${profile.rikzenId}.pdf`);
}

export async function shareIdCardSafe(
  profile: UserProfile,
  qrSecretToken?: string | null
): Promise<'shared' | 'copied'> {
  const shareText = `RIKZEN SAFE Digital ID\nName: ${profile.fullName}\nID: ${profile.rikzenId}\nIssued: ${profile.issuedAt}\nOfficial Website: https://rikzensafe.netlify.app/`;

  try {
    const canvas = await renderIdCardCanvas(profile, 'front', qrSecretToken);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (blob && navigator.share) {
      const file = new File([blob], `RIKZEN-PVC-ID-${profile.rikzenId}.png`, {
        type: 'image/png',
      });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `RIKZEN SAFE ID — ${profile.fullName}`,
          text: shareText,
          files: [file],
        });
        return 'shared';
      }
      await navigator.share({
        title: `RIKZEN SAFE ID — ${profile.fullName}`,
        text: shareText,
      });
      return 'shared';
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'shared';
    }
  }

  await navigator.clipboard.writeText(shareText);
  return 'copied';
}
