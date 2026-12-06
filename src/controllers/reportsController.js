import PDFDocument from 'pdfkit';
import { Booking } from '../models/Booking.js';
import { Category } from '../models/Category.js';
import { Payment } from '../models/Payment.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { User } from '../models/User.js';
import { AppError, asyncHandler } from '../utils/errors.js';

function toCsvCell(val) {
  const str = String(val ?? '').replace(/"/g, '""');
  return `"${str}"`;
}

function buildCsv(headers, rows) {
  const headLine = headers.map(toCsvCell).join(',');
  const bodyLines = rows.map((row) => row.map(toCsvCell).join(','));
  return [headLine, ...bodyLines].join('\n');
}

async function getReportDataset(type) {
  if (type === 'bookings') {
    const bookings = await Booking.find()
      .populate('customer', 'name email')
      .populate('provider', 'name')
      .populate('service', 'title')
      .populate('category', 'name')
      .sort({ createdAt: -1 })
      .limit(500);
    return {
      title: 'Sahulat Bookings Report',
      headers: ['Tracking #', 'Service', 'Category', 'Customer', 'Provider', 'Area', 'Date', 'Price (PKR)', 'Payment', 'Status'],
      rows: bookings.map((b) => [
        b.trackingNumber,
        b.service?.title || '-',
        b.category?.name || '-',
        b.customer?.name || '-',
        b.provider?.name || '-',
        `${b.area}, ${b.city}`,
        `${b.bookingDate} ${b.bookingTime}`,
        b.price,
        b.paymentStatus,
        b.bookingStatus,
      ]),
    };
  }

  if (type === 'payments' || type === 'revenue') {
    const payments = await Payment.find()
      .populate('booking', 'trackingNumber area city')
      .populate('customer', 'name email')
      .populate('provider', 'name')
      .sort({ paidAt: -1 })
      .limit(500);
    return {
      title: type === 'revenue' ? 'Sahulat Simulated Revenue Report' : 'Sahulat Payments Report',
      headers: ['Receipt #', 'Booking #', 'Customer', 'Provider', 'Amount (PKR)', 'Method', 'Status', 'Reference', 'Paid At'],
      rows: payments.map((p) => [
        p.receiptNumber,
        p.booking?.trackingNumber || '-',
        p.customer?.name || '-',
        p.provider?.name || '-',
        p.amount,
        p.paymentMethod,
        p.status,
        p.transactionReference,
        new Date(p.paidAt).toISOString().slice(0, 19).replace('T', ' '),
      ]),
    };
  }

  if (type === 'providers') {
    const providers = await ProviderProfile.find()
      .populate('user', 'name email city')
      .sort({ completedJobsCount: -1 });
    return {
      title: 'Sahulat Provider Performance Report',
      headers: ['Business Name', 'Specialist', 'City', 'Verification', 'Avg Rating', 'Reviews', 'Completed Jobs'],
      rows: providers.map((p) => [
        p.businessName,
        p.user?.name || '-',
        p.city,
        p.verificationStatus,
        p.averageRating.toFixed(2),
        p.reviewCount,
        p.completedJobsCount,
      ]),
    };
  }

  if (type === 'customers') {
    const customers = await User.find({ role: 'customer' }).sort({ createdAt: -1 }).limit(500);
    const counts = await Booking.aggregate([
      { $group: { _id: '$customer', bookings: { $sum: 1 }, totalSpent: { $sum: '$price' } } },
    ]);
    const map = new Map(counts.map((c) => [String(c._id), c]));
    return {
      title: 'Sahulat Customer Activity Report',
      headers: ['Name', 'Email', 'City', 'Area', 'Total Bookings', 'Estimated Spend (PKR)', 'Status'],
      rows: customers.map((c) => {
        const stat = map.get(String(c._id)) || { bookings: 0, totalSpent: 0 };
        return [c.name, c.email, c.city, c.area, stat.bookings, stat.totalSpent, c.isActive ? 'Active' : 'Suspended'];
      }),
    };
  }

  if (type === 'categories') {
    const cats = await Category.find().sort({ sortOrder: 1 });
    const counts = await Booking.aggregate([
      { $group: { _id: '$category', bookings: { $sum: 1 }, revenue: { $sum: '$price' } } },
    ]);
    const map = new Map(counts.map((c) => [String(c._id), c]));
    return {
      title: 'Sahulat Service Categories Report',
      headers: ['Category', 'Pillar', 'Slug', 'Total Bookings', 'Total Volume (PKR)', 'Active'],
      rows: cats.map((c) => {
        const stat = map.get(String(c._id)) || { bookings: 0, revenue: 0 };
        return [c.name, c.pillar, c.slug, stat.bookings, stat.revenue, c.isActive ? 'Yes' : 'No'];
      }),
    };
  }

  throw new AppError('Unsupported report type.', 400, 'INVALID_REPORT_TYPE');
}

export const getReportPreview = asyncHandler(async (req, res) => {
  const type = String(req.query.type || 'bookings').toLowerCase();
  const dataset = await getReportDataset(type);
  res.json({ success: true, ...dataset });
});

export const exportReportCsv = asyncHandler(async (req, res) => {
  const type = String(req.query.type || 'bookings').toLowerCase();
  const dataset = await getReportDataset(type);
  const csv = buildCsv(dataset.headers, dataset.rows);

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="sahulat-${type}-report.csv"`);
  res.send(csv);
});

export const exportReportPdf = asyncHandler(async (req, res) => {
  const type = String(req.query.type || 'bookings').toLowerCase();
  const dataset = await getReportDataset(type);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="sahulat-${type}-report.pdf"`);

  const doc = new PDFDocument({ margin: 40, size: 'A4', layout: 'landscape' });
  doc.pipe(res);

  doc.fontSize(18).fillColor('#087F5B').text(dataset.title, { align: 'left' });
  doc.fontSize(10).fillColor('#475569').text(`Generated: ${new Date().toISOString()} · Sahulat – One App for Everyday Services`);
  doc.moveDown(1);

  doc.fontSize(9).fillColor('#0F172A').text(dataset.headers.join('  |  '));
  doc.moveTo(40, doc.y + 4).lineTo(800, doc.y + 4).stroke('#CBD5E1');
  doc.moveDown(0.5);

  for (const row of dataset.rows.slice(0, 100)) {
    doc.fontSize(8.5).fillColor('#1E293B').text(row.map((c) => String(c ?? '')).join('  |  '));
    doc.moveDown(0.25);
  }

  doc.end();
});
