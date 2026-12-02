import { jsPDF } from 'jspdf';
import type { UdharReminder } from '../types';

export function generateUdharPdfStatement(records: UdharReminder[], companyName = 'RIKZEN SAFE WORLD') {
  const doc = new jsPDF();
  
  // Header
  doc.setFillColor(37, 99, 235); // Royal blue
  doc.rect(0, 0, 210, 35, 'F');
  
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(companyName.toUpperCase(), 15, 18);
  
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.text('NORMAL UDHAR & COLLECTION STATEMENT', 15, 27);
  
  // Date & Summary
  doc.setTextColor(23, 32, 51);
  doc.setFontSize(10);
  doc.text(`Generated On: ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`, 15, 45);
  
  let totalPending = 0;
  let totalSettled = 0;
  for (const r of records) {
    if (r.status === 'pending') totalPending += r.amount;
    else totalSettled += r.amount;
  }
  
  doc.text(`Total Pending: ₹${totalPending.toLocaleString('en-IN')}`, 15, 53);
  doc.text(`Total Settled: ₹${totalSettled.toLocaleString('en-IN')}`, 110, 53);
  
  // Table Header
  let y = 65;
  doc.setFillColor(245, 247, 250);
  doc.rect(15, y, 180, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('Person Name', 18, y + 6);
  doc.text('Mobile', 70, y + 6);
  doc.text('Amount (₹)', 105, y + 6);
  doc.text('Return Date', 135, y + 6);
  doc.text('Status', 170, y + 6);
  
  y += 12;
  doc.setFont('helvetica', 'normal');
  
  for (const r of records) {
    if (y > 270) {
      doc.addPage();
      y = 20;
    }
    doc.text(r.personName.slice(0, 22), 18, y);
    doc.text(r.mobile || '-', 70, y);
    doc.text(`₹${r.amount.toLocaleString('en-IN')}`, 105, y);
    doc.text(r.returnDate || '-', 135, y);
    doc.text(r.status.toUpperCase(), 170, y);
    
    y += 8;
    doc.setDrawColor(229, 234, 241);
    doc.line(15, y - 2, 195, y - 2);
  }
  
  // Footer
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('RIKZEN SAFE WORLD — Secure Digital Ledger & Reminders', 15, 285);
  
  doc.save('rikzen_safe_udhar_statement.pdf');
}
