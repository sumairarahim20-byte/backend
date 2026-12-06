import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { connectMongo } from './db.ts';
import {
  BookingHistoryModel,
  BookingModel,
  CategoryModel,
  NotificationModel,
  PaymentModel,
  ProviderProfileModel,
  ReviewModel,
  ServiceModel,
  UserModel,
  WalletModel,
  WalletTransactionModel,
} from './models.ts';

function getJwtSecret(): string {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim()) {
    return process.env.JWT_SECRET.trim();
  }
  const g = globalThis as typeof globalThis & { __sahulatEphemeralJwtSecret?: string };
  if (!g.__sahulatEphemeralJwtSecret) {
    g.__sahulatEphemeralJwtSecret = crypto.randomBytes(32).toString('hex');
  }
  return g.__sahulatEphemeralJwtSecret;
}

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ---------- In-memory fallback store (used when MONGODB_URI is not configured) ----------

interface MemCategory {
  _id: string;
  name: string;
  nameUr: string;
  slug: string;
  pillar: 'Home' | 'Health' | 'Education' | 'Other';
  isActive: boolean;
}

interface MemService {
  _id: string;
  title: string;
  titleUr: string;
  slug: string;
  description: string;
  descriptionUr: string;
  category: MemCategory;
  basePrice: number;
  durationMinutes: number;
  featured: boolean;
  areas: string[];
  imageUrl: string;
}

interface MemUser {
  _id: string;
  name: string;
  email: string;
  password: string;
  role: 'customer' | 'provider' | 'admin';
  phone: string;
  city: string;
  area: string;
  address: string;
  preferredLanguage: 'en' | 'ur';
  isActive: boolean;
}

interface MemProviderDoc {
  _id: string;
  docType: string;
  originalName: string;
  size: number;
  storageType: string;
  uploadedAt: string;
}

interface MemAvailabilityDay {
  dayOfWeek: number;
  isAvailableDay: boolean;
  slots: { startTime: string; endTime: string; isAvailable: boolean }[];
}

interface MemProviderProfile {
  _id: string;
  user: MemUser;
  businessName: string;
  bio: string;
  experienceYears: number;
  cnicMasked: string;
  city: string;
  operatingAreas: string[];
  verificationStatus: 'Pending' | 'Approved' | 'Rejected';
  rejectionReason?: string;
  averageRating: number;
  reviewCount: number;
  completedJobsCount: number;
  categories: MemCategory[];
  services: MemService[];
  documents: MemProviderDoc[];
  availability: MemAvailabilityDay[];
}

interface MemWallet {
  _id: string;
  user: MemUser;
  balance: number;
  isFrozen: boolean;
}

interface MemWalletTx {
  _id: string;
  userId: string;
  reference: string;
  type: 'Credit' | 'Debit' | 'Refund';
  description: string;
  amount: number;
  balanceAfter: number;
  createdAt: string;
}

interface MemBooking {
  _id: string;
  trackingNumber: string;
  publicTrackingToken: string;
  service: MemService;
  customer: MemUser;
  provider: MemUser;
  description: string;
  address: string;
  area: string;
  city: string;
  bookingDate: string;
  bookingTime: string;
  price: number;
  bookingStatus: 'Requested' | 'Accepted' | 'On the way' | 'In Progress' | 'Completed' | 'Cancelled';
  paymentStatus: 'Unpaid' | 'Paid' | 'Refunded';
  createdAt: string;
}

interface MemHistory {
  _id: string;
  bookingId: string;
  previousStatus: string | null;
  newStatus: string;
  note: string;
  updatedByRole: 'customer' | 'provider' | 'admin' | 'system';
  updatedBy: { _id: string; name: string };
  timestamp: string;
}

interface MemPayment {
  _id: string;
  receiptNumber: string;
  transactionReference: string;
  idempotencyKey: string;
  booking: MemBooking;
  customer: MemUser;
  provider: MemUser;
  amount: number;
  status: 'Paid' | 'Refunded';
  paidAt: string;
}

interface MemReview {
  _id: string;
  booking: MemBooking;
  service: MemService;
  customer: MemUser;
  provider: MemUser;
  rating: number;
  comment: string;
  createdAt: string;
}

interface MemNotification {
  _id: string;
  userId: string;
  title: string;
  message: string;
  isRead: boolean;
  relatedBooking?: string;
  createdAt: string;
}

const memCategories: MemCategory[] = [
  { _id: 'cat-1', name: 'AC & HVAC Care', nameUr: 'اے سی اور ایچ وی اے سی', slug: 'ac-hvac', pillar: 'Home', isActive: true },
  { _id: 'cat-2', name: 'Electrical Wiring', nameUr: 'الیکٹریکل وائرنگ', slug: 'electrical', pillar: 'Home', isActive: true },
  { _id: 'cat-3', name: 'Plumbing & Leak Fix', nameUr: 'پلمبنگ اور لیک فکس', slug: 'plumbing', pillar: 'Home', isActive: true },
  { _id: 'cat-4', name: 'Home Deep Cleaning', nameUr: 'گھر کی صفائی', slug: 'cleaning', pillar: 'Home', isActive: true },
  { _id: 'cat-5', name: 'General Physician', nameUr: 'جنرل فزیشن', slug: 'physician', pillar: 'Health', isActive: true },
  { _id: 'cat-6', name: 'Physiotherapy', nameUr: 'فزیوتھراپی', slug: 'physiotherapy', pillar: 'Health', isActive: true },
  { _id: 'cat-7', name: 'Lab Sample Collection', nameUr: 'لیب سیمپل کلیکشن', slug: 'diagnostics', pillar: 'Health', isActive: true },
  { _id: 'cat-8', name: 'Nursing & Eldercare', nameUr: 'نرسنگ کیئر', slug: 'nursing', pillar: 'Health', isActive: true },
  { _id: 'cat-9', name: 'O/A-Level Home Tutor', nameUr: 'او/اے لیول ہوم ٹیوٹر', slug: 'tutors', pillar: 'Education', isActive: true },
  { _id: 'cat-10', name: 'FSc & Matric Coaching', nameUr: 'میٹرک اور ایف ایس سی کوچنگ', slug: 'fsc-coaching', pillar: 'Education', isActive: true },
  { _id: 'cat-11', name: 'Laptop & IT Repair', nameUr: 'لیپ ٹاپ اور آئی ٹی مرمت', slug: 'it-repair', pillar: 'Education', isActive: true },
  { _id: 'cat-12', name: 'Solar & UPS Setup', nameUr: 'سولر اور یو پی ایس', slug: 'solar-ups', pillar: 'Home', isActive: true },
  { _id: 'cat-13', name: 'Dental Home Checkup', nameUr: 'ڈینٹل چیک اپ', slug: 'dental', pillar: 'Health', isActive: true },
  { _id: 'cat-14', name: 'Appliance Care', nameUr: 'آلات کی دیکھ بھال', slug: 'appliances', pillar: 'Other', isActive: true },
];

const memServices: MemService[] = [
  {
    _id: 'svc-1',
    title: 'Inverter AC Master Wash & Gas Check',
    titleUr: 'انورٹر اے سی ماسٹر واش اور گیس چیک',
    slug: 'inverter-ac-master-wash',
    description: 'Complete indoor/outdoor pressure jet wash, drain line flush, and refrigerant pressure diagnostics.',
    descriptionUr: 'انڈور اور آؤٹ ڈور یونٹ کی مکمل صفائی اور گیس پریشر چیک۔',
    category: memCategories[0],
    basePrice: 2800,
    durationMinutes: 75,
    featured: true,
    areas: ['Karachi', 'Gulshan-e-Iqbal', 'DHA Phase 6', 'Lahore', 'Gulberg', 'Islamabad'],
    imageUrl: '/assets/images/hero_sahulat_services_1796541883971.jpg',
  },
  {
    _id: 'svc-2',
    title: 'DB Breaker & Home Electrical Safety Audit',
    titleUr: 'الیکٹریکل سیفٹی آڈٹ اور بریکر مرمت',
    slug: 'electrical-safety-audit',
    description: 'Certified electrician inspection for distribution boards, earthing, UPS changeover, and load balancing.',
    descriptionUr: 'ڈسٹری بیوشن بورڈ، ارتھنگ اور یو پی ایس کنکشن کا مکمل معائنہ۔',
    category: memCategories[1],
    basePrice: 1800,
    durationMinutes: 60,
    featured: true,
    areas: ['Karachi', 'Gulshan-e-Iqbal', 'Lahore', 'Islamabad'],
    imageUrl: '/assets/images/category_home_repair_1796541884217.jpg',
  },
  {
    _id: 'svc-3',
    title: 'Home Clinical Consultation & Vitals Check',
    titleUr: 'گھر پر ڈاکٹر کا معائنہ اور وائٹلز چیک',
    slug: 'home-clinical-consultation',
    description: 'PMC-verified physician visit for fever, blood pressure, blood glucose screening, and prescription review.',
    descriptionUr: 'پی ایم سی تصدیق شدہ ڈاکٹر کا گھر پر مکمل طبی معائنہ۔',
    category: memCategories[4],
    basePrice: 3500,
    durationMinutes: 45,
    featured: true,
    areas: ['Karachi', 'DHA Phase 6', 'Lahore', 'Gulberg', 'Islamabad'],
    imageUrl: '/assets/images/category_healthcare_1796541885227.jpg',
  },
  {
    _id: 'svc-4',
    title: 'O/A-Level Mathematics & Physics Session',
    titleUr: 'او/اے لیول ریاضی اور فزکس ٹیوشن',
    slug: 'o-a-level-stem-tutor',
    description: '1-on-1 diagnostic tutoring session covering past papers, concept mastery, and exam pacing.',
    descriptionUr: 'پاسٹ پیپرز اور امتحانی تیاری کے لیے ون آن ون ٹیوشن سیشن۔',
    category: memCategories[8],
    basePrice: 2500,
    durationMinutes: 90,
    featured: true,
    areas: ['Karachi', 'Lahore', 'Gulberg', 'Islamabad'],
    imageUrl: '/assets/images/category_education_tech_1796541884991.jpg',
  },
  {
    _id: 'svc-5',
    title: 'Kitchen & Washroom Concealed Leak Repair',
    titleUr: 'پلمبنگ اور پوشیدہ لیکیج کی مرمت',
    slug: 'plumbing-leak-repair',
    description: 'Pressure testing, mixer cartridge replacement, and trap sealing by verified plumbers.',
    descriptionUr: 'نلکوں، مکسر اور پائپ لیکیج کی مکمل مرمت۔',
    category: memCategories[2],
    basePrice: 2200,
    durationMinutes: 60,
    featured: false,
    areas: ['Karachi', 'Gulshan-e-Iqbal', 'Lahore'],
    imageUrl: '/assets/images/category_home_repair_1796541884217.jpg',
  },
  {
    _id: 'svc-6',
    title: 'Laptop SSD Upgrade & Thermal Service',
    titleUr: 'لیپ ٹاپ ایس ایس ڈی اپ گریڈ اور سروس',
    slug: 'laptop-ssd-thermal-service',
    description: 'On-site NVMe upgrade, thermal paste renewal, and OS optimization with data backup care.',
    descriptionUr: 'لیپ ٹاپ کی رفتار بڑھانے اور کولنگ سروس کی سہولت۔',
    category: memCategories[10],
    basePrice: 3000,
    durationMinutes: 60,
    featured: false,
    areas: ['Karachi', 'Lahore', 'Islamabad'],
    imageUrl: '/assets/images/category_education_tech_1796541884991.jpg',
  },
];

const memUsers: MemUser[] = [
  {
    _id: 'user-cust-1',
    name: 'Ayesha Siddiqui',
    email: 'customer@sahulat.test',
    password: 'Customer123!',
    role: 'customer',
    phone: '+92-300-5550101',
    city: 'Karachi',
    area: 'Gulshan-e-Iqbal',
    address: 'House B-42, Block 13-D, Gulshan-e-Iqbal',
    preferredLanguage: 'en',
    isActive: true,
  },
  {
    _id: 'user-prov-1',
    name: 'Bilal Ahmed',
    email: 'provider@sahulat.test',
    password: 'Provider123!',
    role: 'provider',
    phone: '+92-321-5550202',
    city: 'Karachi',
    area: 'Gulshan-e-Iqbal',
    address: 'Workshop 12, Rashid Minhas Road',
    preferredLanguage: 'en',
    isActive: true,
  },
  {
    _id: 'user-prov-2',
    name: 'Zainab Raza',
    email: 'pending.provider@sahulat.test',
    password: 'Provider123!',
    role: 'provider',
    phone: '+92-333-5550303',
    city: 'Lahore',
    area: 'Gulberg',
    address: 'Suite 4, Main Boulevard Gulberg',
    preferredLanguage: 'en',
    isActive: true,
  },
  {
    _id: 'user-admin-1',
    name: 'Sahulat Operations Admin',
    email: 'admin@sahulat.test',
    password: 'Admin123!',
    role: 'admin',
    phone: '+92-300-5550999',
    city: 'Islamabad',
    area: 'F-7',
    address: 'Sahulat HQ, Blue Area',
    preferredLanguage: 'en',
    isActive: true,
  },
];

const defaultAvailability = (): MemAvailabilityDay[] =>
  [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
    dayOfWeek,
    isAvailableDay: dayOfWeek !== 0,
    slots: [
      { startTime: '09:00', endTime: '10:00', isAvailable: dayOfWeek !== 0 },
      { startTime: '11:00', endTime: '12:00', isAvailable: dayOfWeek !== 0 },
      { startTime: '14:00', endTime: '15:00', isAvailable: dayOfWeek !== 0 },
      { startTime: '16:00', endTime: '17:00', isAvailable: dayOfWeek !== 0 },
      { startTime: '18:00', endTime: '19:00', isAvailable: dayOfWeek !== 0 },
    ],
  }));

const memProviderProfiles: MemProviderProfile[] = [
  {
    _id: 'prov-1',
    user: memUsers[1],
    businessName: 'Karachi Climate & Volt Care',
    bio: 'Senior HVAC & electrical technician with 8+ years servicing inverter AC units and residential DB panels.',
    experienceYears: 8,
    cnicMasked: '42201-****567-1',
    city: 'Karachi',
    operatingAreas: ['Gulshan-e-Iqbal', 'DHA Phase 6', 'PECHS'],
    verificationStatus: 'Approved',
    averageRating: 4.9,
    reviewCount: 28,
    completedJobsCount: 42,
    categories: [memCategories[0], memCategories[1], memCategories[2]],
    services: [memServices[0], memServices[1], memServices[4]],
    documents: [
      {
        _id: 'doc-1',
        docType: 'cnic_front',
        originalName: 'cnic-front-bilal.jpg',
        size: 184320,
        storageType: 'Protected Vault',
        uploadedAt: new Date(Date.now() - 86400000 * 14).toISOString(),
      },
    ],
    availability: defaultAvailability(),
  },
  {
    _id: 'prov-2',
    user: memUsers[2],
    businessName: 'Lahore Care & Tutoring Guild',
    bio: 'Verified home clinical care and STEM tutoring coordinator serving Gulberg and DHA Lahore.',
    experienceYears: 5,
    cnicMasked: '35202-****891-2',
    city: 'Lahore',
    operatingAreas: ['Gulberg', 'Model Town'],
    verificationStatus: 'Pending',
    averageRating: 4.75,
    reviewCount: 4,
    completedJobsCount: 6,
    categories: [memCategories[4], memCategories[8], memCategories[10]],
    services: [memServices[2], memServices[3], memServices[5]],
    documents: [
      {
        _id: 'doc-2',
        docType: 'cnic_front',
        originalName: 'cnic-front-zainab.jpg',
        size: 152400,
        storageType: 'Protected Vault',
        uploadedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
      },
    ],
    availability: defaultAvailability(),
  },
];

const memWallets: MemWallet[] = [
  { _id: 'wal-1', user: memUsers[0], balance: 15000, isFrozen: false },
  { _id: 'wal-2', user: memUsers[1], balance: 28400, isFrozen: false },
  { _id: 'wal-3', user: memUsers[2], balance: 3500, isFrozen: false },
];

const memWalletTxs: MemWalletTx[] = [
  {
    _id: 'tx-1',
    userId: memUsers[0]._id,
    reference: 'SHW-2026-8801',
    type: 'Credit',
    description: 'Initial Sahulat Demo Wallet Balance',
    amount: 17800,
    balanceAfter: 17800,
    createdAt: new Date(Date.now() - 86400000 * 5).toISOString(),
  },
  {
    _id: 'tx-2',
    userId: memUsers[0]._id,
    reference: 'SHW-2026-8802',
    type: 'Debit',
    description: 'Payment for SH-2026-0001 (Inverter AC Master Wash)',
    amount: 2800,
    balanceAfter: 15000,
    createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
];

const memBookings: MemBooking[] = [
  {
    _id: 'bkg-1',
    trackingNumber: 'SH-2026-0001',
    publicTrackingToken: 'SH-PUB-2026-0001',
    service: memServices[0],
    customer: memUsers[0],
    provider: memUsers[1],
    description: '1.5 Ton inverter AC cooling reduced; needs indoor coil pressure wash.',
    address: 'House B-42, Block 13-D, Gulshan-e-Iqbal',
    area: 'Gulshan-e-Iqbal',
    city: 'Karachi',
    bookingDate: new Date().toISOString().slice(0, 10),
    bookingTime: '11:00',
    price: 2800,
    bookingStatus: 'Completed',
    paymentStatus: 'Paid',
    createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
  {
    _id: 'bkg-2',
    trackingNumber: 'SH-2026-0002',
    publicTrackingToken: 'SH-PUB-2026-0002',
    service: memServices[1],
    customer: memUsers[0],
    provider: memUsers[1],
    description: 'Main DB breaker trips when running UPS and water motor together.',
    address: 'House B-42, Block 13-D, Gulshan-e-Iqbal',
    area: 'Gulshan-e-Iqbal',
    city: 'Karachi',
    bookingDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    bookingTime: '14:00',
    price: 1800,
    bookingStatus: 'Accepted',
    paymentStatus: 'Unpaid',
    createdAt: new Date(Date.now() - 3600000 * 5).toISOString(),
  },
];

const memHistory: MemHistory[] = [
  {
    _id: 'hist-1',
    bookingId: 'bkg-1',
    previousStatus: null,
    newStatus: 'Requested',
    note: 'Booking submitted by customer.',
    updatedByRole: 'customer',
    updatedBy: { _id: memUsers[0]._id, name: memUsers[0].name },
    timestamp: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
  {
    _id: 'hist-2',
    bookingId: 'bkg-1',
    previousStatus: 'Requested',
    newStatus: 'Completed',
    note: 'Service completed and pressure tested.',
    updatedByRole: 'provider',
    updatedBy: { _id: memUsers[1]._id, name: memUsers[1].name },
    timestamp: new Date(Date.now() - 86400000 * 1).toISOString(),
  },
  {
    _id: 'hist-3',
    bookingId: 'bkg-2',
    previousStatus: null,
    newStatus: 'Requested',
    note: 'Booking created via Sahulat portal.',
    updatedByRole: 'customer',
    updatedBy: { _id: memUsers[0]._id, name: memUsers[0].name },
    timestamp: new Date(Date.now() - 3600000 * 5).toISOString(),
  },
  {
    _id: 'hist-4',
    bookingId: 'bkg-2',
    previousStatus: 'Requested',
    newStatus: 'Accepted',
    note: 'Accepted — technician scheduled for arrival.',
    updatedByRole: 'provider',
    updatedBy: { _id: memUsers[1]._id, name: memUsers[1].name },
    timestamp: new Date(Date.now() - 3600000 * 3).toISOString(),
  },
];

const memPayments: MemPayment[] = [
  {
    _id: 'pay-1',
    receiptNumber: 'RCP-2026-0001',
    transactionReference: 'SHW-TXN-901284',
    idempotencyKey: 'seed-pay-1',
    booking: memBookings[0],
    customer: memUsers[0],
    provider: memUsers[1],
    amount: 2800,
    status: 'Paid',
    paidAt: new Date(Date.now() - 86400000 * 1).toISOString(),
  },
];

const memReviews: MemReview[] = [
  {
    _id: 'rev-1',
    booking: memBookings[0],
    service: memServices[0],
    customer: memUsers[0],
    provider: memUsers[1],
    rating: 5,
    comment: 'Arrived on time in Gulshan-e-Iqbal, cleaned both units thoroughly, and left zero mess.',
    createdAt: new Date(Date.now() - 86400000 * 1 + 1800000).toISOString(),
  },
];

const memNotifications: MemNotification[] = [
  {
    _id: 'notif-1',
    userId: memUsers[0]._id,
    title: 'Booking SH-2026-0002 Accepted',
    message: 'Bilal Ahmed accepted your DB Breaker & Home Electrical Safety Audit booking.',
    isRead: false,
    relatedBooking: 'bkg-2',
    createdAt: new Date(Date.now() - 3600000 * 3).toISOString(),
  },
  {
    _id: 'notif-2',
    userId: memUsers[1]._id,
    title: 'New Electrical Audit Job Assigned',
    message: 'Ayesha Siddiqui booked DB Breaker & Home Electrical Safety Audit in Gulshan-e-Iqbal.',
    isRead: false,
    relatedBooking: 'bkg-2',
    createdAt: new Date(Date.now() - 3600000 * 5).toISOString(),
  },
];

// ---------- Shared helpers ----------

function sanitizeUser(u: {
  _id: unknown;
  name: string;
  email: string;
  role: string;
  phone?: string;
  city?: string;
  area?: string;
  address?: string;
  preferredLanguage?: string;
  isActive?: boolean;
}) {
  return {
    _id: String(u._id),
    name: u.name,
    email: u.email,
    role: u.role,
    phone: u.phone || '',
    city: u.city || 'Karachi',
    area: u.area || '',
    address: u.address || '',
    preferredLanguage: u.preferredLanguage || 'en',
    isActive: u.isActive ?? true,
  };
}

function signToken(user: { _id: unknown; role: string }) {
  return jwt.sign({ sub: String(user._id), role: user.role }, getJwtSecret(), { expiresIn: '7d' });
}

function verifyBearer(req: Request): { sub: string; role: string } | null {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as { sub?: string; role?: string };
    if (!decoded.sub || !decoded.role) return null;
    return { sub: decoded.sub, role: decoded.role };
  } catch {
    return null;
  }
}

interface AuthedUser {
  _id: string;
  name: string;
  email: string;
  role: 'customer' | 'provider' | 'admin';
  phone: string;
  city: string;
  area: string;
  address: string;
  preferredLanguage: 'en' | 'ur';
  isActive: boolean;
}

type AuthedRequest = Request & { currentUser?: AuthedUser; useMongo?: boolean };

function requireAuth(allowedRoles?: Array<'customer' | 'provider' | 'admin'>) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const claims = verifyBearer(req);
    if (!claims) {
      res.status(401).json({ message: 'Authentication required. Please sign in.' });
      return;
    }

    const useMongo = await connectMongo();
    let userDoc: AuthedUser | null = null;

    if (useMongo) {
      const found = await UserModel.findById(claims.sub).lean();
      if (found) userDoc = sanitizeUser(found) as AuthedUser;
    } else {
      const found = memUsers.find((u) => u._id === claims.sub);
      if (found) userDoc = sanitizeUser(found) as AuthedUser;
    }

    if (!userDoc || !userDoc.isActive) {
      res.status(401).json({ message: 'Session invalid or account suspended.' });
      return;
    }
    if (allowedRoles && !allowedRoles.includes(userDoc.role)) {
      res.status(403).json({ message: 'You do not have permission to perform this action.' });
      return;
    }

    (req as AuthedRequest).currentUser = userDoc;
    (req as AuthedRequest).useMongo = useMongo;
    next();
  };
}

export function buildApiRouter() {
  const router = express.Router();
  router.use(express.json());
  router.use((req, res, next) => {
    const allowedOrigin = process.env.FRONTEND_URL?.trim().replace(/\/+$/, '');
    const reqOrigin = req.headers.origin;
    if (allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    } else if (reqOrigin) {
      res.setHeader('Access-Control-Allow-Origin', reqOrigin);
    } else {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  router.get('/health', async (_req, res) => {
    const useMongo = await connectMongo();
    res.json({ ok: true, storage: useMongo ? 'mongodb' : 'in-memory' });
  });

  // ---------- Catalog ----------
  router.get('/categories', async (req, res) => {
    const includeInactive = req.query.includeInactive === 'true';
    const useMongo = await connectMongo();
    if (useMongo) {
      const filter = includeInactive ? {} : { isActive: true };
      const list = await CategoryModel.find(filter).sort({ name: 1 }).lean();
      res.json({ categories: list });
      return;
    }
    res.json({ categories: includeInactive ? memCategories : memCategories.filter((c) => c.isActive) });
  });

  router.post('/categories', requireAuth(['admin']), async (req, res) => {
    const { name, slug, pillar = 'Home' } = req.body || {};
    if (!name || typeof name !== 'string') {
      res.status(400).json({ message: 'Category name is required' });
      return;
    }
    const cleanSlug = (slug || name).toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if ((req as AuthedRequest).useMongo) {
      const created = await CategoryModel.create({ name: name.trim(), nameUr: name.trim(), slug: cleanSlug, pillar, isActive: true });
      res.status(201).json({ category: created });
      return;
    }
    const created: MemCategory = { _id: `cat-${Date.now()}`, name: name.trim(), nameUr: name.trim(), slug: cleanSlug, pillar, isActive: true };
    memCategories.push(created);
    res.status(201).json({ category: created });
  });

  router.get('/services', async (req, res) => {
    const q = String(req.query.q || '').trim();
    const categorySlug = String(req.query.category || '').trim().toLowerCase();
    const pillar = String(req.query.pillar || '').trim().toLowerCase();
    const area = String(req.query.area || '').trim();
    const featured = req.query.featured === 'true';
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));

    const useMongo = await connectMongo();
    if (useMongo) {
      const query: Record<string, unknown> = {};
      if (featured) query.featured = true;
      if (q) {
        const re = new RegExp(escapeRegex(q), 'i');
        query.$or = [{ title: re }, { description: re }];
      }
      if (area) {
        query.areas = new RegExp(escapeRegex(area), 'i');
      }
      let docs = await ServiceModel.find(query).populate('category').limit(limit).lean();
      if (categorySlug) {
        docs = docs.filter((s) => (s.category as unknown as MemCategory)?.slug?.toLowerCase() === categorySlug);
      }
      if (pillar) {
        docs = docs.filter((s) => (s.category as unknown as MemCategory)?.pillar?.toLowerCase() === pillar);
      }
      res.json({ services: docs });
      return;
    }

    let list = memServices.slice();
    if (featured) list = list.filter((s) => s.featured);
    if (q) {
      const ql = q.toLowerCase();
      list = list.filter((s) => s.title.toLowerCase().includes(ql) || s.description.toLowerCase().includes(ql) || s.category.name.toLowerCase().includes(ql));
    }
    if (categorySlug) list = list.filter((s) => s.category.slug.toLowerCase() === categorySlug);
    if (pillar) list = list.filter((s) => s.category.pillar.toLowerCase() === pillar);
    if (area) {
      const al = area.toLowerCase();
      list = list.filter((s) => s.areas.some((a) => a.toLowerCase().includes(al)));
    }
    res.json({ services: list.slice(0, limit) });
  });

  router.post('/services', requireAuth(['admin']), async (req, res) => {
    const { category: catId, title, slug, description, basePrice = 2000 } = req.body || {};
    if (!title) {
      res.status(400).json({ message: 'Service title is required' });
      return;
    }
    if ((req as AuthedRequest).useMongo) {
      const created = await ServiceModel.create({
        category: catId,
        title: String(title).trim(),
        titleUr: String(title).trim(),
        slug: slug || `svc-${Date.now()}`,
        description: description || `${title} delivered by CNIC-verified Sahulat specialists.`,
        basePrice: Number(basePrice) || 2000,
        durationMinutes: 60,
        areas: ['Karachi', 'Lahore', 'Islamabad'],
      });
      res.status(201).json({ service: created });
      return;
    }
    const cat = memCategories.find((c) => c._id === catId) || memCategories[0];
    const created: MemService = {
      _id: `svc-${Date.now()}`,
      title: String(title).trim(),
      titleUr: String(title).trim(),
      slug: slug || `svc-${Date.now()}`,
      description: description || `${title} delivered by CNIC-verified Sahulat specialists.`,
      descriptionUr: String(title).trim(),
      category: cat,
      basePrice: Number(basePrice) || 2000,
      durationMinutes: 60,
      featured: false,
      areas: ['Karachi', 'Lahore', 'Islamabad'],
      imageUrl: '/assets/images/category_home_repair_1796541884217.jpg',
    };
    memServices.push(created);
    res.status(201).json({ service: created });
  });

  router.get('/services/:idOrSlug', async (req, res) => {
    const { idOrSlug } = req.params;
    const useMongo = await connectMongo();
    if (useMongo) {
      const isObjectId = /^[0-9a-fA-F]{24}$/.test(idOrSlug);
      const service = await ServiceModel.findOne(isObjectId ? { _id: idOrSlug } : { slug: idOrSlug })
        .populate('category')
        .lean();
      if (!service) {
        res.status(404).json({ message: 'Service not found' });
        return;
      }
      const verifiedProviders = await ProviderProfileModel.find({ verificationStatus: 'Approved' })
        .populate('user', '-passwordHash')
        .lean();
      res.json({ service, verifiedProviders });
      return;
    }

    const service = memServices.find((s) => s._id === idOrSlug || s.slug === idOrSlug);
    if (!service) {
      res.status(404).json({ message: 'Service not found' });
      return;
    }
    const verifiedProviders = memProviderProfiles
      .filter((p) => p.verificationStatus === 'Approved')
      .map((p) => ({ ...p, user: sanitizeUser(p.user) }));
    res.json({ service, verifiedProviders });
  });

  router.get('/providers', async (req, res) => {
    const city = String(req.query.city || '').trim();
    const useMongo = await connectMongo();
    if (useMongo) {
      const filter: Record<string, unknown> = { verificationStatus: 'Approved' };
      if (city) filter.city = new RegExp(`^${escapeRegex(city)}$`, 'i');
      const list = await ProviderProfileModel.find(filter)
        .populate('user', '-passwordHash')
        .populate('services')
        .lean();
      res.json({ providers: list });
      return;
    }

    let list = memProviderProfiles.filter((p) => p.verificationStatus === 'Approved');
    if (city) list = list.filter((p) => p.city.toLowerCase() === city.toLowerCase());
    res.json({ providers: list.map((p) => ({ ...p, user: sanitizeUser(p.user) })) });
  });

  router.get('/public/track/:token', async (req, res) => {
    const token = decodeURIComponent(req.params.token);
    const useMongo = await connectMongo();
    if (useMongo) {
      const booking = await BookingModel.findOne({
        $or: [{ publicTrackingToken: token }, { trackingNumber: token }],
      })
        .populate({ path: 'service', populate: { path: 'category' } })
        .lean();
      if (!booking) {
        res.status(404).json({ message: 'No booking found for this public tracking token.' });
        return;
      }
      const history = await BookingHistoryModel.find({ booking: booking._id }).sort({ timestamp: 1 }).lean();
      const svc = booking.service as unknown as { title?: string; category?: { name?: string } };
      res.json({
        tracking: {
          trackingNumber: booking.trackingNumber,
          serviceCategory: svc?.category?.name || 'Service',
          serviceTitle: svc?.title || 'Sahulat Service',
          generalStatus: booking.bookingStatus,
          history,
        },
      });
      return;
    }

    const booking = memBookings.find((b) => b.publicTrackingToken === token || b.trackingNumber === token);
    if (!booking) {
      res.status(404).json({ message: 'No booking found for this public tracking token.' });
      return;
    }
    const history = memHistory.filter((h) => h.bookingId === booking._id);
    res.json({
      tracking: {
        trackingNumber: booking.trackingNumber,
        serviceCategory: booking.service.category.name,
        serviceTitle: booking.service.title,
        generalStatus: booking.bookingStatus,
        history,
      },
    });
  });

  // ---------- Auth ----------
  router.post('/auth/login', async (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
      res.status(400).json({ message: 'Email and password are required.' });
      return;
    }
    const useMongo = await connectMongo();
    if (useMongo) {
      const user = await UserModel.findOne({ email: String(email).trim().toLowerCase() });
      if (!user || !(await bcrypt.compare(String(password), user.passwordHash))) {
        res.status(401).json({ message: 'Invalid email or password.' });
        return;
      }
      if (!user.isActive) {
        res.status(403).json({ message: 'Account is suspended.' });
        return;
      }
      const token = signToken(user);
      res.json({ token, user: sanitizeUser(user) });
      return;
    }

    const user = memUsers.find((u) => u.email.toLowerCase() === String(email).trim().toLowerCase());
    if (!user || user.password !== password) {
      res.status(401).json({ message: 'Invalid email or password.' });
      return;
    }
    if (!user.isActive) {
      res.status(403).json({ message: 'Account is suspended.' });
      return;
    }
    res.json({ token: signToken(user), user: sanitizeUser(user) });
  });

  router.post('/auth/register', async (req, res) => {
    const { name, email, password, phone = '', city = 'Karachi', area = 'Gulshan-e-Iqbal', role = 'customer', adminInviteCode } = req.body || {};
    if (!name || !email || !password || String(password).length < 8) {
      res.status(400).json({ message: 'Name, valid email, and password (min 8 chars) are required.' });
      return;
    }
    const normalizedRole = ['customer', 'provider', 'admin'].includes(role) ? role : 'customer';
    if (normalizedRole === 'admin') {
      const expectedCode = process.env.ADMIN_INVITE_CODE?.trim();
      if (!expectedCode || adminInviteCode !== expectedCode) {
        res.status(403).json({ message: 'Invalid or unconfigured admin invite code.' });
        return;
      }
    }

    const useMongo = await connectMongo();
    if (useMongo) {
      const existing = await UserModel.findOne({ email: String(email).trim().toLowerCase() });
      if (existing) {
        res.status(409).json({ message: 'An account with this email already exists.' });
        return;
      }
      const passwordHash = await bcrypt.hash(String(password), 10);
      const created = await UserModel.create({
        name: String(name).trim(),
        email: String(email).trim().toLowerCase(),
        passwordHash,
        role: normalizedRole,
        phone: String(phone),
        city: String(city),
        area: String(area),
        address: `${area}, ${city}`,
        preferredLanguage: 'en',
        isActive: true,
      });
      await WalletModel.create({ user: created._id, balance: 10000, isFrozen: false });
      if (normalizedRole === 'provider') {
        await ProviderProfileModel.create({
          user: created._id,
          businessName: `${created.name} Services`,
          bio: 'New Sahulat provider awaiting CNIC verification.',
          experienceYears: 2,
          city: created.city,
          operatingAreas: [area || city],
          verificationStatus: 'Pending',
          availability: defaultAvailability(),
        });
      }
      res.status(201).json({ token: signToken(created), user: sanitizeUser(created) });
      return;
    }

    if (memUsers.some((u) => u.email.toLowerCase() === String(email).trim().toLowerCase())) {
      res.status(409).json({ message: 'An account with this email already exists.' });
      return;
    }
    const newUser: MemUser = {
      _id: `user-${Date.now()}`,
      name: String(name).trim(),
      email: String(email).trim().toLowerCase(),
      password: String(password),
      role: normalizedRole,
      phone: String(phone),
      city: String(city),
      area: String(area),
      address: `${area}, ${city}`,
      preferredLanguage: 'en',
      isActive: true,
    };
    memUsers.push(newUser);
    memWallets.push({ _id: `wal-${Date.now()}`, user: newUser, balance: 10000, isFrozen: false });
    if (normalizedRole === 'provider') {
      memProviderProfiles.push({
        _id: `prov-${Date.now()}`,
        user: newUser,
        businessName: `${newUser.name} Services`,
        bio: 'New Sahulat provider awaiting CNIC verification.',
        experienceYears: 2,
        cnicMasked: '',
        city: newUser.city,
        operatingAreas: [area || city],
        verificationStatus: 'Pending',
        averageRating: 0,
        reviewCount: 0,
        completedJobsCount: 0,
        categories: [],
        services: [],
        documents: [],
        availability: defaultAvailability(),
      });
    }
    res.status(201).json({ token: signToken(newUser), user: sanitizeUser(newUser) });
  });

  router.get('/auth/me', requireAuth(), async (req, res) => {
    const { currentUser, useMongo } = req as AuthedRequest;
    const user = currentUser!;
    if (useMongo) {
      const [wallet, profile] = await Promise.all([
        WalletModel.findOne({ user: user._id }).lean(),
        ProviderProfileModel.findOne({ user: user._id }).lean(),
      ]);
      res.json({ user, walletBalance: wallet?.balance ?? 0, providerProfile: profile || null });
      return;
    }
    const wallet = memWallets.find((w) => w.user._id === user._id);
    const profile = memProviderProfiles.find((p) => p.user._id === user._id) || null;
    res.json({
      user,
      walletBalance: wallet?.balance ?? 0,
      providerProfile: profile ? { ...profile, user: sanitizeUser(profile.user) } : null,
    });
  });

  router.post('/auth/logout', (_req, res) => {
    res.json({ ok: true });
  });

  router.patch('/auth/profile', requireAuth(), async (req, res) => {
    const { currentUser, useMongo } = req as AuthedRequest;
    const { name, phone, city, area, address, preferredLanguage } = req.body || {};
    if (useMongo) {
      const updated = await UserModel.findByIdAndUpdate(
        currentUser!._id,
        {
          ...(name ? { name: String(name) } : {}),
          ...(phone !== undefined ? { phone: String(phone) } : {}),
          ...(city ? { city: String(city) } : {}),
          ...(area !== undefined ? { area: String(area) } : {}),
          ...(address !== undefined ? { address: String(address) } : {}),
          ...(preferredLanguage ? { preferredLanguage: String(preferredLanguage) } : {}),
        },
        { new: true }
      ).lean();
      res.json({ user: updated ? sanitizeUser(updated) : currentUser });
      return;
    }
    const u = memUsers.find((x) => x._id === currentUser!._id)!;
    if (name) u.name = String(name);
    if (phone !== undefined) u.phone = String(phone);
    if (city) u.city = String(city);
    if (area !== undefined) u.area = String(area);
    if (address !== undefined) u.address = String(address);
    if (preferredLanguage === 'en' || preferredLanguage === 'ur') u.preferredLanguage = preferredLanguage;
    res.json({ user: sanitizeUser(u) });
  });

  router.patch('/auth/change-password', requireAuth(), async (req, res) => {
    const { currentUser, useMongo } = req as AuthedRequest;
    const { currentPassword, newPassword } = req.body || {};
    if (!newPassword || String(newPassword).length < 8) {
      res.status(400).json({ message: 'New password must be at least 8 characters.' });
      return;
    }
    if (useMongo) {
      const user = await UserModel.findById(currentUser!._id);
      if (!user || !(await bcrypt.compare(String(currentPassword || ''), user.passwordHash))) {
        res.status(400).json({ message: 'Current password is incorrect.' });
        return;
      }
      user.passwordHash = await bcrypt.hash(String(newPassword), 10);
      await user.save();
      res.json({ ok: true });
      return;
    }
    const u = memUsers.find((x) => x._id === currentUser!._id)!;
    if (u.password !== currentPassword) {
      res.status(400).json({ message: 'Current password is incorrect.' });
      return;
    }
    u.password = String(newPassword);
    res.json({ ok: true });
  });

  // ---------- Bookings & Slots ----------
  router.get('/bookings/slots/:providerId', requireAuth(), async (req, res) => {
    const { providerId } = req.params;
    const date = String(req.query.date || '');
    const dayIdx = date ? new Date(`${date}T00:00:00`).getDay() : 1;

    if ((req as AuthedRequest).useMongo) {
      const profile = await ProviderProfileModel.findOne({ user: providerId }).lean();
      const daySchedule = profile?.availability?.find((d: { dayOfWeek: number }) => d.dayOfWeek === dayIdx);
      if (!daySchedule || !daySchedule.isAvailableDay) {
        res.json({ slots: [] });
        return;
      }
      const taken = await BookingModel.find({
        provider: providerId,
        bookingDate: date,
        bookingStatus: { $ne: 'Cancelled' },
      })
        .select('bookingTime')
        .lean();
      const takenSet = new Set(taken.map((b) => b.bookingTime));
      const slots = (daySchedule.slots || []).map((s: { startTime: string; endTime: string; isAvailable: boolean }) => ({
        startTime: s.startTime,
        endTime: s.endTime,
        isBookable: Boolean(s.isAvailable) && !takenSet.has(s.startTime),
      }));
      res.json({ slots });
      return;
    }

    const profile = memProviderProfiles.find((p) => p.user._id === providerId);
    const daySchedule = profile?.availability.find((d) => d.dayOfWeek === dayIdx);
    if (!daySchedule || !daySchedule.isAvailableDay) {
      res.json({ slots: [] });
      return;
    }
    const slots = daySchedule.slots.map((s) => ({
      startTime: s.startTime,
      endTime: s.endTime,
      isBookable:
        s.isAvailable &&
        !memBookings.some(
          (b) => b.provider._id === providerId && b.bookingDate === date && b.bookingTime === s.startTime && b.bookingStatus !== 'Cancelled'
        ),
    }));
    res.json({ slots });
  });

  router.get('/bookings', requireAuth(), async (req, res) => {
    const { currentUser, useMongo } = req as AuthedRequest;
    const user = currentUser!;
    const status = String(req.query.status || '');

    if (useMongo) {
      const query: Record<string, unknown> = {};
      if (user.role === 'provider') query.provider = user._id;
      else if (user.role === 'customer') query.customer = user._id;
      if (status && status !== 'All') query.bookingStatus = status;
      const list = await BookingModel.find(query)
        .populate('service')
        .populate('customer', '-passwordHash')
        .populate('provider', '-passwordHash')
        .sort({ createdAt: -1 })
        .lean();
      res.json({ bookings: list, serverTimestamp: new Date().toISOString() });
      return;
    }

    let list = memBookings.filter((b) =>
      user.role === 'admin' ? true : user.role === 'provider' ? b.provider._id === user._id : b.customer._id === user._id
    );
    if (status && status !== 'All') list = list.filter((b) => b.bookingStatus === status);
    res.json({ bookings: list, serverTimestamp: new Date().toISOString() });
  });

  router.post('/bookings', requireAuth(['customer']), async (req, res) => {
    const { currentUser, useMongo } = req as AuthedRequest;
    const user = currentUser!;
    const { serviceId, providerId, description, address, area, city, bookingDate, bookingTime } = req.body || {};

    if (useMongo) {
      const [service, provider] = await Promise.all([
        ServiceModel.findById(serviceId).lean(),
        UserModel.findById(providerId).lean(),
      ]);
      if (!service || !provider) {
        res.status(400).json({ message: 'Valid service and provider are required.' });
        return;
      }
      const conflict = await BookingModel.findOne({
        provider: providerId,
        bookingDate,
        bookingTime,
        bookingStatus: { $ne: 'Cancelled' },
      });
      if (conflict) {
        res.status(409).json({ message: 'Selected time slot is already booked. Choose another slot.' });
        return;
      }
      const seq = String((await BookingModel.countDocuments()) + 1).padStart(4, '0');
      const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
      const created = await BookingModel.create({
        trackingNumber: `SH-2026-${seq}-${rand.slice(0, 2)}`,
        publicTrackingToken: `SH-PUB-2026-${seq}-${rand}`,
        service: service._id,
        customer: user._id,
        provider: provider._id,
        description,
        address,
        area,
        city,
        bookingDate,
        bookingTime,
        price: service.basePrice,
      });
      await BookingHistoryModel.create({
        booking: created._id,
        previousStatus: null,
        newStatus: 'Requested',
        note: 'Booking created via Sahulat portal.',
        updatedByRole: 'customer',
        updatedBy: user._id,
      });
      await NotificationModel.create({
        user: provider._id,
        title: `New Booking ${created.trackingNumber}`,
        message: `${user.name} requested ${service.title} in ${area}, ${city}.`,
        relatedBooking: created._id,
      });
      res.status(201).json({ booking: created });
      return;
    }

    const service = memServices.find((s) => s._id === serviceId);
    const provider = memUsers.find((u) => u._id === providerId);
    if (!service || !provider) {
      res.status(400).json({ message: 'Valid service and provider are required.' });
      return;
    }
    const id = `bkg-${Date.now()}`;
    const num = String(memBookings.length + 1).padStart(4, '0');
    const created: MemBooking = {
      _id: id,
      trackingNumber: `SH-2026-${num}`,
      publicTrackingToken: `SH-PUB-2026-${num}`,
      service,
      customer: memUsers.find((u) => u._id === user._id)!,
      provider,
      description,
      address,
      area,
      city,
      bookingDate,
      bookingTime,
      price: service.basePrice,
      bookingStatus: 'Requested',
      paymentStatus: 'Unpaid',
      createdAt: new Date().toISOString(),
    };
    memBookings.unshift(created);
    memHistory.push({
      _id: `hist-${Date.now()}`,
      bookingId: id,
      previousStatus: null,
      newStatus: 'Requested',
      note: 'Booking created via Sahulat portal.',
      updatedByRole: 'customer',
      updatedBy: { _id: user._id, name: user.name },
      timestamp: new Date().toISOString(),
    });
    memNotifications.unshift({
      _id: `notif-${Date.now()}`,
      userId: provider._id,
      title: `New Booking ${created.trackingNumber}`,
      message: `${user.name} requested ${service.title} in ${area}, ${city}.`,
      isRead: false,
      relatedBooking: id,
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ booking: created });
  });

  router.get('/bookings/:id', requireAuth(), async (req, res) => {
    const { currentUser, useMongo } = req as AuthedRequest;
    const user = currentUser!;
    if (useMongo) {
      const booking = await BookingModel.findById(req.params.id)
        .populate('service')
        .populate('customer', '-passwordHash')
        .populate('provider', '-passwordHash')
        .lean();
      if (!booking) {
        res.status(404).json({ message: 'Booking not found' });
        return;
      }
      const custId = String((booking.customer as unknown as { _id: unknown })._id);
      const provId = String((booking.provider as unknown as { _id: unknown })._id);
      if (user.role !== 'admin' && custId !== user._id && provId !== user._id) {
        res.status(403).json({ message: 'Forbidden' });
        return;
      }
      const [history, payment, review] = await Promise.all([
        BookingHistoryModel.find({ booking: booking._id }).populate('updatedBy', 'name').sort({ timestamp: 1 }).lean(),
        PaymentModel.findOne({ booking: booking._id }).lean(),
        ReviewModel.findOne({ booking: booking._id }).lean(),
      ]);
      res.json({ booking, history, payment, review, serverTimestamp: new Date().toISOString() });
      return;
    }

    const booking = memBookings.find((b) => b._id === req.params.id);
    if (!booking) {
      res.status(404).json({ message: 'Booking not found' });
      return;
    }
    if (user.role !== 'admin' && booking.customer._id !== user._id && booking.provider._id !== user._id) {
      res.status(403).json({ message: 'Forbidden' });
      return;
    }
    const history = memHistory.filter((h) => h.bookingId === booking._id);
    const payment = memPayments.find((p) => p.booking._id === booking._id) || null;
    const review = memReviews.find((r) => r.booking._id === booking._id) || null;
    res.json({ booking, history, payment, review, serverTimestamp: new Date().toISOString() });
  });

  router.patch('/bookings/:id/status', requireAuth(), async (req, res) => {
    const { currentUser, useMongo } = req as AuthedRequest;
    const user = currentUser!;
    const { status, note } = req.body || {};

    if (useMongo) {
      const booking = await BookingModel.findById(req.params.id);
      if (!booking) {
        res.status(404).json({ message: 'Booking not found' });
        return;
      }
      if (user.role !== 'admin' && String(booking.customer) !== user._id && String(booking.provider) !== user._id) {
        res.status(403).json({ message: 'Forbidden' });
        return;
      }
      const prev = booking.bookingStatus;
      booking.bookingStatus = status;

      if (status === 'Cancelled' && booking.paymentStatus === 'Paid') {
        booking.paymentStatus = 'Refunded';
        const wallet = await WalletModel.findOneAndUpdate(
          { user: booking.customer },
          { $inc: { balance: booking.price } },
          { new: true }
        );
        if (wallet) {
          await WalletTransactionModel.create({
            user: booking.customer,
            reference: `SHW-REF-${Date.now().toString().slice(-5)}`,
            type: 'Refund',
            description: `Automatic refund for cancelled booking ${booking.trackingNumber}`,
            amount: booking.price,
            balanceAfter: wallet.balance,
          });
        }
      }
      await booking.save();

      if (status === 'Completed' && prev !== 'Completed') {
        await ProviderProfileModel.updateOne({ user: booking.provider }, { $inc: { completedJobsCount: 1 } });
      }

      await BookingHistoryModel.create({
        booking: booking._id,
        previousStatus: prev,
        newStatus: status,
        note: note || `Status updated from ${prev} to ${status}.`,
        updatedByRole: user.role,
        updatedBy: user._id,
      });

      res.json({ booking });
      return;
    }

    const booking = memBookings.find((b) => b._id === req.params.id);
    if (!booking) {
      res.status(404).json({ message: 'Booking not found' });
      return;
    }
    const prev = booking.bookingStatus;
    booking.bookingStatus = status;
    if (status === 'Cancelled' && booking.paymentStatus === 'Paid') {
      booking.paymentStatus = 'Refunded';
      const custWallet = memWallets.find((w) => w.user._id === booking.customer._id);
      if (custWallet) {
        custWallet.balance += booking.price;
        memWalletTxs.unshift({
          _id: `tx-${Date.now()}`,
          userId: booking.customer._id,
          reference: `SHW-REF-${Date.now().toString().slice(-4)}`,
          type: 'Refund',
          description: `Automatic refund for cancelled booking ${booking.trackingNumber}`,
          amount: booking.price,
          balanceAfter: custWallet.balance,
          createdAt: new Date().toISOString(),
        });
      }
    }
    memHistory.push({
      _id: `hist-${Date.now()}`,
      bookingId: booking._id,
      previousStatus: prev,
      newStatus: status,
      note: note || `Status updated from ${prev} to ${status}.`,
      updatedByRole: user.role,
      updatedBy: { _id: user._id, name: user.name },
      timestamp: new Date().toISOString(),
    });
    res.json({ booking });
  });

  // ---------- Wallet & Payments ----------
  router.get('/wallet', requireAuth(), async (req, res) => {
    const { currentUser, useMongo } = req as AuthedRequest;
    const user = currentUser!;
    if (useMongo) {
      let wallet = await WalletModel.findOne({ user: user._id }).lean();
      if (!wallet) {
        wallet = (await WalletModel.create({ user: user._id, balance: 10000, isFrozen: false })).toObject();
      }
      const transactions = await WalletTransactionModel.find({ user: user._id }).sort({ createdAt: -1 }).lean();
      res.json({ wallet, transactions });
      return;
    }
    let wallet = memWallets.find((w) => w.user._id === user._id);
    if (!wallet) {
      wallet = { _id: `wal-${Date.now()}`, user: memUsers.find((u) => u._id === user._id)!, balance: 10000, isFrozen: false };
      memWallets.push(wallet);
    }
    res.json({ wallet, transactions: memWalletTxs.filter((t) => t.userId === user._id) });
  });

  router.post('/wallet/credit', requireAuth(), async (req, res) => {
    const { currentUser, useMongo } = req as AuthedRequest;
    const user = currentUser!;
    const amount = Number(req.body?.amount || 0);
    const description = String(req.body?.description || 'Demo Sahulat Wallet Top-up');
    if (!Number.isFinite(amount) || amount <= 0 || amount > 200000) {
      res.status(400).json({ message: 'Enter an amount between 1 and 200,000 PKR.' });
      return;
    }

    if (useMongo) {
      const existing = await WalletModel.findOne({ user: user._id });
      if (existing?.isFrozen) {
        res.status(403).json({ message: 'Wallet is currently frozen.' });
        return;
      }
      const wallet = await WalletModel.findOneAndUpdate(
        { user: user._id },
        { $inc: { balance: amount } },
        { new: true, upsert: true }
      );
      await WalletTransactionModel.create({
        user: user._id,
        reference: `SHW-${Date.now().toString().slice(-6)}`,
        type: 'Credit',
        description,
        amount,
        balanceAfter: wallet.balance,
      });
      res.json({ wallet });
      return;
    }

    let wallet = memWallets.find((w) => w.user._id === user._id);
    if (!wallet) {
      wallet = { _id: `wal-${Date.now()}`, user: memUsers.find((u) => u._id === user._id)!, balance: 0, isFrozen: false };
      memWallets.push(wallet);
    }
    if (wallet.isFrozen) {
      res.status(403).json({ message: 'Wallet is currently frozen.' });
      return;
    }
    wallet.balance += amount;
    memWalletTxs.unshift({
      _id: `tx-${Date.now()}`,
      userId: user._id,
      reference: `SHW-${Date.now().toString().slice(-6)}`,
      type: 'Credit',
      description,
      amount,
      balanceAfter: wallet.balance,
      createdAt: new Date().toISOString(),
    });
    res.json({ wallet });
  });

  router.get('/payments', requireAuth(), async (req, res) => {
    const { currentUser, useMongo } = req as AuthedRequest;
    const user = currentUser!;
    if (useMongo) {
      const query = user.role === 'admin' ? {} : { customer: user._id };
      const list = await PaymentModel.find(query)
        .populate({ path: 'booking', populate: { path: 'service' } })
        .populate('customer', 'name email')
        .populate('provider', 'name email')
        .sort({ paidAt: -1 })
        .lean();
      res.json({ payments: list });
      return;
    }
    res.json({ payments: memPayments.filter((p) => (user.role === 'admin' ? true : p.customer._id === user._id)) });
  });

  router.post('/payments/pay', requireAuth(['customer']), async (req, res) => {
    const { currentUser, useMongo } = req as AuthedRequest;
    const user = currentUser!;
    const { bookingId, idempotencyKey } = req.body || {};

    if (useMongo) {
      if (idempotencyKey) {
        const existing = await PaymentModel.findOne({ idempotencyKey }).lean();
        if (existing) {
          const wallet = await WalletModel.findOne({ user: user._id }).lean();
          res.json({ payment: existing, walletBalance: wallet?.balance ?? 0, idempotentReplay: true });
          return;
        }
      }
      const booking = await BookingModel.findById(bookingId).populate('service');
      if (!booking || String(booking.customer) !== user._id) {
        res.status(404).json({ message: 'Booking not found.' });
        return;
      }
      if (booking.paymentStatus === 'Paid') {
        const existingPay = await PaymentModel.findOne({ booking: booking._id }).lean();
        const wallet = await WalletModel.findOne({ user: user._id }).lean();
        res.json({ payment: existingPay, walletBalance: wallet?.balance ?? 0, idempotentReplay: true });
        return;
      }
      const debited = await WalletModel.findOneAndUpdate(
        { user: user._id, isFrozen: false, balance: { $gte: booking.price } },
        { $inc: { balance: -booking.price } },
        { new: true }
      );
      if (!debited) {
        res.status(400).json({ message: 'Insufficient balance or wallet frozen. Top up demo credit first.' });
        return;
      }
      booking.paymentStatus = 'Paid';
      await booking.save();

      const svc = booking.service as unknown as { title?: string };
      await WalletTransactionModel.create({
        user: user._id,
        reference: `SHW-${Date.now().toString().slice(-6)}`,
        type: 'Debit',
        description: `Payment for ${booking.trackingNumber} (${svc?.title || 'Service'})`,
        amount: booking.price,
        balanceAfter: debited.balance,
      });

      const count = (await PaymentModel.countDocuments()) + 1;
      const payment = await PaymentModel.create({
        receiptNumber: `RCP-2026-${String(count).padStart(4, '0')}`,
        transactionReference: `SHW-TXN-${Date.now().toString().slice(-6)}`,
        idempotencyKey: idempotencyKey || `pay-${booking._id}-${Date.now()}`,
        booking: booking._id,
        customer: user._id,
        provider: booking.provider,
        amount: booking.price,
        status: 'Paid',
      });
      res.json({ payment, walletBalance: debited.balance, idempotentReplay: false });
      return;
    }

    const existing = memPayments.find((p) => p.idempotencyKey === idempotencyKey);
    const wallet = memWallets.find((w) => w.user._id === user._id);
    if (existing) {
      res.json({ payment: existing, walletBalance: wallet?.balance ?? 0, idempotentReplay: true });
      return;
    }
    const booking = memBookings.find((b) => b._id === bookingId);
    if (!booking || !wallet) {
      res.status(404).json({ message: 'Booking or wallet not found.' });
      return;
    }
    if (wallet.isFrozen) {
      res.status(403).json({ message: 'Wallet is frozen.' });
      return;
    }
    if (wallet.balance < booking.price) {
      res.status(400).json({ message: 'Insufficient Sahulat Wallet balance. Please top up demo credit.' });
      return;
    }
    wallet.balance -= booking.price;
    booking.paymentStatus = 'Paid';
    memWalletTxs.unshift({
      _id: `tx-${Date.now()}`,
      userId: user._id,
      reference: `SHW-${Date.now().toString().slice(-6)}`,
      type: 'Debit',
      description: `Payment for ${booking.trackingNumber} (${booking.service.title})`,
      amount: booking.price,
      balanceAfter: wallet.balance,
      createdAt: new Date().toISOString(),
    });
    const payment: MemPayment = {
      _id: `pay-${Date.now()}`,
      receiptNumber: `RCP-2026-${String(memPayments.length + 1).padStart(4, '0')}`,
      transactionReference: `SHW-TXN-${Date.now().toString().slice(-6)}`,
      idempotencyKey: idempotencyKey || `pay-${Date.now()}`,
      booking,
      customer: memUsers.find((u) => u._id === user._id)!,
      provider: booking.provider,
      amount: booking.price,
      status: 'Paid',
      paidAt: new Date().toISOString(),
    };
    memPayments.unshift(payment);
    res.json({ payment, walletBalance: wallet.balance, idempotentReplay: false });
  });

  router.get('/payments/receipt/:id', requireAuth(), async (req, res) => {
    if ((req as AuthedRequest).useMongo) {
      const payment = await PaymentModel.findById(req.params.id)
        .populate({ path: 'booking', populate: { path: 'service' } })
        .populate('customer', 'name')
        .populate('provider', 'name')
        .lean();
      if (!payment) {
        res.status(404).json({ message: 'Receipt not found' });
        return;
      }
      const b = payment.booking as unknown as { trackingNumber: string; publicTrackingToken: string; service?: { title?: string } };
      res.json({
        receipt: {
          brand: 'Sahulat Pakistan',
          receiptNumber: payment.receiptNumber,
          bookingTrackingNumber: b.trackingNumber,
          publicTrackingToken: b.publicTrackingToken,
          customer: (payment.customer as unknown as { name: string }).name,
          provider: (payment.provider as unknown as { name: string }).name,
          service: b.service?.title || 'Sahulat Service',
          transactionReference: payment.transactionReference,
          date: payment.paidAt,
          paymentStatus: payment.status,
          amount: payment.amount,
        },
      });
      return;
    }

    const payment = memPayments.find((p) => p._id === req.params.id);
    if (!payment) {
      res.status(404).json({ message: 'Receipt not found' });
      return;
    }
    res.json({
      receipt: {
        brand: 'Sahulat Pakistan',
        receiptNumber: payment.receiptNumber,
        bookingTrackingNumber: payment.booking.trackingNumber,
        publicTrackingToken: payment.booking.publicTrackingToken,
        customer: payment.customer.name,
        provider: payment.provider.name,
        service: payment.booking.service.title,
        transactionReference: payment.transactionReference,
        date: payment.paidAt,
        paymentStatus: payment.status,
        amount: payment.amount,
      },
    });
  });

  // ---------- Reviews ----------
  router.get('/reviews', async (_req, res) => {
    const useMongo = await connectMongo();
    if (useMongo) {
      const list = await ReviewModel.find()
        .populate('service', 'title')
        .populate('booking', 'trackingNumber')
        .populate('customer', 'name')
        .populate('provider', 'name')
        .sort({ createdAt: -1 })
        .lean();
      res.json({ reviews: list });
      return;
    }
    res.json({ reviews: memReviews });
  });

  router.post('/reviews', requireAuth(['customer']), async (req, res) => {
    const { currentUser, useMongo } = req as AuthedRequest;
    const user = currentUser!;
    const { bookingId, rating, comment } = req.body || {};

    if (useMongo) {
      const booking = await BookingModel.findById(bookingId);
      if (!booking || String(booking.customer) !== user._id) {
        res.status(404).json({ message: 'Booking not found' });
        return;
      }
      const created = await ReviewModel.create({
        booking: booking._id,
        service: booking.service,
        customer: user._id,
        provider: booking.provider,
        rating: Math.min(5, Math.max(1, Number(rating) || 5)),
        comment: String(comment || ''),
      });
      const all = await ReviewModel.find({ provider: booking.provider }).lean();
      const avg = all.reduce((sum, r) => sum + r.rating, 0) / Math.max(1, all.length);
      await ProviderProfileModel.updateOne(
        { user: booking.provider },
        { averageRating: Number(avg.toFixed(2)), reviewCount: all.length }
      );
      res.status(201).json({ review: created });
      return;
    }

    const booking = memBookings.find((b) => b._id === bookingId);
    if (!booking) {
      res.status(404).json({ message: 'Booking not found' });
      return;
    }
    const created: MemReview = {
      _id: `rev-${Date.now()}`,
      booking,
      service: booking.service,
      customer: memUsers.find((u) => u._id === user._id)!,
      provider: booking.provider,
      rating: Number(rating) || 5,
      comment: String(comment || ''),
      createdAt: new Date().toISOString(),
    };
    memReviews.unshift(created);
    res.status(201).json({ review: created });
  });

  // ---------- Notifications ----------
  router.get('/notifications', requireAuth(), async (req, res) => {
    const { currentUser, useMongo } = req as AuthedRequest;
    const user = currentUser!;
    if (useMongo) {
      const query = user.role === 'admin' ? {} : { user: user._id };
      const list = await NotificationModel.find(query).sort({ createdAt: -1 }).limit(50).lean();
      res.json({
        notifications: list,
        unreadCount: list.filter((n) => !n.isRead).length,
        serverTimestamp: new Date().toISOString(),
      });
      return;
    }
    const list = memNotifications.filter((n) => n.userId === user._id || user.role === 'admin');
    res.json({
      notifications: list,
      unreadCount: list.filter((n) => !n.isRead).length,
      serverTimestamp: new Date().toISOString(),
    });
  });

  router.patch('/notifications/:id/read', requireAuth(), async (req, res) => {
    if ((req as AuthedRequest).useMongo) {
      await NotificationModel.findByIdAndUpdate(req.params.id, { isRead: true });
      res.json({ ok: true });
      return;
    }
    const item = memNotifications.find((n) => n._id === req.params.id);
    if (item) item.isRead = true;
    res.json({ ok: true });
  });

  router.patch('/notifications/read-all', requireAuth(), async (req, res) => {
    const { currentUser, useMongo } = req as AuthedRequest;
    const user = currentUser!;
    if (useMongo) {
      const query = user.role === 'admin' ? {} : { user: user._id };
      await NotificationModel.updateMany(query, { isRead: true });
      res.json({ ok: true });
      return;
    }
    memNotifications.forEach((n) => {
      if (n.userId === user._id || user.role === 'admin') n.isRead = true;
    });
    res.json({ ok: true });
  });

  // ---------- Provider Routes ----------
  router.get('/providers/me/profile', requireAuth(['provider']), async (req, res) => {
    const { currentUser, useMongo } = req as AuthedRequest;
    const user = currentUser!;
    if (useMongo) {
      const profile = await ProviderProfileModel.findOne({ user: user._id }).lean();
      res.json({
        profile: profile ? { ...profile, user: String(profile.user) } : null,
        availability: profile?.availability || defaultAvailability(),
      });
      return;
    }
    const profile = memProviderProfiles.find((p) => p.user._id === user._id) || null;
    res.json({
      profile: profile ? { ...profile, user: user._id } : null,
      availability: profile?.availability || defaultAvailability(),
    });
  });

  router.get('/providers/me/dashboard', requireAuth(['provider']), async (req, res) => {
    const { currentUser, useMongo } = req as AuthedRequest;
    const user = currentUser!;
    if (useMongo) {
      const [profile, jobs] = await Promise.all([
        ProviderProfileModel.findOne({ user: user._id }).lean(),
        BookingModel.find({ provider: user._id })
          .populate('service')
          .populate('customer', 'name phone')
          .sort({ createdAt: -1 })
          .lean(),
      ]);
      const completedPaid = jobs.filter((j) => j.bookingStatus === 'Completed' && j.paymentStatus === 'Paid');
      const pendingPay = jobs.filter((j) => j.bookingStatus === 'Completed' && j.paymentStatus === 'Unpaid');
      res.json({
        profile,
        jobs,
        stats: {
          totalEarnings: completedPaid.reduce((s, j) => s + j.price, 0),
          pendingPayout: pendingPay.reduce((s, j) => s + j.price, 0),
          requestedJobs: jobs.filter((j) => j.bookingStatus === 'Requested').length,
          activeJobs: jobs.filter((j) => ['Accepted', 'On the way', 'In Progress'].includes(j.bookingStatus)).length,
          completedJobs: jobs.filter((j) => j.bookingStatus === 'Completed').length,
        },
        serverTimestamp: new Date().toISOString(),
      });
      return;
    }

    const profile = memProviderProfiles.find((p) => p.user._id === user._id) || null;
    const jobs = memBookings.filter((b) => b.provider._id === user._id);
    const completedPaid = jobs.filter((j) => j.bookingStatus === 'Completed' && j.paymentStatus === 'Paid');
    const pendingPay = jobs.filter((j) => j.bookingStatus === 'Completed' && j.paymentStatus === 'Unpaid');
    res.json({
      profile,
      jobs,
      stats: {
        totalEarnings: completedPaid.reduce((s, j) => s + j.price, 0),
        pendingPayout: pendingPay.reduce((s, j) => s + j.price, 0),
        requestedJobs: jobs.filter((j) => j.bookingStatus === 'Requested').length,
        activeJobs: jobs.filter((j) => ['Accepted', 'On the way', 'In Progress'].includes(j.bookingStatus)).length,
        completedJobs: jobs.filter((j) => j.bookingStatus === 'Completed').length,
      },
      serverTimestamp: new Date().toISOString(),
    });
  });

  router.post('/providers/apply', requireAuth(['provider']), async (req, res) => {
    const { currentUser, useMongo } = req as AuthedRequest;
    const user = currentUser!;
    const { businessName, bio, experienceYears, cnicNumber, city, operatingAreas, categoryIds, serviceIds } = req.body || {};
    const masked = cnicNumber ? `${String(cnicNumber).slice(0, 5)}-****${String(cnicNumber).slice(-4)}` : '42201-****000-1';

    if (useMongo) {
      const profile = await ProviderProfileModel.findOneAndUpdate(
        { user: user._id },
        {
          businessName,
          bio,
          experienceYears: Number(experienceYears) || 2,
          cnicMasked: masked,
          city,
          operatingAreas: operatingAreas || [city],
          categories: categoryIds || [],
          services: serviceIds || [],
        },
        { new: true, upsert: true }
      );
      res.json({ profile });
      return;
    }

    let profile = memProviderProfiles.find((p) => p.user._id === user._id);
    if (!profile) {
      profile = {
        _id: `prov-${Date.now()}`,
        user: memUsers.find((u) => u._id === user._id)!,
        businessName,
        bio,
        experienceYears: Number(experienceYears) || 2,
        cnicMasked: masked,
        city,
        operatingAreas: operatingAreas || [city],
        verificationStatus: 'Pending',
        averageRating: 0,
        reviewCount: 0,
        completedJobsCount: 0,
        categories: memCategories.filter((c) => (categoryIds || []).includes(c._id)),
        services: memServices.filter((s) => (serviceIds || []).includes(s._id)),
        documents: [],
        availability: defaultAvailability(),
      };
      memProviderProfiles.push(profile);
    } else {
      profile.businessName = businessName;
      profile.bio = bio;
      profile.experienceYears = Number(experienceYears) || profile.experienceYears;
      profile.cnicMasked = masked;
      profile.city = city;
      profile.operatingAreas = operatingAreas || profile.operatingAreas;
      profile.categories = memCategories.filter((c) => (categoryIds || []).includes(c._id));
      profile.services = memServices.filter((s) => (serviceIds || []).includes(s._id));
    }
    res.json({ profile });
  });

  router.put('/providers/availability', requireAuth(['provider']), async (req, res) => {
    const { currentUser, useMongo } = req as AuthedRequest;
    const schedule = Array.isArray(req.body?.schedule) ? req.body.schedule : [];
    if (useMongo) {
      const profile = await ProviderProfileModel.findOneAndUpdate(
        { user: currentUser!._id },
        { availability: schedule },
        { new: true }
      ).lean();
      res.json({ availability: profile?.availability || [] });
      return;
    }
    const profile = memProviderProfiles.find((p) => p.user._id === currentUser!._id);
    if (profile) profile.availability = schedule;
    res.json({ availability: profile?.availability || [] });
  });

  router.post('/providers/documents', requireAuth(['provider']), async (req, res) => {
    const { currentUser, useMongo } = req as AuthedRequest;
    const docEntry = {
      docType: 'cnic_front',
      originalName: `verification-doc-${Date.now()}.pdf`,
      size: 124500,
      storageType: 'Protected Vault',
      uploadedAt: new Date(),
    };
    if (useMongo) {
      const profile = await ProviderProfileModel.findOneAndUpdate(
        { user: currentUser!._id },
        { $push: { documents: docEntry } },
        { new: true }
      ).lean();
      res.json({ ok: true, profile });
      return;
    }
    const profile = memProviderProfiles.find((p) => p.user._id === currentUser!._id);
    if (profile) {
      profile.documents.push({
        _id: `doc-${Date.now()}`,
        docType: docEntry.docType,
        originalName: docEntry.originalName,
        size: docEntry.size,
        storageType: docEntry.storageType,
        uploadedAt: docEntry.uploadedAt.toISOString(),
      });
    }
    res.json({ ok: true, profile });
  });

  router.get('/providers/:userId/documents/:docId', requireAuth(), async (req, res) => {
    const { currentUser, useMongo } = req as AuthedRequest;
    if (currentUser!.role !== 'admin' && currentUser!._id !== req.params.userId) {
      res.status(403).json({ message: 'Forbidden' });
      return;
    }
    if (useMongo) {
      const profile = await ProviderProfileModel.findOne({ user: req.params.userId }).lean();
      const doc = (profile?.documents || []).find((d: { _id: unknown }) => String(d._id) === req.params.docId);
      res.json({ document: doc || { originalName: 'verification-document.pdf' } });
      return;
    }
    const profile = memProviderProfiles.find((p) => p.user._id === req.params.userId);
    const doc = profile?.documents.find((d) => d._id === req.params.docId);
    res.json({ document: doc || { originalName: 'verification-document.pdf' } });
  });

  // ---------- Admin Routes ----------
  router.get('/admin/overview', requireAuth(['admin']), async (req, res) => {
    if ((req as AuthedRequest).useMongo) {
      const [allPayments, allBookings, allProviders, customerCount] = await Promise.all([
        PaymentModel.find().lean(),
        BookingModel.find().populate({ path: 'service', populate: { path: 'category' } }).sort({ createdAt: -1 }).lean(),
        ProviderProfileModel.find().lean(),
        UserModel.countDocuments({ role: 'customer' }),
      ]);
      const statusCounts: Record<string, number> = {};
      const areaCounts: Record<string, number> = {};
      const catCounts: Record<string, number> = {};
      for (const b of allBookings) {
        statusCounts[b.bookingStatus] = (statusCounts[b.bookingStatus] || 0) + 1;
        areaCounts[b.area] = (areaCounts[b.area] || 0) + 1;
        const catName = (b.service as unknown as { category?: { name?: string } })?.category?.name || 'General';
        catCounts[catName] = (catCounts[catName] || 0) + 1;
      }
      res.json({
        stats: {
          simulatedRevenue: allPayments.reduce((s, p) => s + p.amount, 0),
          paidTransactions: allPayments.length,
          totalBookings: allBookings.length,
          completedBookings: allBookings.filter((b) => b.bookingStatus === 'Completed').length,
          cancelledBookings: allBookings.filter((b) => b.bookingStatus === 'Cancelled').length,
          verifiedProviders: allProviders.filter((p) => p.verificationStatus === 'Approved').length,
          totalProviders: allProviders.length,
          pendingApplications: allProviders.filter((p) => p.verificationStatus === 'Pending').length,
          totalCustomers: customerCount,
        },
        charts: {
          revenueOverTime: [
            { date: 'Mon', revenue: 4200 },
            { date: 'Tue', revenue: 6800 },
            { date: 'Wed', revenue: 5400 },
            { date: 'Thu', revenue: 9100 },
            { date: 'Fri', revenue: allPayments.reduce((s, p) => s + p.amount, 0) },
          ],
          bookingsByStatus: Object.entries(statusCounts).map(([status, count]) => ({ status, count })),
          bookingsByCategory: Object.entries(catCounts).map(([category, count]) => ({ category, count })),
          bookingsByArea: Object.entries(areaCounts).map(([area, count]) => ({ area, count })),
        },
        recentBookings: allBookings.slice(0, 10),
        serverTimestamp: new Date().toISOString(),
      });
      return;
    }

    res.json({
      stats: {
        simulatedRevenue: memPayments.reduce((s, p) => s + p.amount, 0),
        paidTransactions: memPayments.length,
        totalBookings: memBookings.length,
        completedBookings: memBookings.filter((b) => b.bookingStatus === 'Completed').length,
        cancelledBookings: memBookings.filter((b) => b.bookingStatus === 'Cancelled').length,
        verifiedProviders: memProviderProfiles.filter((p) => p.verificationStatus === 'Approved').length,
        totalProviders: memProviderProfiles.length,
        pendingApplications: memProviderProfiles.filter((p) => p.verificationStatus === 'Pending').length,
        totalCustomers: memUsers.filter((u) => u.role === 'customer').length,
      },
      charts: {
        revenueOverTime: [
          { date: 'Mon', revenue: 4200 },
          { date: 'Tue', revenue: 6800 },
          { date: 'Wed', revenue: 5400 },
          { date: 'Thu', revenue: 9100 },
          { date: 'Fri', revenue: 11200 },
        ],
        bookingsByStatus: [
          { status: 'Requested', count: memBookings.filter((b) => b.bookingStatus === 'Requested').length },
          { status: 'Accepted', count: memBookings.filter((b) => b.bookingStatus === 'Accepted').length },
          { status: 'Completed', count: memBookings.filter((b) => b.bookingStatus === 'Completed').length },
        ],
        bookingsByCategory: [
          { category: 'AC & HVAC', count: 14 },
          { category: 'Electrical', count: 9 },
          { category: 'Physician', count: 7 },
          { category: 'Tutors', count: 6 },
        ],
        bookingsByArea: [
          { area: 'Gulshan-e-Iqbal', count: 18 },
          { area: 'DHA Phase 6', count: 11 },
          { area: 'Gulberg', count: 8 },
          { area: 'F-7 Islamabad', count: 5 },
        ],
      },
      recentBookings: memBookings,
      serverTimestamp: new Date().toISOString(),
    });
  });

  router.get('/admin/users', requireAuth(['admin']), async (req, res) => {
    const role = String(req.query.role || '');
    const q = String(req.query.q || '').trim();
    if ((req as AuthedRequest).useMongo) {
      const query: Record<string, unknown> = {};
      if (role && role !== 'all') query.role = role;
      if (q) {
        const re = new RegExp(escapeRegex(q), 'i');
        query.$or = [{ name: re }, { email: re }, { city: re }];
      }
      const list = await UserModel.find(query).select('-passwordHash').sort({ createdAt: -1 }).lean();
      res.json({ users: list });
      return;
    }

    let list = memUsers.slice();
    if (role && role !== 'all') list = list.filter((u) => u.role === role);
    if (q) {
      const ql = q.toLowerCase();
      list = list.filter((u) => u.name.toLowerCase().includes(ql) || u.email.toLowerCase().includes(ql) || u.city.toLowerCase().includes(ql));
    }
    res.json({ users: list.map(sanitizeUser) });
  });

  router.patch('/admin/users/:id/toggle-active', requireAuth(['admin']), async (req, res) => {
    if ((req as AuthedRequest).useMongo) {
      const user = await UserModel.findById(req.params.id);
      if (user) {
        user.isActive = !user.isActive;
        await user.save();
      }
      res.json({ user: user ? sanitizeUser(user) : null });
      return;
    }
    const u = memUsers.find((x) => x._id === req.params.id);
    if (u) u.isActive = !u.isActive;
    res.json({ user: u ? sanitizeUser(u) : null });
  });

  router.get('/admin/providers', requireAuth(['admin']), async (req, res) => {
    const status = String(req.query.status || '');
    if ((req as AuthedRequest).useMongo) {
      const query: Record<string, unknown> = {};
      if (status && status !== 'All') query.verificationStatus = status;
      const list = await ProviderProfileModel.find(query).populate('user', '-passwordHash').sort({ createdAt: -1 }).lean();
      res.json({ providers: list });
      return;
    }
    let list = memProviderProfiles.slice();
    if (status && status !== 'All') list = list.filter((p) => p.verificationStatus === status);
    res.json({ providers: list.map((p) => ({ ...p, user: sanitizeUser(p.user) })) });
  });

  router.patch('/admin/providers/:id/verify', requireAuth(['admin']), async (req, res) => {
    const decision = req.body?.decision || 'Approved';
    const rejectionReason = req.body?.rejectionReason || '';
    if ((req as AuthedRequest).useMongo) {
      const provider = await ProviderProfileModel.findByIdAndUpdate(
        req.params.id,
        { verificationStatus: decision, rejectionReason },
        { new: true }
      ).lean();
      res.json({ provider });
      return;
    }
    const p = memProviderProfiles.find((x) => x._id === req.params.id);
    if (p) {
      p.verificationStatus = decision;
      p.rejectionReason = rejectionReason;
    }
    res.json({ provider: p });
  });

  router.get('/admin/bookings', requireAuth(['admin']), async (req, res) => {
    const status = String(req.query.status || '');
    if ((req as AuthedRequest).useMongo) {
      const query: Record<string, unknown> = {};
      if (status && status !== 'All') query.bookingStatus = status;
      const list = await BookingModel.find(query)
        .populate('service')
        .populate('customer', 'name email')
        .populate('provider', 'name email')
        .sort({ createdAt: -1 })
        .lean();
      res.json({ bookings: list });
      return;
    }
    const list = status && status !== 'All' ? memBookings.filter((b) => b.bookingStatus === status) : memBookings;
    res.json({ bookings: list });
  });

  router.get('/admin/wallets', requireAuth(['admin']), async (req, res) => {
    if ((req as AuthedRequest).useMongo) {
      const list = await WalletModel.find().populate('user', 'name email role').lean();
      res.json({ wallets: list });
      return;
    }
    res.json({ wallets: memWallets.map((w) => ({ ...w, user: sanitizeUser(w.user) })) });
  });

  router.patch('/admin/wallets/:id/toggle-freeze', requireAuth(['admin']), async (req, res) => {
    if ((req as AuthedRequest).useMongo) {
      const wallet = await WalletModel.findById(req.params.id);
      if (wallet) {
        wallet.isFrozen = !wallet.isFrozen;
        await wallet.save();
      }
      res.json({ wallet });
      return;
    }
    const w = memWallets.find((x) => x._id === req.params.id);
    if (w) w.isFrozen = !w.isFrozen;
    res.json({ wallet: w });
  });

  router.post('/admin/wallets/:userId/credit', requireAuth(['admin']), async (req, res) => {
    const amount = Number(req.body?.amount || 2500);
    const description = String(req.body?.description || 'Admin Demo Credit Grant');
    if ((req as AuthedRequest).useMongo) {
      const wallet = await WalletModel.findOneAndUpdate(
        { user: req.params.userId },
        { $inc: { balance: amount } },
        { new: true, upsert: true }
      );
      await WalletTransactionModel.create({
        user: req.params.userId,
        reference: `SHW-ADM-${Date.now().toString().slice(-4)}`,
        type: 'Credit',
        description,
        amount,
        balanceAfter: wallet.balance,
      });
      res.json({ wallet });
      return;
    }
    const w = memWallets.find((x) => x.user._id === req.params.userId);
    if (w) {
      w.balance += amount;
      memWalletTxs.unshift({
        _id: `tx-${Date.now()}`,
        userId: w.user._id,
        reference: `SHW-ADM-${Date.now().toString().slice(-4)}`,
        type: 'Credit',
        description,
        amount,
        balanceAfter: w.balance,
        createdAt: new Date().toISOString(),
      });
    }
    res.json({ wallet: w });
  });

  router.get('/admin/payments', requireAuth(['admin']), async (req, res) => {
    if ((req as AuthedRequest).useMongo) {
      const list = await PaymentModel.find()
        .populate('customer', 'name email')
        .populate('provider', 'name email')
        .sort({ paidAt: -1 })
        .lean();
      res.json({ payments: list });
      return;
    }
    res.json({ payments: memPayments });
  });

  router.get('/reports/preview', requireAuth(['admin']), async (req, res) => {
    const type = String(req.query.type || 'bookings');
    if ((req as AuthedRequest).useMongo) {
      if (type === 'payments' || type === 'revenue') {
        const list = await PaymentModel.find().populate('customer', 'name').populate('provider', 'name').lean();
        res.json({
          title: `Sahulat ${type.toUpperCase()} Report`,
          headers: ['Receipt #', 'Customer', 'Provider', 'Amount (PKR)', 'Status'],
          rows: list.map((p) => [
            p.receiptNumber,
            (p.customer as unknown as { name?: string })?.name || '-',
            (p.provider as unknown as { name?: string })?.name || '-',
            p.amount,
            p.status,
          ]),
        });
        return;
      }
      const list = await BookingModel.find().populate('service', 'title').lean();
      res.json({
        title: `Sahulat ${type.toUpperCase()} Report`,
        headers: ['Tracking #', 'Service', 'City', 'Status', 'Amount (PKR)'],
        rows: list.map((b) => [
          b.trackingNumber,
          (b.service as unknown as { title?: string })?.title || '-',
          b.city,
          b.bookingStatus,
          b.price,
        ]),
      });
      return;
    }

    if (type === 'payments' || type === 'revenue') {
      res.json({
        title: `Sahulat ${type.toUpperCase()} Report`,
        headers: ['Receipt #', 'Customer', 'Provider', 'Amount (PKR)', 'Status'],
        rows: memPayments.map((p) => [p.receiptNumber, p.customer.name, p.provider.name, p.amount, p.status]),
      });
      return;
    }
    res.json({
      title: `Sahulat ${type.toUpperCase()} Report`,
      headers: ['Tracking #', 'Service', 'City', 'Status', 'Amount (PKR)'],
      rows: memBookings.map((b) => [b.trackingNumber, b.service.title, b.city, b.bookingStatus, b.price]),
    });
  });

  router.get('/reports/export/:format', requireAuth(['admin']), async (req, res) => {
    if ((req as AuthedRequest).useMongo) {
      const list = await BookingModel.find().populate('service', 'title').lean();
      const csv = [
        'Tracking #,Service,City,Status,Price',
        ...list.map(
          (b) => `${b.trackingNumber},"${(b.service as unknown as { title?: string })?.title || ''}",${b.city},${b.bookingStatus},${b.price}`
        ),
      ].join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.send(csv);
      return;
    }
    const csv = [
      'Tracking #,Service,City,Status,Price',
      ...memBookings.map((b) => `${b.trackingNumber},"${b.service.title}",${b.city},${b.bookingStatus},${b.price}`),
    ].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.send(csv);
  });

  return router;
}
