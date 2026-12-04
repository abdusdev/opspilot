import PDFDocument from 'pdfkit';
import type { Order } from './order';

const INK = '#14213d';
const SOFT = '#4a5670';
const LINE = '#d8dde6';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const day = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });

/** Left edge, width and alignment of each column, in points on an A4 page. */
const COLUMNS = [
  { x: 50, width: 255, align: 'left' },
  { x: 315, width: 55, align: 'right' },
  { x: 380, width: 75, align: 'right' },
  { x: 465, width: 80, align: 'right' },
] as const;

/** A one-page invoice for a paid order (more pages if the order is very long). */
export function renderInvoice(order: Order): Promise<Buffer> {
  const pdf = new PDFDocument({ size: 'A4', margin: 50, info: { Title: `ShopLite invoice ${order.id}` } });
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    pdf.on('data', (chunk: Buffer) => chunks.push(chunk));
    pdf.on('end', () => resolve(Buffer.concat(chunks)));
    pdf.on('error', reject);
  });

  pdf.fillColor(INK).font('Helvetica-Bold').fontSize(24).text('ShopLite');
  pdf.moveDown(1).fontSize(15).text(`Invoice for order #${order.id}`);
  pdf.font('Helvetica').fontSize(11).text(`Date: ${day.format(new Date(order.createdAt))}`).text('Status: Paid');
  pdf.moveDown(1.5);

  let y = pdf.y;
  const row = (cells: string[], bold = false) => {
    if (y > 740) {
      pdf.addPage();
      y = 50;
    }
    pdf.font(bold ? 'Helvetica-Bold' : 'Helvetica').fillColor(INK);
    let bottom = y;
    cells.forEach((cell, index) => {
      const { x, width, align } = COLUMNS[index];
      pdf.text(cell, x, y, { width, align });
      bottom = Math.max(bottom, pdf.y);
    });
    y = bottom + 10;
    pdf.moveTo(50, y - 5).lineTo(545, y - 5).strokeColor(LINE).stroke();
  };

  row(['Item', 'Quantity', 'Unit price', 'Amount'], true);
  for (const item of order.items) {
    row([item.name, String(item.quantity), money.format(item.unitPriceCents / 100), money.format((item.unitPriceCents * item.quantity) / 100)]);
  }
  row(['Total', '', '', money.format(order.totalCents / 100)], true);

  pdf
    .font('Helvetica')
    .fontSize(9)
    .fillColor(SOFT)
    .text('Payment was simulated. No money changed hands, and this is not a tax invoice.', 50, y + 10);
  pdf.end();
  return finished;
}
