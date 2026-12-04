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
    return JSON.stringify({
      app: 'RIKZEN_SAFE',
      v: 2,
      id: profile.rikzenId,
      ver: profile.qrVersion || 1,
      k: secret,
      iss: profile.issuedAt,
    });
  }
  return JSON.stringify({
    v: 1,
    type: 'RIKZEN_SAFE_ID',
    rikzenId: profile.rikzenId,
    uidHint: profile.userId.slice(0, 8),
    issuedAt: profile.issuedAt,
  });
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

  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    if (parsed && typeof parsed === 'object') {
      // Version 2 cryptographic credential (required for active cards)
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

      // Legacy Version 1 structured ID card payload (only valid if account has not rotated to v2)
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
    errorCorrectionLevel: 'M',
    color: {
      dark: '#000000',
      light: '#FFFFFF',
    },
  });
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
  const width = 1080;
  const height = 681;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Card Base with soft gradient / white fill
  drawRoundedRect(ctx, 0, 0, width, height, 36);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.clip();

  // Top header band
  ctx.fillStyle = '#F5F7FA';
  ctx.fillRect(0, 0, width, 118);

  // Double border
  drawRoundedRect(ctx, 14, 14, width - 28, height - 28, 28);
  ctx.strokeStyle = '#2563EB';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  drawRoundedRect(ctx, 22, 22, width - 44, height - 44, 22);
  ctx.strokeStyle = 'rgba(197, 163, 74, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (side === 'front') {
    // Top Brand Header
    drawShieldEmblem(ctx, 48, 34, 56);
    ctx.fillStyle = '#172033';
    ctx.font = '700 30px Inter, system-ui, sans-serif';
    ctx.fillText('RIKZEN SAFE', 118, 66);
    ctx.fillStyle = '#64748B';
    ctx.font = '500 15px Inter, system-ui, sans-serif';
    ctx.fillText('Personal Digital Identity Card', 118, 92);

    ctx.fillStyle = '#C5A34A';
    ctx.font = '700 22px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(profile.rikzenId, width - 48, 66);
    ctx.fillStyle = '#64748B';
    ctx.font = '500 14px Inter, system-ui, sans-serif';
    ctx.fillText(`Issued ${profile.issuedAt}  ·  Lifetime ID`, width - 48, 92);
    ctx.textAlign = 'left';

    ctx.strokeStyle = '#E5EAF1';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(42, 118);
    ctx.lineTo(width - 42, 118);
    ctx.stroke();

    // Larger Profile Photo (176x176)
    const photoX = 52;
    const photoY = 146;
    const photoSize = 176;
    ctx.save();
    drawRoundedRect(ctx, photoX, photoY, photoSize, photoSize, 28);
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
        ctx.fillText(profile.fullName.charAt(0).toUpperCase(), photoX + photoSize / 2, photoY + 110);
        ctx.textAlign = 'left';
      }
    } else {
      ctx.fillStyle = '#2563EB';
      ctx.font = '700 68px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(profile.fullName.charAt(0).toUpperCase(), photoX + photoSize / 2, photoY + 110);
      ctx.textAlign = 'left';
    }
    ctx.restore();
    drawRoundedRect(ctx, photoX, photoY, photoSize, photoSize, 28);
    ctx.strokeStyle = '#C5A34A';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Cardholder Info (Larger Typography)
    ctx.fillStyle = '#64748B';
    ctx.font = '600 13px Inter, system-ui, sans-serif';
    ctx.fillText('CARDHOLDER NAME', 250, 156);
    ctx.fillStyle = '#172033';
    ctx.font = '700 36px Inter, system-ui, sans-serif';
    ctx.fillText(profile.fullName.slice(0, 22), 250, 198);

    ctx.fillStyle = '#64748B';
    ctx.font = '600 13px Inter, system-ui, sans-serif';
    ctx.fillText('MOBILE NUMBER', 250, 242);
    ctx.fillStyle = '#2563EB';
    ctx.font = '700 24px monospace';
    ctx.fillText(profile.mobile || '+91 98765 43210', 250, 274);

    ctx.fillStyle = '#64748B';
    ctx.font = '600 13px Inter, system-ui, sans-serif';
    ctx.fillText('RIKZEN SAFE ID', 250, 318);
    ctx.fillStyle = '#C5A34A';
    ctx.font = '700 26px monospace';
    ctx.fillText(profile.rikzenId, 250, 350);

    ctx.fillStyle = '#64748B';
    ctx.font = '600 13px Inter, system-ui, sans-serif';
    ctx.fillText('ISSUED ON', 250, 392);
    ctx.fillStyle = '#172033';
    ctx.font = '700 20px monospace';
    ctx.fillText(profile.issuedAt, 250, 420);

    // RIGHT COLUMN: LARGE SECURE UNLOCK QR CODE
    const qrSize = 340;
    const qrX = width - 52 - qrSize;
    const qrY = 135;
    const qrDataUrl = await generateQrDataUrl(profile, 512, qrSecretToken);
    const qrImg = await loadImage(qrDataUrl);

    drawRoundedRect(ctx, qrX - 10, qrY - 10, qrSize + 20, qrSize + 20, 20);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#E5EAF1';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
    ctx.imageSmoothingEnabled = true;

    ctx.fillStyle = '#2563EB';
    ctx.font = '700 14px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Scan to Unlock App', qrX + qrSize / 2, qrY + qrSize + 28);
    ctx.textAlign = 'left';

    // Bottom Footer Strip: Verified User Badge + Authorized Signature
    ctx.fillStyle = '#FEF3C7';
    drawRoundedRect(ctx, 48, height - 70, 160, 42, 12);
    ctx.fill();
    ctx.strokeStyle = '#FCD34D';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#92400E';
    ctx.font = '700 14px Inter, system-ui, sans-serif';
    ctx.fillText('✔ Verified User', 64, height - 44);

    ctx.fillStyle = '#172033';
    ctx.font = '700 24px cursive';
    ctx.textAlign = 'center';
    ctx.fillText(profile.fullName, width / 2 + 30, height - 48);
    ctx.font = '500 11px Inter, system-ui, sans-serif';
    ctx.fillStyle = '#64748B';
    ctx.fillText('Authorized Signature', width / 2 + 30, height - 30);
    ctx.textAlign = 'left';
  } else {
    // BACK SIDE: OFFICIAL WEBSITE QR CODE + BRANDING + TAGLINE
    drawShieldEmblem(ctx, 48, 34, 52);
    ctx.fillStyle = '#172033';
    ctx.font = '700 26px Inter, system-ui, sans-serif';
    ctx.fillText('RIKZEN SAFE', 114, 62);
    ctx.fillStyle = '#2563EB';
    ctx.font = '600 14px Inter, system-ui, sans-serif';
    ctx.fillText('Digital Identity Card', 114, 85);

    ctx.fillStyle = '#C5A34A';
    ctx.font = '700 18px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(profile.rikzenId, width - 48, 62);
    ctx.fillStyle = '#64748B';
    ctx.font = '500 13px Inter, system-ui, sans-serif';
    ctx.fillText(profile.fullName, width - 48, 85);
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
    const descText = 'Your personal digital safe for managing important records, accounts and personal information securely.';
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
    ctx.fillText('Developed With : Google AI Studio | AI Model : Gemini', 52, lineY + 70);
    ctx.fillText('Prompt Source : ChatGPT', 52, lineY + 90);

    // RIGHT COLUMN: EXACT UPLOADED WEBSITE QR IMAGE
    const qrSize = 340;
    const qrX = width - 52 - qrSize;
    const qrY = 125;

    drawRoundedRect(ctx, qrX - 10, qrY - 10, qrSize + 20, qrSize + 20, 20);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#E5EAF1';
    ctx.lineWidth = 2;
    ctx.stroke();

    try {
      const websiteQrImg = await loadImage(WEBSITE_QR_ASSET_PATH);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(websiteQrImg, qrX, qrY, qrSize, qrSize);
      ctx.imageSmoothingEnabled = true;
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
  a.download = `RIKZEN-SAFE-ID-${profile.rikzenId}-${side}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function downloadIdCardPdf(
  profile: UserProfile,
  qrSecretToken?: string | null
) {
  const frontCanvas = await renderIdCardCanvas(profile, 'front', qrSecretToken);
  const backCanvas = await renderIdCardCanvas(profile, 'back', qrSecretToken);

  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const pageW = doc.internal.pageSize.getWidth();

  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, doc.internal.pageSize.getHeight(), 'F');

  doc.setTextColor(23, 32, 51);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('RIKZEN SAFE — Digital Identity Card', pageW / 2, 22, { align: 'center' });

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `${profile.fullName} · ID: ${profile.rikzenId} · Lifetime Fixed QR · Exact 85.6mm × 54mm Wallet Size`,
    pageW / 2,
    29,
    { align: 'center' }
  );

  const cardW = 140;
  const cardH = Number(((54 / 85.6) * cardW).toFixed(2));
  const x = (pageW - cardW) / 2;

  doc.setTextColor(37, 99, 235);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('FRONT SIDE (App Unlock QR)', x, 42);
  doc.addImage(frontCanvas.toDataURL('image/png'), 'PNG', x, 45, cardW, cardH);

  doc.text('BACK SIDE (Official Website QR)', x, 58 + cardH);
  doc.addImage(backCanvas.toDataURL('image/png'), 'PNG', x, 61 + cardH, cardW, cardH);

  doc.save(`RIKZEN-SAFE-ID-${profile.rikzenId}.pdf`);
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
      const file = new File([blob], `RIKZEN-ID-${profile.rikzenId}.png`, { type: 'image/png' });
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
