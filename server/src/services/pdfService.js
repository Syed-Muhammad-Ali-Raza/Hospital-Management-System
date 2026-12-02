import PDFDocument from 'pdfkit';
import { query } from '../config/db.js';

const ACCENT = '#047764';
const DARK = '#0f172a';
const MUTED = '#64748b';
const LIGHT = '#f1f5f9';
const BORDER = '#e2e8f0';

export async function getHospitalSettings() {
  const { rows } = await query('SELECT * FROM hospital_settings WHERE id = 1');
  return rows[0] || { name: 'Hospital Management System', currency: 'USD' };
}

function streamDocument(res, doc, filename) {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${filename.replace(/[^a-z0-9._-]/gi, '-')}"`);
  doc.pipe(res);
  doc.end();
}

function drawHeader(doc, settings, title, subtitle) {
  const pageWidth = doc.page.width;
  doc.rect(0, 0, pageWidth, 8).fill(ACCENT);
  doc.font('Helvetica-Bold').fontSize(19).fillColor(DARK).text(settings.name || 'Hospital', 45, 30, { width: pageWidth - 90 });
  doc.font('Helvetica').fontSize(8.5).fillColor(MUTED);
  const addressLine = [settings.address, settings.city, settings.country].filter(Boolean).join(', ');
  doc.text(addressLine || 'Hospital address', 45, 55, { width: pageWidth - 90 });
  doc.text(
    [settings.phone ? `Phone: ${settings.phone}` : '', settings.email ? `Email: ${settings.email}` : '', settings.registration_no ? `Reg: ${settings.registration_no}` : ''].filter(Boolean).join('   |   '),
    45, 68, { width: pageWidth - 90 },
  );
  doc.moveTo(45, 86).lineTo(pageWidth - 45, 86).strokeColor(BORDER).lineWidth(1).stroke();
  doc.font('Helvetica-Bold').fontSize(15).fillColor(DARK).text(title, 45, 100);
  if (subtitle) {
    doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(subtitle, 45, 121);
  }
  return 148;
}

function drawTable(doc, columns, rows, startY) {
  const margin = 45;
  const tableWidth = doc.page.width - margin * 2;
  const totalWeight = columns.reduce((sum, column) => sum + (column.width || 1), 0);
  const widths = columns.map((column) => ((column.width || 1) / totalWeight) * tableWidth);
  let y = startY;

  const drawHead = () => {
    doc.rect(margin, y, tableWidth, 24).fill(ACCENT);
    let x = margin;
    doc.font('Helvetica-Bold').fontSize(8).fillColor('#ffffff');
    columns.forEach((column, index) => {
      doc.text(column.label, x + 5, y + 8, { width: widths[index] - 10, align: column.align || 'left', lineBreak: false });
      x += widths[index];
    });
    y += 24;
  };

  drawHead();
  doc.font('Helvetica').fontSize(8).fillColor(DARK);

  rows.forEach((row, rowIndex) => {
    const rowHeight = 23;
    if (y + rowHeight > doc.page.height - 70) {
      doc.addPage();
      y = 45;
      drawHead();
      doc.font('Helvetica').fontSize(8).fillColor(DARK);
    }
    if (rowIndex % 2 === 0) {
      doc.rect(margin, y, tableWidth, rowHeight).fill('#f8fafc');
    }
    let x = margin;
    columns.forEach((column, index) => {
      const value = row[index] === null || row[index] === undefined ? '' : String(row[index]);
      doc.fillColor(DARK).text(value, x + 5, y + 8, {
        width: widths[index] - 10,
        align: column.align || 'left',
        lineBreak: false,
        ellipsis: true,
      });
      x += widths[index];
    });
    y += rowHeight;
    doc.moveTo(margin, y).lineTo(margin + tableWidth, y).strokeColor(BORDER).lineWidth(0.5).stroke();
  });
  return y + 12;
}

function drawFooter(doc, settings, footer) {
  const range = doc.bufferedPageRange();
  for (let index = range.start; index < range.start + range.count; index += 1) {
    doc.switchToPage(index);
    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;
    doc.font('Helvetica').fontSize(7.5).fillColor(MUTED);
    doc.text(footer || settings.invoice_footer || 'This is a computer-generated document.', 45, pageHeight - 48, {
      width: pageWidth - 90,
      align: 'center',
      lineBreak: false,
    });
    doc.text(`Page ${index + 1} of ${range.count}`, pageWidth - 100, pageHeight - 30, { width: 55, align: 'right' });
    doc.text(settings.name || '', 45, pageHeight - 30, { width: 300, lineBreak: false });
  }
}

export async function genericPdf({ res, title, subtitle, metaLines = [], columns, rows, totals = [], filename = 'report.pdf', footer }) {
  const settings = await getHospitalSettings();
  const doc = new PDFDocument({ size: 'A4', margin: 45, bufferPages: true });
  let y = drawHeader(doc, settings, title, subtitle);
  if (metaLines.length) {
    doc.font('Helvetica').fontSize(9).fillColor(DARK);
    metaLines.forEach((line) => {
      doc.text(line, 45, y, { width: doc.page.width - 90 });
      y += 14;
    });
    y += 8;
  }
  y = drawTable(doc, columns, rows, y);
  if (totals.length) {
    doc.font('Helvetica-Bold').fontSize(9).fillColor(DARK);
    totals.forEach((line) => {
      doc.text(line, 45, y, { width: doc.page.width - 90, align: 'right' });
      y += 15;
    });
  }
  drawFooter(doc, settings, footer);
  streamDocument(res, doc, filename);
  return doc;
}

export async function invoicePdf(res, invoice) {
  const settings = await getHospitalSettings();
  const doc = new PDFDocument({ size: 'A4', margin: 45, bufferPages: true });
  let y = drawHeader(doc, settings, 'INVOICE', `Invoice No: ${invoice.invoice_no}`);

  const left = [
    `Invoice date: ${String(invoice.invoice_date).slice(0, 10)}`,
    `Due date: ${invoice.due_date ? String(invoice.due_date).slice(0, 10) : '-'}`,
    `Status: ${invoice.status.toUpperCase()}`,
  ];
  const right = [
    `Patient: ${invoice.patient_name}`,
    `Patient ID: ${invoice.patient_code}`,
    `Phone: ${invoice.patient_phone || '-'}`,
  ];
  doc.font('Helvetica-Bold').fontSize(9).fillColor(DARK).text('Billing details', 45, y);
  doc.text('Patient details', 320, y);
  doc.font('Helvetica').fontSize(8.5).fillColor(MUTED);
  left.forEach((line, index) => doc.text(line, 45, y + 16 + index * 13));
  right.forEach((line, index) => doc.text(line, 320, y + 16 + index * 13));
  y += 68;

  y = drawTable(doc, [
    { label: 'Type', width: 1.1 },
    { label: 'Description', width: 3.8 },
    { label: 'Qty', width: 0.6, align: 'right' },
    { label: 'Unit price', width: 1, align: 'right' },
    { label: 'Total', width: 1, align: 'right' },
  ], invoice.items.map((item) => [
    item.item_type,
    item.description,
    Number(item.quantity),
    `${settings.currency} ${Number(item.unit_price).toFixed(2)}`,
    `${settings.currency} ${Number(item.total).toFixed(2)}`,
  ]), y);

  const totals = [
    `Subtotal: ${settings.currency} ${Number(invoice.subtotal).toFixed(2)}`,
    `Discount: -${settings.currency} ${Number(invoice.discount).toFixed(2)}`,
    `Tax: ${settings.currency} ${Number(invoice.tax).toFixed(2)}`,
    `Insurance coverage: -${settings.currency} ${Number(invoice.insurance_coverage).toFixed(2)}`,
    `Total: ${settings.currency} ${Number(invoice.total).toFixed(2)}`,
    `Paid: ${settings.currency} ${Number(invoice.paid_amount).toFixed(2)}`,
    `Balance due: ${settings.currency} ${Number(invoice.balance).toFixed(2)}`,
  ];
  doc.font('Helvetica-Bold').fontSize(9).fillColor(DARK);
  totals.forEach((line) => {
    doc.text(line, 330, y, { width: doc.page.width - 375, align: 'right' });
    y += 15;
  });

  if (invoice.payments?.length) {
    y += 15;
    doc.font('Helvetica-Bold').fontSize(9).fillColor(DARK).text('Payments received', 45, y);
    y += 16;
    doc.font('Helvetica').fontSize(8.5).fillColor(MUTED);
    invoice.payments.forEach((payment) => {
      doc.text(`${String(payment.paid_at).slice(0, 16).replace('T', ' ')}  |  ${payment.receipt_no}  |  ${payment.method}  |  ${settings.currency} ${Number(payment.amount).toFixed(2)}`, 45, y);
      y += 13;
    });
  }

  if (invoice.notes) {
    y += 12;
    doc.font('Helvetica-Oblique').fontSize(8.5).fillColor(MUTED).text(`Notes: ${invoice.notes}`, 45, y, { width: doc.page.width - 90 });
  }

  drawFooter(doc, settings, settings.invoice_footer);
  streamDocument(res, doc, `${invoice.invoice_no}.pdf`);
}

export async function labReportPdf(res, request) {
  const settings = await getHospitalSettings();
  const doc = new PDFDocument({ size: 'A4', margin: 45, bufferPages: true });
  let y = drawHeader(doc, settings, 'LABORATORY REPORT', `Request No: ${request.request_no}`);

  doc.font('Helvetica').fontSize(9).fillColor(DARK);
  const meta = [
    `Patient: ${request.patient_name}   (${request.patient_code})`,
    `Gender: ${request.patient_gender || '-'}   Date of birth: ${request.patient_dob ? String(request.patient_dob).slice(0, 10) : '-'}`,
    `Referring doctor: ${request.doctor_name}`,
    `Requested: ${String(request.requested_at).slice(0, 16).replace('T', ' ')}   Status: ${request.status}`,
  ];
  meta.forEach((line) => {
    doc.text(line, 45, y, { width: doc.page.width - 90 });
    y += 14;
  });
  y += 8;

  y = drawTable(doc, [
    { label: 'Test', width: 2.3 },
    { label: 'Sample', width: 1 },
    { label: 'Result', width: 1.3 },
    { label: 'Reference range', width: 1.5 },
    { label: 'Flag', width: 0.8 },
  ], request.items.map((item) => [
    `${item.test_name}${item.test_code ? ` (${item.test_code})` : ''}`,
    item.sample_type || '-',
    item.result_value || 'Pending',
    `${item.normal_range || '-'} ${item.unit || ''}`.trim(),
    item.result_flag || '-',
  ]), y);

  doc.font('Helvetica-Bold').fontSize(9).fillColor(DARK).text('Notes', 45, y);
  doc.font('Helvetica').fontSize(8.5).fillColor(MUTED).text(request.notes || 'No additional notes.', 45, y + 15, { width: doc.page.width - 90 });

  y += 70;
  doc.moveTo(330, y).lineTo(500, y).strokeColor(BORDER).stroke();
  doc.font('Helvetica').fontSize(8).fillColor(MUTED).text('Authorized laboratory signature', 330, y + 6, { width: 170, align: 'center' });

  drawFooter(doc, settings, 'Laboratory results should be interpreted by a qualified healthcare professional.');
  streamDocument(res, doc, `${request.request_no}.pdf`);
}
