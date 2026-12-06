import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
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

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose | null> | null;
  seeded: boolean;
}

const globalWithMongoose = globalThis as typeof globalThis & {
  __sahulatMongooseCache?: MongooseCache;
};

const cache: MongooseCache = globalWithMongoose.__sahulatMongooseCache || {
  conn: null,
  promise: null,
  seeded: false,
};
globalWithMongoose.__sahulatMongooseCache = cache;

function defaultAvailability() {
  return [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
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
}

async function ensureSeeded() {
  if (cache.seeded) return;
  const existingCount = await CategoryModel.countDocuments();
  if (existingCount > 0) {
    cache.seeded = true;
    return;
  }

  const cats = await CategoryModel.insertMany([
    { name: 'AC & HVAC Care', nameUr: 'اے سی اور ایچ وی اے سی', slug: 'ac-hvac', pillar: 'Home', isActive: true },
    { name: 'Electrical Wiring', nameUr: 'الیکٹریکل وائرنگ', slug: 'electrical', pillar: 'Home', isActive: true },
    { name: 'Plumbing & Leak Fix', nameUr: 'پلمبنگ اور لیک فکس', slug: 'plumbing', pillar: 'Home', isActive: true },
    { name: 'Home Deep Cleaning', nameUr: 'گھر کی صفائی', slug: 'cleaning', pillar: 'Home', isActive: true },
    { name: 'General Physician', nameUr: 'جنرل فزیشن', slug: 'physician', pillar: 'Health', isActive: true },
    { name: 'Physiotherapy', nameUr: 'فزیوتھراپی', slug: 'physiotherapy', pillar: 'Health', isActive: true },
    { name: 'Lab Sample Collection', nameUr: 'لیب سیمپل کلیکشن', slug: 'diagnostics', pillar: 'Health', isActive: true },
    { name: 'Nursing & Eldercare', nameUr: 'نرسنگ کیئر', slug: 'nursing', pillar: 'Health', isActive: true },
    { name: 'O/A-Level Home Tutor', nameUr: 'او/اے لیول ہوم ٹیوٹر', slug: 'tutors', pillar: 'Education', isActive: true },
    { name: 'FSc & Matric Coaching', nameUr: 'میٹرک اور ایف ایس سی کوچنگ', slug: 'fsc-coaching', pillar: 'Education', isActive: true },
    { name: 'Laptop & IT Repair', nameUr: 'لیپ ٹاپ اور آئی ٹی مرمت', slug: 'it-repair', pillar: 'Education', isActive: true },
    { name: 'Solar & UPS Setup', nameUr: 'سولر اور یو پی ایس', slug: 'solar-ups', pillar: 'Home', isActive: true },
    { name: 'Dental Home Checkup', nameUr: 'ڈینٹل چیک اپ', slug: 'dental', pillar: 'Health', isActive: true },
    { name: 'Appliance Care', nameUr: 'آلات کی دیکھ بھال', slug: 'appliances', pillar: 'Other', isActive: true },
  ]);

  const svcs = await ServiceModel.insertMany([
    {
      title: 'Inverter AC Master Wash & Gas Check',
      titleUr: 'انورٹر اے سی ماسٹر واش اور گیس چیک',
      slug: 'inverter-ac-master-wash',
      description: 'Complete indoor/outdoor pressure jet wash, drain line flush, and refrigerant pressure diagnostics.',
      descriptionUr: 'انڈور اور آؤٹ ڈور یونٹ کی مکمل صفائی اور گیس پریشر چیک۔',
      category: cats[0]._id,
      basePrice: 2800,
      durationMinutes: 75,
      featured: true,
      areas: ['Karachi', 'Gulshan-e-Iqbal', 'DHA Phase 6', 'Lahore', 'Gulberg', 'Islamabad'],
      imageUrl: '/assets/images/hero_sahulat_services_1796541883971.jpg',
    },
    {
      title: 'DB Breaker & Home Electrical Safety Audit',
      titleUr: 'الیکٹریکل سیفٹی آڈٹ اور بریکر مرمت',
      slug: 'electrical-safety-audit',
      description: 'Certified electrician inspection for distribution boards, earthing, UPS changeover, and load balancing.',
      descriptionUr: 'ڈسٹری بیوشن بورڈ، ارتھنگ اور یو پی ایس کنکشن کا مکمل معائنہ۔',
      category: cats[1]._id,
      basePrice: 1800,
      durationMinutes: 60,
      featured: true,
      areas: ['Karachi', 'Gulshan-e-Iqbal', 'Lahore', 'Islamabad'],
      imageUrl: '/assets/images/category_home_repair_1796541884217.jpg',
    },
    {
      title: 'Home Clinical Consultation & Vitals Check',
      titleUr: 'گھر پر ڈاکٹر کا معائنہ اور وائٹلز چیک',
      slug: 'home-clinical-consultation',
      description: 'PMC-verified physician visit for fever, blood pressure, blood glucose screening, and prescription review.',
      descriptionUr: 'پی ایم سی تصدیق شدہ ڈاکٹر کا گھر پر مکمل طبی معائنہ۔',
      category: cats[4]._id,
      basePrice: 3500,
      durationMinutes: 45,
      featured: true,
      areas: ['Karachi', 'DHA Phase 6', 'Lahore', 'Gulberg', 'Islamabad'],
      imageUrl: '/assets/images/category_healthcare_1796541885227.jpg',
    },
    {
      title: 'O/A-Level Mathematics & Physics Session',
      titleUr: 'او/اے لیول ریاضی اور فزکس ٹیوشن',
      slug: 'o-a-level-stem-tutor',
      description: '1-on-1 diagnostic tutoring session covering past papers, concept mastery, and exam pacing.',
      descriptionUr: 'پاسٹ پیپرز اور امتحانی تیاری کے لیے ون آن ون ٹیوشن سیشن۔',
      category: cats[8]._id,
      basePrice: 2500,
      durationMinutes: 90,
      featured: true,
      areas: ['Karachi', 'Lahore', 'Gulberg', 'Islamabad'],
      imageUrl: '/assets/images/category_education_tech_1796541884991.jpg',
    },
    {
      title: 'Kitchen & Washroom Concealed Leak Repair',
      titleUr: 'پلمبنگ اور پوشیدہ لیکیج کی مرمت',
      slug: 'plumbing-leak-repair',
      description: 'Pressure testing, mixer cartridge replacement, and trap sealing by verified plumbers.',
      descriptionUr: 'نلکوں، مکسر اور پائپ لیکیج کی مکمل مرمت۔',
      category: cats[2]._id,
      basePrice: 2200,
      durationMinutes: 60,
      featured: false,
      areas: ['Karachi', 'Gulshan-e-Iqbal', 'Lahore'],
      imageUrl: '/assets/images/category_home_repair_1796541884217.jpg',
    },
    {
      title: 'Laptop SSD Upgrade & Thermal Service',
      titleUr: 'لیپ ٹاپ ایس ایس ڈی اپ گریڈ اور سروس',
      slug: 'laptop-ssd-thermal-service',
      description: 'On-site NVMe upgrade, thermal paste renewal, and OS optimization with data backup care.',
      descriptionUr: 'لیپ ٹاپ کی رفتار بڑھانے اور کولنگ سروس کی سہولت۔',
      category: cats[10]._id,
      basePrice: 3000,
      durationMinutes: 60,
      featured: false,
      areas: ['Karachi', 'Lahore', 'Islamabad'],
      imageUrl: '/assets/images/category_education_tech_1796541884991.jpg',
    },
  ]);

  const [custHash, provHash, adminHash] = await Promise.all([
    bcrypt.hash('Customer123!', 10),
    bcrypt.hash('Provider123!', 10),
    bcrypt.hash('Admin123!', 10),
  ]);

  const seededUsers = await UserModel.insertMany([
    {
      name: 'Ayesha Siddiqui',
      email: 'customer@sahulat.test',
      passwordHash: custHash,
      role: 'customer',
      phone: '+92-300-5550101',
      city: 'Karachi',
      area: 'Gulshan-e-Iqbal',
      address: 'House B-42, Block 13-D, Gulshan-e-Iqbal',
      preferredLanguage: 'en',
      isActive: true,
    },
    {
      name: 'Bilal Ahmed',
      email: 'provider@sahulat.test',
      passwordHash: provHash,
      role: 'provider',
      phone: '+92-321-5550202',
      city: 'Karachi',
      area: 'Gulshan-e-Iqbal',
      address: 'Workshop 12, Rashid Minhas Road',
      preferredLanguage: 'en',
      isActive: true,
    },
    {
      name: 'Zainab Raza',
      email: 'pending.provider@sahulat.test',
      passwordHash: provHash,
      role: 'provider',
      phone: '+92-333-5550303',
      city: 'Lahore',
      area: 'Gulberg',
      address: 'Suite 4, Main Boulevard Gulberg',
      preferredLanguage: 'en',
      isActive: true,
    },
    {
      name: 'Sahulat Operations Admin',
      email: 'admin@sahulat.test',
      passwordHash: adminHash,
      role: 'admin',
      phone: '+92-300-5550999',
      city: 'Islamabad',
      area: 'F-7',
      address: 'Sahulat HQ, Blue Area',
      preferredLanguage: 'en',
      isActive: true,
    },
  ]);

  await ProviderProfileModel.insertMany([
    {
      user: seededUsers[1]._id,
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
      categories: [cats[0]._id, cats[1]._id, cats[2]._id],
      services: [svcs[0]._id, svcs[1]._id, svcs[4]._id],
      documents: [
        {
          docType: 'cnic_front',
          originalName: 'cnic-front-bilal.jpg',
          size: 184320,
          storageType: 'Protected Vault',
        },
      ],
      availability: defaultAvailability(),
    },
    {
      user: seededUsers[2]._id,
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
      categories: [cats[4]._id, cats[8]._id, cats[10]._id],
      services: [svcs[2]._id, svcs[3]._id, svcs[5]._id],
      documents: [
        {
          docType: 'cnic_front',
          originalName: 'cnic-front-zainab.jpg',
          size: 152400,
          storageType: 'Protected Vault',
        },
      ],
      availability: defaultAvailability(),
    },
  ]);

  await WalletModel.insertMany([
    { user: seededUsers[0]._id, balance: 15000, isFrozen: false },
    { user: seededUsers[1]._id, balance: 28400, isFrozen: false },
    { user: seededUsers[2]._id, balance: 3500, isFrozen: false },
  ]);

  await WalletTransactionModel.insertMany([
    {
      user: seededUsers[0]._id,
      reference: 'SHW-2026-8801',
      type: 'Credit',
      description: 'Initial Sahulat Demo Wallet Balance',
      amount: 17800,
      balanceAfter: 17800,
    },
    {
      user: seededUsers[0]._id,
      reference: 'SHW-2026-8802',
      type: 'Debit',
      description: 'Payment for SH-2026-0001 (Inverter AC Master Wash)',
      amount: 2800,
      balanceAfter: 15000,
    },
  ]);

  const seededBookings = await BookingModel.insertMany([
    {
      trackingNumber: 'SH-2026-0001',
      publicTrackingToken: 'SH-PUB-2026-0001',
      service: svcs[0]._id,
      customer: seededUsers[0]._id,
      provider: seededUsers[1]._id,
      description: '1.5 Ton inverter AC cooling reduced; needs indoor coil pressure wash.',
      address: 'House B-42, Block 13-D, Gulshan-e-Iqbal',
      area: 'Gulshan-e-Iqbal',
      city: 'Karachi',
      bookingDate: new Date().toISOString().slice(0, 10),
      bookingTime: '11:00',
      price: 2800,
      bookingStatus: 'Completed',
      paymentStatus: 'Paid',
    },
    {
      trackingNumber: 'SH-2026-0002',
      publicTrackingToken: 'SH-PUB-2026-0002',
      service: svcs[1]._id,
      customer: seededUsers[0]._id,
      provider: seededUsers[1]._id,
      description: 'Main DB breaker trips when running UPS and water motor together.',
      address: 'House B-42, Block 13-D, Gulshan-e-Iqbal',
      area: 'Gulshan-e-Iqbal',
      city: 'Karachi',
      bookingDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      bookingTime: '14:00',
      price: 1800,
      bookingStatus: 'Accepted',
      paymentStatus: 'Unpaid',
    },
  ]);

  await BookingHistoryModel.insertMany([
    {
      booking: seededBookings[0]._id,
      previousStatus: null,
      newStatus: 'Requested',
      note: 'Booking submitted by customer.',
      updatedByRole: 'customer',
      updatedBy: seededUsers[0]._id,
    },
    {
      booking: seededBookings[0]._id,
      previousStatus: 'Requested',
      newStatus: 'Completed',
      note: 'Service completed and pressure tested.',
      updatedByRole: 'provider',
      updatedBy: seededUsers[1]._id,
    },
    {
      booking: seededBookings[1]._id,
      previousStatus: null,
      newStatus: 'Requested',
      note: 'Booking created via Sahulat portal.',
      updatedByRole: 'customer',
      updatedBy: seededUsers[0]._id,
    },
    {
      booking: seededBookings[1]._id,
      previousStatus: 'Requested',
      newStatus: 'Accepted',
      note: 'Accepted — technician scheduled for arrival.',
      updatedByRole: 'provider',
      updatedBy: seededUsers[1]._id,
    },
  ]);

  await PaymentModel.create({
    receiptNumber: 'RCP-2026-0001',
    transactionReference: 'SHW-TXN-901284',
    idempotencyKey: 'seed-pay-1',
    booking: seededBookings[0]._id,
    customer: seededUsers[0]._id,
    provider: seededUsers[1]._id,
    amount: 2800,
    status: 'Paid',
  });

  await ReviewModel.create({
    booking: seededBookings[0]._id,
    service: svcs[0]._id,
    customer: seededUsers[0]._id,
    provider: seededUsers[1]._id,
    rating: 5,
    comment: 'Arrived on time in Gulshan-e-Iqbal, cleaned both units thoroughly, and left zero mess.',
  });

  await NotificationModel.insertMany([
    {
      user: seededUsers[0]._id,
      title: 'Booking SH-2026-0002 Accepted',
      message: 'Bilal Ahmed accepted your DB Breaker & Home Electrical Safety Audit booking.',
      isRead: false,
      relatedBooking: seededBookings[1]._id,
    },
    {
      user: seededUsers[1]._id,
      title: 'New Electrical Audit Job Assigned',
      message: 'Ayesha Siddiqui booked DB Breaker & Home Electrical Safety Audit in Gulshan-e-Iqbal.',
      isRead: false,
      relatedBooking: seededBookings[1]._id,
    },
  ]);

  cache.seeded = true;
}

export async function connectMongo(): Promise<boolean> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) return false;

  if (cache.conn && mongoose.connection.readyState === 1) {
    await ensureSeeded();
    return true;
  }

  if (!cache.promise) {
    mongoose.set('bufferCommands', false);
    cache.promise = mongoose
      .connect(uri, {
        serverSelectionTimeoutMS: 5000,
        maxPoolSize: 10,
      })
      .then(async (m) => {
        cache.conn = m;
        await ensureSeeded();
        return m;
      })
      .catch((err) => {
        console.warn('[Sahulat] MongoDB unavailable, using in-memory fallback:', err?.message || err);
        cache.promise = null;
        return null;
      });
  }

  const res = await cache.promise;
  return Boolean(res && mongoose.connection.readyState === 1);
}
