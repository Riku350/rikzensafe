import { jsPDF } from 'jspdf';
import type { Project, UserSettings } from '../types';

export interface PdfSectionOptions {
  includeNetlify: boolean;
  includeAiStudio: boolean;
  includeChatGpt: boolean;
  includeFirebase: boolean;
  includeGithub: boolean;
  includeAdmin: boolean;
  includeOthers: boolean;
  includeNotes: boolean;
  includeHistory: boolean;
}

export const DEFAULT_PDF_OPTIONS: PdfSectionOptions = {
  includeNetlify: true,
  includeAiStudio: true,
  includeChatGpt: true,
  includeFirebase: true,
  includeGithub: true,
  includeAdmin: true,
  includeOthers: true,
  includeNotes: true,
  includeHistory: false,
};

// Palette matching RIKZEN SAFE WORLD royal blue / navy / gold / pure white theme
const ROYAL_BLUE: [number, number, number] = [29, 78, 216]; // #1D4ED8
const PRIMARY_BLUE: [number, number, number] = [37, 99, 235]; // #2563EB
const NAVY: [number, number, number] = [23, 32, 51]; // #172033
const SLATE: [number, number, number] = [100, 116, 139]; // #64748B
const GOLD: [number, number, number] = [197, 163, 74]; // #C5A34A
const LIGHT_BLUE_BG: [number, number, number] = [239, 246, 255]; // #EFF6FF
const SOFT_ROW_BG: [number, number, number] = [248, 250, 252]; // #F8FAFC
const BORDER_COLOR: [number, number, number] = [226, 232, 240]; // #E2E8F0

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 14;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const BOTTOM_LIMIT = PAGE_H - 22;

function sanitizeText(val?: string | null): string {
  if (!val) return '';
  // Replace unsupported control chars while keeping clean ASCII/Latin typography
  return String(val).replace(/\r\n/g, '\n').replace(/\t/g, '  ').trim();
}

/**
 * Inserts soft break opportunities inside very long unbroken tokens (such as URLs)
 * so jsPDF splitTextToSize wraps them cleanly without overflowing table cells.
 */
function wrapSafeLines(doc: jsPDF, text: string, maxWidth: number): string[] {
  const clean = sanitizeText(text);
  if (!clean) return ['-'];
  const paragraphs = clean.split('\n');
  const allLines: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      allLines.push('');
      continue;
    }
    const rawLines = doc.splitTextToSize(para, maxWidth) as string[];
    for (const rl of rawLines) {
      if (doc.getTextWidth(rl) <= maxWidth + 0.5) {
        allLines.push(rl);
      } else {
        // Hard-break long unbroken strings (e.g., long URLs or IDs)
        let current = '';
        for (const ch of rl) {
          if (doc.getTextWidth(current + ch) > maxWidth) {
            if (current) allLines.push(current);
            current = ch;
          } else {
            current += ch;
          }
        }
        if (current) allLines.push(current);
      }
    }
  }
  return allLines.length > 0 ? allLines : ['-'];
}

function formatDateDisplay(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function tryAddImage(
  doc: jsPDF,
  dataUrl: string | undefined,
  x: number,
  y: number,
  w: number,
  h: number
): boolean {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return false;
  try {
    const format = dataUrl.includes('image/png') ? 'PNG' : 'JPEG';
    doc.addImage(dataUrl, format, x, y, w, h, undefined, 'FAST');
    return true;
  } catch {
    return false;
  }
}

function hasAnyValue(values: Array<string | undefined | null>): boolean {
  return values.some((v) => Boolean(v && v.trim().length > 0));
}

export function generateProjectReportPdf(
  projects: Project[],
  options: PdfSectionOptions,
  settings: UserSettings | null,
  fileName?: string
): void {
  if (!projects || projects.length === 0) return;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const generatedOn = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const generatedTime = new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const companyName = sanitizeText(settings?.companyName) || 'RIKZEN SAFE WORLD';
  const ownerName = sanitizeText(settings?.ownerName);
  const companyContact = sanitizeText(settings?.companyContact);
  const companyEmail = sanitizeText(settings?.companyEmail);
  const companyWebsite = sanitizeText(settings?.companyWebsite);
  const companyLogo = settings?.companyLogo;

  let y = 0;

  const drawContinuationHeader = (projectTitle: string) => {
    doc.setFillColor(...ROYAL_BLUE);
    doc.rect(0, 0, PAGE_W, 13, 'F');
    doc.setFillColor(...GOLD);
    doc.rect(0, 13, PAGE_W, 0.8, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('RIKZEN SAFE WORLD  |  MY WEBSITE & PROJECT INFORMATION REPORT', MARGIN_X, 8.3);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const shortTitle = projectTitle.length > 36 ? `${projectTitle.slice(0, 35)}...` : projectTitle;
    doc.text(shortTitle, PAGE_W - MARGIN_X, 8.3, { align: 'right' });

    y = 21;
  };

  const ensureSpace = (neededHeight: number, activeProjectTitle: string) => {
    if (y + neededHeight > BOTTOM_LIMIT) {
      doc.addPage();
      drawContinuationHeader(activeProjectTitle);
    }
  };

  const drawTopReportBanner = (isMulti: boolean) => {
    // Pure white page background
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, PAGE_W, PAGE_H, 'F');

    // Royal blue executive header band
    doc.setFillColor(...ROYAL_BLUE);
    doc.rect(0, 0, PAGE_W, 38, 'F');

    // Gold accent stripe
    doc.setFillColor(...GOLD);
    doc.rect(0, 38, PAGE_W, 1.4, 'F');

    let leftTextX = MARGIN_X;
    if (companyLogo && tryAddImage(doc, companyLogo, MARGIN_X, 7, 22, 22)) {
      doc.setDrawColor(...GOLD);
      doc.setLineWidth(0.4);
      doc.roundedRect(MARGIN_X, 7, 22, 22, 2, 2, 'S');
      leftTextX = MARGIN_X + 27;
    }

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('RIKZEN SAFE WORLD', leftTextX, 13);

    doc.setFontSize(15.5);
    doc.text('MY WEBSITE & PROJECT INFORMATION REPORT', leftTextX, 22.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(219, 234, 254);
    const subtitle = isMulti
      ? `Portfolio Documentation  |  ${projects.length} Website Projects  |  Generated ${generatedOn} at ${generatedTime}`
      : `Project Technical Dossier  |  Generated ${generatedOn} at ${generatedTime}`;
    doc.text(subtitle, leftTextX, 30.5);

    y = 45;

    // Owner / Company Metadata Strip (if configured)
    const ownerParts: Array<[string, string]> = [];
    if (companyName) ownerParts.push(['Company', companyName]);
    if (ownerName) ownerParts.push(['Owner', ownerName]);
    if (companyContact) ownerParts.push(['Contact', companyContact]);
    if (companyEmail) ownerParts.push(['Email', companyEmail]);
    if (companyWebsite) ownerParts.push(['Website', companyWebsite]);

    if (ownerParts.length > 0) {
      const boxHeight = ownerParts.length > 3 ? 21 : 14;
      doc.setFillColor(...LIGHT_BLUE_BG);
      doc.setDrawColor(...BORDER_COLOR);
      doc.setLineWidth(0.3);
      doc.roundedRect(MARGIN_X, y, CONTENT_W, boxHeight, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...ROYAL_BLUE);
      doc.text('OWNER & ORGANIZATION DETAILS', MARGIN_X + 4, y + 5);

      doc.setFontSize(8.2);
      const colW = (CONTENT_W - 8) / 3;
      ownerParts.forEach(([label, val], idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const cx = MARGIN_X + 4 + col * colW;
        const cy = y + 10.5 + row * 6.5;
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...SLATE);
        doc.text(`${label}:`, cx, cy);
        const labelW = doc.getTextWidth(`${label}: `);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(...NAVY);
        const maxValW = colW - labelW - 3;
        const truncated = wrapSafeLines(doc, val, maxValW)[0] || '-';
        doc.text(truncated, cx + labelW, cy);
      });

      y += boxHeight + 5;
    }

    // Security Notice Strip (passwords excluded by default)
    doc.setFillColor(254, 252, 232); // soft gold tint
    doc.setDrawColor(...GOLD);
    doc.setLineWidth(0.3);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, 8.5, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(133, 77, 14);
    doc.text(
      'SECURITY NOTICE: Passwords, API keys, access tokens, and encrypted vault secrets are strictly excluded from this report.',
      MARGIN_X + 3.5,
      y + 5.5
    );
    y += 13;
  };

  const drawSectionHeader = (title: string, activeProjectTitle: string) => {
    ensureSpace(16, activeProjectTitle);
    doc.setFillColor(...LIGHT_BLUE_BG);
    doc.rect(MARGIN_X, y, CONTENT_W, 8, 'F');
    doc.setFillColor(...GOLD);
    doc.rect(MARGIN_X, y, 2.2, 8, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...NAVY);
    doc.text(title, MARGIN_X + 5.5, y + 5.5);

    doc.setDrawColor(...BORDER_COLOR);
    doc.setLineWidth(0.25);
    doc.line(MARGIN_X, y + 8, MARGIN_X + CONTENT_W, y + 8);
    y += 10.5;
  };

  const drawKeyValueTable = (
    rows: Array<{ label: string; value?: string | null; isMono?: boolean }>,
    activeProjectTitle: string
  ) => {
    const labelColW = 50;
    const valueColW = CONTENT_W - labelColW - 6;
    const lineHeight = 4.4;

    rows.forEach((row, idx) => {
      const displayVal = sanitizeText(row.value) || '-';
      doc.setFont(row.isMono ? 'courier' : 'helvetica', 'normal');
      doc.setFontSize(row.isMono ? 8.2 : 8.8);
      const valLines = wrapSafeLines(doc, displayVal, valueColW);
      const rowHeight = Math.max(7.5, valLines.length * lineHeight + 3.4);

      ensureSpace(rowHeight + 2, activeProjectTitle);

      // Alternating soft background
      if (idx % 2 === 1) {
        doc.setFillColor(...SOFT_ROW_BG);
        doc.rect(MARGIN_X, y, CONTENT_W, rowHeight, 'F');
      }

      // Row borders
      doc.setDrawColor(...BORDER_COLOR);
      doc.setLineWidth(0.2);
      doc.rect(MARGIN_X, y, CONTENT_W, rowHeight, 'S');
      doc.line(MARGIN_X + labelColW, y, MARGIN_X + labelColW, y + rowHeight);

      // Label
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.3);
      doc.setTextColor(...SLATE);
      doc.text(row.label, MARGIN_X + 3, y + 5);

      // Value (wrapped cleanly, never cut off)
      doc.setFont(row.isMono ? 'courier' : 'helvetica', 'normal');
      doc.setFontSize(row.isMono ? 8.2 : 8.8);
      doc.setTextColor(...NAVY);
      valLines.forEach((line, lineIdx) => {
        doc.text(line, MARGIN_X + labelColW + 3, y + 5 + lineIdx * lineHeight);
      });

      y += rowHeight;
    });

    y += 5;
  };

  // Start rendering document
  drawTopReportBanner(projects.length > 1);

  // Portfolio Index Table when multiple projects are included
  if (projects.length > 1) {
    drawSectionHeader('PORTFOLIO OVERVIEW — INCLUDED WEBSITE PROJECTS', 'Portfolio Summary');
    // Header row
    doc.setFillColor(...ROYAL_BLUE);
    doc.rect(MARGIN_X, y, CONTENT_W, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    doc.text('#', MARGIN_X + 3, y + 5);
    doc.text('Website / Project Name', MARGIN_X + 12, y + 5);
    doc.text('Primary URL', MARGIN_X + 74, y + 5);
    doc.text('Status', MARGIN_X + 142, y + 5);
    doc.text('Created', MARGIN_X + 162, y + 5);
    y += 7.5;

    projects.forEach((proj, idx) => {
      const nameLines = wrapSafeLines(doc, proj.projectName, 58);
      const urlLines = wrapSafeLines(doc, proj.websiteURL || '-', 64);
      const rowLines = Math.max(nameLines.length, urlLines.length);
      const rowH = Math.max(7.2, rowLines * 4.1 + 3);
      ensureSpace(rowH + 2, 'Portfolio Summary');

      if (idx % 2 === 1) {
        doc.setFillColor(...SOFT_ROW_BG);
        doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'F');
      }
      doc.setDrawColor(...BORDER_COLOR);
      doc.setLineWidth(0.2);
      doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'S');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(...ROYAL_BLUE);
      doc.text(String(idx + 1), MARGIN_X + 3, y + 4.8);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...NAVY);
      nameLines.forEach((l, li) => doc.text(l, MARGIN_X + 12, y + 4.8 + li * 4.1));

      doc.setFont('courier', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...PRIMARY_BLUE);
      urlLines.forEach((l, li) => doc.text(l, MARGIN_X + 74, y + 4.8 + li * 4.1));

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(...NAVY);
      doc.text((proj.status || 'development').toUpperCase(), MARGIN_X + 142, y + 4.8);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...SLATE);
      doc.text(formatDateDisplay(proj.creationDate), MARGIN_X + 162, y + 4.8);

      y += rowH;
    });

    y += 6;
  }

  // Render each project thoroughly
  projects.forEach((project, projectIdx) => {
    if (projectIdx > 0) {
      doc.addPage();
      drawContinuationHeader(project.projectName);
    }

    // Project Title Hero Header Card
    ensureSpace(26, project.projectName);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...ROYAL_BLUE);
    doc.setLineWidth(0.5);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, 22, 2, 2, 'FD');

    let textStartX = MARGIN_X + 5;
    const projectLogoSrc = project.logoImage || project.image;
    if (projectLogoSrc && tryAddImage(doc, projectLogoSrc, MARGIN_X + 4, y + 3.5, 15, 15)) {
      doc.setDrawColor(...BORDER_COLOR);
      doc.setLineWidth(0.25);
      doc.roundedRect(MARGIN_X + 4, y + 3.5, 15, 15, 1.5, 1.5, 'S');
      textStartX = MARGIN_X + 23;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.5);
    doc.setTextColor(...ROYAL_BLUE);
    const titlePrefix = projects.length > 1 ? `Project ${projectIdx + 1}: ` : '';
    const wrappedTitle = wrapSafeLines(doc, `${titlePrefix}${project.projectName}`, CONTENT_W - (textStartX - MARGIN_X) - 34);
    doc.text(wrappedTitle[0], textStartX, y + 9.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE);
    const metaLine = `${project.category || 'Web App'}  |  Status: ${(project.status || 'development').toUpperCase()}  |  Created: ${formatDateDisplay(project.creationDate)}`;
    doc.text(metaLine, textStartX, y + 16);

    // Status label on top-right
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...GOLD);
    doc.text(`ID: ${project.id.slice(0, 14)}`, MARGIN_X + CONTENT_W - 4, y + 9, { align: 'right' });

    y += 27;

    // 1. Website Information
    drawSectionHeader('1. WEBSITE & BASIC INFORMATION', project.projectName);
    drawKeyValueTable(
      [
        { label: 'Website / Project Name', value: project.projectName },
        { label: 'Website URL', value: project.websiteURL, isMono: true },
        { label: 'Category', value: project.category || 'Web App' },
        { label: 'Website Status', value: (project.status || 'development').toUpperCase() },
        { label: 'Primary Hosting', value: project.hostingPlatform || '-' },
        { label: 'Creation Date', value: formatDateDisplay(project.creationDate) },
        { label: 'Last Updated Date', value: formatDateDisplay(project.lastUpdatedDate) },
        { label: 'Website Description', value: project.description || 'No description recorded.' },
      ],
      project.projectName
    );

    // 2. Netlify Information
    if (
      options.includeNetlify &&
      project.netlify &&
      hasAnyValue([
        project.netlify.accountEmail,
        project.netlify.loginEmail,
        project.netlify.siteName,
        project.netlify.siteUrl,
        project.netlify.dashboardUrl,
        project.netlify.projectId,
        project.netlify.notes,
      ])
    ) {
      drawSectionHeader('2. NETLIFY HOSTING DETAILS', project.projectName);
      drawKeyValueTable(
        [
          { label: 'Netlify Account Gmail', value: project.netlify.accountEmail },
          { label: 'Netlify Login Email', value: project.netlify.loginEmail },
          { label: 'Netlify Website Name', value: project.netlify.siteName },
          { label: 'Netlify Site URL', value: project.netlify.siteUrl, isMono: true },
          { label: 'Netlify Dashboard URL', value: project.netlify.dashboardUrl, isMono: true },
          { label: 'Netlify Project ID', value: project.netlify.projectId, isMono: true },
          { label: 'Netlify Notes', value: project.netlify.notes },
        ],
        project.projectName
      );
    }

    // 3. Google AI Studio Information
    if (
      options.includeAiStudio &&
      project.aiStudio &&
      hasAnyValue([
        project.aiStudio.accountEmail,
        project.aiStudio.loginEmail,
        project.aiStudio.projectName,
        project.aiStudio.projectLink,
        project.aiStudio.modelUsed,
        project.aiStudio.notes,
      ])
    ) {
      drawSectionHeader('3. GOOGLE AI STUDIO DETAILS', project.projectName);
      drawKeyValueTable(
        [
          { label: 'Google AI Studio Gmail', value: project.aiStudio.accountEmail },
          { label: 'Google Account Email', value: project.aiStudio.loginEmail },
          { label: 'AI Studio Project Name', value: project.aiStudio.projectName },
          { label: 'AI Studio Project Link', value: project.aiStudio.projectLink, isMono: true },
          { label: 'AI Model Used', value: project.aiStudio.modelUsed },
          { label: 'Development Notes', value: project.aiStudio.notes },
        ],
        project.projectName
      );
    }

    // 4. ChatGPT Information
    if (
      options.includeChatGpt &&
      project.chatgpt &&
      hasAnyValue([
        project.chatgpt.accountEmail,
        project.chatgpt.loginEmail,
        project.chatgpt.modelUsed,
        project.chatgpt.projectName,
        project.chatgpt.projectLink,
        project.chatgpt.promptsUsed,
        project.chatgpt.notes,
      ])
    ) {
      drawSectionHeader('4. CHATGPT DEVELOPMENT DETAILS', project.projectName);
      drawKeyValueTable(
        [
          { label: 'ChatGPT Account Gmail', value: project.chatgpt.accountEmail },
          { label: 'ChatGPT Login Email', value: project.chatgpt.loginEmail },
          { label: 'ChatGPT Model Used', value: project.chatgpt.modelUsed },
          { label: 'ChatGPT Project Name', value: project.chatgpt.projectName },
          { label: 'ChatGPT Project Link', value: project.chatgpt.projectLink, isMono: true },
          { label: 'Prompts Used', value: project.chatgpt.promptsUsed },
          { label: 'Development Notes', value: project.chatgpt.notes },
        ],
        project.projectName
      );
    }

    // 5. Firebase Information
    if (
      options.includeFirebase &&
      project.firebase &&
      hasAnyValue([
        project.firebase.accountEmail,
        project.firebase.loginEmail,
        project.firebase.projectName,
        project.firebase.projectId,
        project.firebase.consoleLink,
        project.firebase.databaseType,
        project.firebase.storageInfo,
        project.firebase.notes,
      ])
    ) {
      drawSectionHeader('5. FIREBASE DATABASE & CLOUD DETAILS', project.projectName);
      drawKeyValueTable(
        [
          { label: 'Firebase Account Gmail', value: project.firebase.accountEmail },
          { label: 'Firebase Login Email', value: project.firebase.loginEmail },
          { label: 'Firebase Project Name', value: project.firebase.projectName },
          { label: 'Firebase Project ID', value: project.firebase.projectId, isMono: true },
          { label: 'Firebase Console Link', value: project.firebase.consoleLink, isMono: true },
          { label: 'Database Type', value: project.firebase.databaseType },
          { label: 'Storage Information', value: project.firebase.storageInfo },
          { label: 'Firebase Notes', value: project.firebase.notes },
        ],
        project.projectName
      );
    }

    // 6. GitHub Information
    if (
      options.includeGithub &&
      project.github &&
      hasAnyValue([
        project.github.accountEmail,
        project.github.username,
        project.github.repoName,
        project.github.repoUrl,
        project.github.projectLink,
        project.github.notes,
      ])
    ) {
      drawSectionHeader('6. GITHUB REPOSITORY DETAILS', project.projectName);
      drawKeyValueTable(
        [
          { label: 'GitHub Account Email', value: project.github.accountEmail },
          { label: 'GitHub Username', value: project.github.username },
          { label: 'Repository Name', value: project.github.repoName },
          { label: 'Repository URL', value: project.github.repoUrl, isMono: true },
          { label: 'GitHub Project Link', value: project.github.projectLink, isMono: true },
          { label: 'GitHub Notes', value: project.github.notes },
        ],
        project.projectName
      );
    }

    // 7. Website Admin Login (NEVER includes passwords)
    if (
      options.includeAdmin &&
      project.adminLogin &&
      hasAnyValue([
        project.adminLogin.loginUrl,
        project.adminLogin.loginEmail,
        project.adminLogin.username,
        project.adminLogin.notes,
      ])
    ) {
      drawSectionHeader('7. WEBSITE ADMIN LOGIN DETAILS (CREDENTIALS PROTECTED)', project.projectName);
      drawKeyValueTable(
        [
          { label: 'Admin Login URL', value: project.adminLogin.loginUrl, isMono: true },
          { label: 'Website Login Gmail', value: project.adminLogin.loginEmail },
          { label: 'Admin Username', value: project.adminLogin.username },
          {
            label: 'Password Reference',
            value: project.adminLogin.vaultEntryId
              ? 'Stored Encrypted in RIKZEN Secure Vault (Excluded from PDF)'
              : 'No password reference linked',
          },
          { label: 'Login Notes', value: project.adminLogin.notes },
        ],
        project.projectName
      );
    }

    // 8. Other Platforms
    if (options.includeOthers && project.otherPlatforms && project.otherPlatforms.length > 0) {
      drawSectionHeader(
        `8. OTHER CONNECTED PLATFORMS (${project.otherPlatforms.length})`,
        project.projectName
      );
      project.otherPlatforms.forEach((op, idx) => {
        ensureSpace(12, project.projectName);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(...ROYAL_BLUE);
        doc.text(`Platform ${idx + 1}: ${sanitizeText(op.name) || 'Additional Platform'}`, MARGIN_X, y + 4);
        y += 6.5;
        drawKeyValueTable(
          [
            { label: 'Platform Name', value: op.name },
            { label: 'Platform URL', value: op.url, isMono: true },
            { label: 'Account Gmail', value: op.accountEmail },
            { label: 'Login Email', value: op.loginEmail },
            { label: 'Username', value: op.username },
            { label: 'Project ID', value: op.projectId, isMono: true },
            { label: 'Notes', value: op.notes },
          ],
          project.projectName
        );
      });
    }

    // 9. Project Notes
    if (options.includeNotes && sanitizeText(project.notes)) {
      drawSectionHeader('9. PROJECT NOTES & ARCHITECTURE SUMMARY', project.projectName);
      const noteLines = wrapSafeLines(doc, project.notes, CONTENT_W - 8);
      const boxH = Math.max(12, noteLines.length * 4.5 + 7);
      ensureSpace(boxH + 4, project.projectName);
      doc.setFillColor(...SOFT_ROW_BG);
      doc.setDrawColor(...BORDER_COLOR);
      doc.setLineWidth(0.25);
      doc.roundedRect(MARGIN_X, y, CONTENT_W, boxH, 1.5, 1.5, 'FD');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      doc.setTextColor(...NAVY);
      noteLines.forEach((line, i) => {
        doc.text(line, MARGIN_X + 4, y + 5.5 + i * 4.5);
      });
      y += boxH + 5;
    }

    // 10. Project History (optional)
    if (options.includeHistory && project.history && project.history.length > 0) {
      drawSectionHeader('10. PROJECT ACTIVITY HISTORY', project.projectName);
      drawKeyValueTable(
        project.history.slice(0, 12).map((h) => ({
          label: `${formatDateDisplay(h.timestamp)} (${h.action})`,
          value: h.summary,
        })),
        project.projectName
      );
    }
  });

  // Stamp running footer & page numbers across EVERY page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...GOLD);
    doc.setLineWidth(0.4);
    doc.line(MARGIN_X, PAGE_H - 14.5, PAGE_W - MARGIN_X, PAGE_H - 14.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...NAVY);
    doc.text(`RIKZEN SAFE WORLD  |  ${companyName}`, MARGIN_X, PAGE_H - 9.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE);
    doc.text(`Generated ${generatedOn}`, PAGE_W / 2, PAGE_H - 9.5, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...ROYAL_BLUE);
    doc.text(`Page ${p} of ${totalPages}`, PAGE_W - MARGIN_X, PAGE_H - 9.5, { align: 'right' });
  }

  const safeFileName =
    fileName ||
    (projects.length === 1
      ? `${projects[0].projectName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_project_report.pdf`
      : `rikzen_safe_websites_report_${new Date().toISOString().split('T')[0]}.pdf`);

  doc.save(safeFileName);
}

export interface SimplePlatformAccount {
  id: string;
  platformName: string;
  email: string;
}

/**
 * Extracts a clean, deduplicated list of Platform Name + Account Email pairs
 * from both the simplified `otherPlatforms` list and any legacy structured platform fields
 * so existing saved projects never lose data.
 */
export function extractProjectPlatforms(project: Project): SimplePlatformAccount[] {
  const result: SimplePlatformAccount[] = [];
  const seen = new Set<string>();

  const pushEntry = (id: string, name?: string, email?: string) => {
    const cleanName = sanitizeText(name);
    const cleanEmail = sanitizeText(email);
    if (!cleanName && !cleanEmail) return;
    const key = `${cleanName.toLowerCase()}::${cleanEmail.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    result.push({
      id,
      platformName: cleanName || 'Platform',
      email: cleanEmail,
    });
  };

  if (Array.isArray(project.otherPlatforms)) {
    project.otherPlatforms.forEach((p, idx) => {
      pushEntry(p.id || `op_${idx}`, p.name, p.accountEmail || p.loginEmail);
    });
  }

  if (project.netlify && hasAnyValue([project.netlify.accountEmail, project.netlify.loginEmail, project.netlify.siteName])) {
    pushEntry('legacy_netlify', 'Netlify', project.netlify.accountEmail || project.netlify.loginEmail);
  }
  if (project.aiStudio && hasAnyValue([project.aiStudio.accountEmail, project.aiStudio.loginEmail, project.aiStudio.projectName])) {
    pushEntry('legacy_aistudio', 'Google AI Studio', project.aiStudio.accountEmail || project.aiStudio.loginEmail);
  }
  if (project.chatgpt && hasAnyValue([project.chatgpt.accountEmail, project.chatgpt.loginEmail, project.chatgpt.projectName])) {
    pushEntry('legacy_chatgpt', 'ChatGPT', project.chatgpt.accountEmail || project.chatgpt.loginEmail);
  }
  if (project.firebase && hasAnyValue([project.firebase.accountEmail, project.firebase.loginEmail, project.firebase.projectName])) {
    pushEntry('legacy_firebase', 'Firebase', project.firebase.accountEmail || project.firebase.loginEmail);
  }
  if (project.github && hasAnyValue([project.github.accountEmail, project.github.username, project.github.repoName])) {
    pushEntry('legacy_github', 'GitHub', project.github.accountEmail || project.github.username);
  }
  if (project.adminLogin && hasAnyValue([project.adminLogin.loginEmail, project.adminLogin.username])) {
    pushEntry('legacy_admin', 'Website Admin', project.adminLogin.loginEmail || project.adminLogin.username);
  }

  return result;
}

/**
 * Generates a clean, lightweight multi-page Website & Platform Accounts PDF
 * for one website or all websites. Strictly excludes passwords, API keys, and secrets.
 */
export function generateSimpleWebsitePdf(
  projects: Project[],
  settings: UserSettings | null,
  ownerFallbackName?: string
): void {
  if (!projects || projects.length === 0) return;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const generatedOn = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const companyName = sanitizeText(settings?.companyName) || 'RIKZEN SAFE WORLD';
  const ownerName = sanitizeText(settings?.ownerName) || sanitizeText(ownerFallbackName) || '';
  const contact = sanitizeText(settings?.companyContact);
  const companyLogo = settings?.companyLogo;

  let y = 0;

  const drawContHeader = () => {
    doc.setFillColor(...ROYAL_BLUE);
    doc.rect(0, 0, PAGE_W, 13, 'F');
    doc.setFillColor(...GOLD);
    doc.rect(0, 13, PAGE_W, 0.8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(`${companyName.toUpperCase()}  |  WEBSITE & PLATFORM ACCOUNTS REPORT`, MARGIN_X, 8.3);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(generatedOn, PAGE_W - MARGIN_X, 8.3, { align: 'right' });
    y = 20;
  };

  const ensureSpace = (needed: number) => {
    if (y + needed > BOTTOM_LIMIT) {
      doc.addPage();
      drawContHeader();
    }
  };

  // Pure white background
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, PAGE_W, PAGE_H, 'F');

  // Header Banner
  doc.setFillColor(...ROYAL_BLUE);
  doc.rect(0, 0, PAGE_W, 36, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 36, PAGE_W, 1.4, 'F');

  let textX = MARGIN_X;
  if (companyLogo && tryAddImage(doc, companyLogo, MARGIN_X, 7, 21, 21)) {
    doc.setDrawColor(...GOLD);
    doc.setLineWidth(0.4);
    doc.roundedRect(MARGIN_X, 7, 21, 21, 2, 2, 'S');
    textX = MARGIN_X + 26;
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(companyName.toUpperCase(), textX, 13);

  doc.setFontSize(15.5);
  doc.text('WEBSITE & PLATFORM ACCOUNTS REPORT', textX, 22);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(219, 234, 254);
  const subParts = [
    ownerName ? `Owner: ${ownerName}` : null,
    contact ? `Contact: ${contact}` : null,
    `${projects.length} ${projects.length === 1 ? 'Website' : 'Websites'}`,
    `Generated: ${generatedOn}`,
  ].filter(Boolean);
  doc.text(subParts.join('  |  '), textX, 29.5);

  y = 44;

  // Render each website cleanly
  projects.forEach((project, idx) => {
    const platforms = extractProjectPlatforms(project);
    const urlLines = wrapSafeLines(doc, project.websiteURL || '-', CONTENT_W - 10);
    const headerBlockH = 16 + urlLines.length * 4.2;

    ensureSpace(headerBlockH + 22);

    // Website Title Header Card
    doc.setFillColor(...LIGHT_BLUE_BG);
    doc.setDrawColor(...ROYAL_BLUE);
    doc.setLineWidth(0.35);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, headerBlockH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(...ROYAL_BLUE);
    const heading =
      projects.length > 1
        ? `${idx + 1}. ${sanitizeText(project.projectName)}`
        : sanitizeText(project.projectName);
    doc.text(heading.slice(0, 68), MARGIN_X + 4.5, y + 7.5);

    doc.setFont('courier', 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(...NAVY);
    urlLines.forEach((line, lIdx) => {
      doc.text(line, MARGIN_X + 4.5, y + 13.5 + lIdx * 4.2);
    });

    y += headerBlockH + 3;

    // Platform Accounts Table
    const platformColW = 62;
    const emailColW = CONTENT_W - platformColW - 6;

    doc.setFillColor(...NAVY);
    doc.rect(MARGIN_X, y, CONTENT_W, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(255, 255, 255);
    doc.text('Platform Name', MARGIN_X + 3.5, y + 5.1);
    doc.text('Associated Account Email', MARGIN_X + platformColW + 3.5, y + 5.1);
    y += 7.5;

    if (platforms.length === 0) {
      doc.setDrawColor(...BORDER_COLOR);
      doc.setLineWidth(0.2);
      doc.rect(MARGIN_X, y, CONTENT_W, 8, 'S');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.3);
      doc.setTextColor(...SLATE);
      doc.text('No platform accounts added yet.', MARGIN_X + 3.5, y + 5.4);
      y += 8;
    } else {
      platforms.forEach((p, pIdx) => {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.6);
        const nameLines = wrapSafeLines(doc, p.platformName, platformColW - 6);
        const emailLines = wrapSafeLines(doc, p.email || '-', emailColW);
        const lineCount = Math.max(nameLines.length, emailLines.length);
        const rowH = Math.max(7.6, lineCount * 4.3 + 3.2);

        ensureSpace(rowH + 2);

        if (pIdx % 2 === 1) {
          doc.setFillColor(...SOFT_ROW_BG);
          doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'F');
        }

        doc.setDrawColor(...BORDER_COLOR);
        doc.setLineWidth(0.2);
        doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'S');
        doc.line(MARGIN_X + platformColW, y, MARGIN_X + platformColW, y + rowH);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(...NAVY);
        nameLines.forEach((line, li) => {
          doc.text(line, MARGIN_X + 3.5, y + 5 + li * 4.3);
        });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.6);
        doc.setTextColor(...PRIMARY_BLUE);
        emailLines.forEach((line, li) => {
          doc.text(line, MARGIN_X + platformColW + 3.5, y + 5 + li * 4.3);
        });

        y += rowH;
      });
    }

    // Optional Notes
    if (sanitizeText(project.notes)) {
      y += 2.5;
      const noteLines = wrapSafeLines(doc, project.notes, CONTENT_W - 8);
      const noteH = Math.max(10, noteLines.length * 4.3 + 7.5);
      ensureSpace(noteH + 3);

      doc.setFillColor(...SOFT_ROW_BG);
      doc.setDrawColor(...BORDER_COLOR);
      doc.setLineWidth(0.2);
      doc.roundedRect(MARGIN_X, y, CONTENT_W, noteH, 1.5, 1.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(...SLATE);
      doc.text('NOTES', MARGIN_X + 3.5, y + 4.8);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.4);
      doc.setTextColor(...NAVY);
      noteLines.forEach((line, li) => {
        doc.text(line, MARGIN_X + 3.5, y + 9.2 + li * 4.3);
      });
      y += noteH;
    }

    y += 9;
  });

  // Footer across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...GOLD);
    doc.setLineWidth(0.35);
    doc.line(MARGIN_X, PAGE_H - 14.5, PAGE_W - MARGIN_X, PAGE_H - 14.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...NAVY);
    doc.text(`${companyName}  |  RIKZEN SAFE WORLD`, MARGIN_X, PAGE_H - 9.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE);
    doc.text('Passwords & private secrets excluded', PAGE_W / 2, PAGE_H - 9.5, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...ROYAL_BLUE);
    doc.text(`Page ${p} of ${totalPages}`, PAGE_W - MARGIN_X, PAGE_H - 9.5, { align: 'right' });
  }

  const fileName =
    projects.length === 1
      ? `${projects[0].projectName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_website_details.pdf`
      : `rikzen_safe_all_websites_${new Date().toISOString().split('T')[0]}.pdf`;

  doc.save(fileName);
}

