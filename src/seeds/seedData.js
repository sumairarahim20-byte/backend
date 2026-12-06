import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { Booking } from '../models/Booking.js';
import { BookingCounter } from '../models/BookingCounter.js';
import { BookingStatusHistory } from '../models/BookingStatusHistory.js';
import { Category } from '../models/Category.js';
import { Notification } from '../models/Notification.js';
import { Payment } from '../models/Payment.js';
import { ProviderAvailability } from '../models/ProviderAvailability.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { Review } from '../models/Review.js';
import { Service } from '../models/Service.js';
import { User } from '../models/User.js';
import { Wallet } from '../models/Wallet.js';
import { WalletTransaction } from '../models/WalletTransaction.js';

const CATEGORIES_SEED = [
  { name: 'Electrician', nameUr: 'الیکٹریشن', slug: 'electrician', pillar: 'Home', iconName: 'Zap', description: 'Licensed wiring, UPS/inverter setup, breaker panels, and emergency fault repair.', descriptionUr: 'گھریلو وائرنگ، یو پی ایس اور بجلی کی خرابی کی مرمت۔', imageUrl: '/assets/images/category_home_repair_1796541884217.jpg', sortOrder: 1 },
  { name: 'Plumber', nameUr: 'پلمبر', slug: 'plumber', pillar: 'Home', iconName: 'Droplets', description: 'Leak detection, water motor repair, geyser installation, and sanitary fittings.', descriptionUr: 'پانی کی لیکیج، موٹر اور گیزر کی تنصیب و مرمت۔', imageUrl: '/assets/images/category_home_repair_1796541884217.jpg', sortOrder: 2 },
  { name: 'AC Repair', nameUr: 'اے سی مرمت', slug: 'ac-repair', pillar: 'Home', iconName: 'Wind', description: 'Inverter split AC servicing, gas refilling, PCB diagnostics, and installation.', descriptionUr: 'انورٹر اے سی سروس، گیس ریفلنگ اور تنصیب۔', imageUrl: '/assets/images/hero_sahulat_services_1796541883971.jpg', sortOrder: 3 },
  { name: 'Cleaning', nameUr: 'صفائی', slug: 'cleaning', pillar: 'Home', iconName: 'Sparkles', description: 'Deep home sanitization, water tank cleaning, and sofa/carpet steam wash.', descriptionUr: 'گھر اور پانی کے ٹینک کی مکمل صفائی۔', imageUrl: '/assets/images/hero_sahulat_services_1796541883971.jpg', sortOrder: 4 },
  { name: 'Carpenter', nameUr: 'بڑھئی', slug: 'carpenter', pillar: 'Home', iconName: 'Hammer', description: 'Custom cabinetry, door locks, hinge alignment, and wood restoration.', descriptionUr: 'فرنیچر، دروازوں اور لکڑی کے کام کی مرمت۔', imageUrl: '/assets/images/category_home_repair_1796541884217.jpg', sortOrder: 5 },
  { name: 'Appliance Repair', nameUr: 'آلات کی مرمت', slug: 'appliance-repair', pillar: 'Home', iconName: 'Cpu', description: 'Refrigerator, washing machine, microwave, and kitchen hood servicing.', descriptionUr: 'فریج، واشنگ مشین اور دیگر گھریلو آلات کی مرمت۔', imageUrl: '/assets/images/category_home_repair_1796541884217.jpg', sortOrder: 6 },
  { name: 'General Physician', nameUr: 'جنرل فزیشن', slug: 'general-physician', pillar: 'Health', iconName: 'Stethoscope', description: 'PMC-verified doctor home consultations for vitals, fever, and family care.', descriptionUr: 'تصدیق شدہ ڈاکٹر کی گھر پر طبی مشاورت۔', imageUrl: '/assets/images/category_healthcare_1796541885227.jpg', sortOrder: 7 },
  { name: 'Dentist', nameUr: 'دانتوں کے ڈاکٹر', slug: 'dentist', pillar: 'Health', iconName: 'HeartPulse', description: 'Mobile dental screening, scaling consultation, and senior oral checkups.', descriptionUr: 'گھر پر دانتوں کا معائنہ اور طبی مشورہ۔', imageUrl: '/assets/images/category_healthcare_1796541885227.jpg', sortOrder: 8 },
  { name: 'Physiotherapist', nameUr: 'فزیو تھراپسٹ', slug: 'physiotherapist', pillar: 'Health', iconName: 'Activity', description: 'Post-surgery rehabilitation, back pain therapy, and elderly mobility sessions.', descriptionUr: 'کمر درد اور بحالی صحت کے لیے فزیو تھراپی سیشن۔', imageUrl: '/assets/images/category_healthcare_1796541885227.jpg', sortOrder: 9 },
  { name: 'Lab Test Booking', nameUr: 'لیب ٹیسٹ بکنگ', slug: 'lab-test-booking', pillar: 'Health', iconName: 'FlaskConical', description: 'Home phlebotomy blood sample collection with digital lab coordination.', descriptionUr: 'گھر سے خون کے نمونے لینے کی محفوظ سروس۔', imageUrl: '/assets/images/category_healthcare_1796541885227.jpg', sortOrder: 10 },
  { name: 'Home Tutor', nameUr: 'ہوم ٹیوٹر', slug: 'home-tutor', pillar: 'Education', iconName: 'BookOpen', description: 'Verified O/A-Level, Matric, and FSc subject tutors at your doorstep.', descriptionUr: 'میٹرک، ایف ایس سی اور او/اے لیول کے لیے ہوم ٹیوٹر۔', imageUrl: '/assets/images/category_education_tech_1796541884991.jpg', sortOrder: 11 },
  { name: 'Online Tutor', nameUr: 'آن لائن ٹیوٹر', slug: 'online-tutor', pillar: 'Education', iconName: 'Laptop', description: 'Interactive 1-on-1 live mathematics, coding, and English tutoring sessions.', descriptionUr: 'ریاضی، کوڈنگ اور انگریزی کی آن لائن ٹیوشن۔', imageUrl: '/assets/images/category_education_tech_1796541884991.jpg', sortOrder: 12 },
  { name: 'Computer Repair', nameUr: 'کمپیوٹر مرمت', slug: 'computer-repair', pillar: 'Other', iconName: 'Monitor', description: 'Laptop SSD upgrades, OS recovery, thermal repasting, and Wi-Fi setup.', descriptionUr: 'لیپ ٹاپ مرمت، ونڈوز اور نیٹ ورک سیٹ اپ۔', imageUrl: '/assets/images/category_education_tech_1796541884991.jpg', sortOrder: 13 },
  { name: 'Home Maintenance', nameUr: 'گھریلو دیکھ بھال', slug: 'home-maintenance', pillar: 'Other', iconName: 'ShieldCheck', description: 'Comprehensive monthly preventive inspection for plumbing, electrical, and locks.', descriptionUr: 'گھر کے تمام نظاموں کا مکمل حفاظتی معائنہ۔', imageUrl: '/assets/images/hero_sahulat_services_1796541883971.jpg', sortOrder: 14 },
];

const SERVICES_SEED = [
  { categorySlug: 'electrician', title: 'Complete UPS & Inverter Wiring Inspection', titleUr: 'یو پی ایس اور وائرنگ معائنہ', slug: 'ups-inverter-wiring-inspection', description: 'Full load balancing, breaker panel testing, and safe UPS/battery changeover diagnostics for Pakistani homes.', descriptionUr: 'مکمل لوڈ چیک اپ اور یو پی ایس کنکشن کی جانچ۔', basePrice: 1800, durationMinutes: 60, areas: ['Karachi', 'Gulshan-e-Iqbal', 'DHA Phase 6', 'Lahore', 'Islamabad'], featured: true },
  { categorySlug: 'plumber', title: 'Water Motor & Overhead Tank Leakage Fix', titleUr: 'واٹر موٹر اور ٹینک لیکیج مرمت', slug: 'water-motor-leakage-fix', description: 'Pressure valve sealing, suction pump priming, and concealed pipe leak troubleshooting.', descriptionUr: 'پانی کی موٹر اور پائپ لیکیج کی فوری مرمت۔', basePrice: 1500, durationMinutes: 60, areas: ['Karachi', 'Gulshan-e-Iqbal', 'PECHS', 'Lahore'], featured: false },
  { categorySlug: 'ac-repair', title: 'Inverter Split AC Master Wash & Gas Check', titleUr: 'انورٹر اے سی ماسٹر سروس', slug: 'inverter-split-ac-master-wash', description: 'High-pressure indoor/outdoor coil jet cleaning, drain flush, and R410A refrigerant pressure check.', descriptionUr: 'اے سی کی مکمل صفائی اور گیس پریشر چیک اپ۔', basePrice: 2500, durationMinutes: 90, areas: ['Karachi', 'Gulshan-e-Iqbal', 'DHA Phase 6', 'Clifton', 'Lahore', 'Islamabad'], featured: true },
  { categorySlug: 'cleaning', title: 'Underground & Overhead Water Tank Sanitization', titleUr: 'پانی کے ٹینک کی جراثیم کش صفائی', slug: 'water-tank-sanitization', description: 'Sludge dewatering, pressure scrub, and food-grade chlorine sanitization up to 2,000 gallons.', descriptionUr: 'پانی کے ٹینک کی مکمل دھلائی اور صفائی۔', basePrice: 3200, durationMinutes: 120, areas: ['Karachi', 'DHA Phase 6', 'Gulberg', 'Islamabad'], featured: false },
  { categorySlug: 'carpenter', title: 'Door Lock, Hinge & Wardrobe Alignment', titleUr: 'دروازے، لاک اور الماری مرمت', slug: 'door-lock-hinge-alignment', description: 'Precision mortise lock replacement, hydraulic hinge calibration, and drawer channel repair.', descriptionUr: 'دروازوں کے تالے اور الماری کے قبضوں کی مرمت۔', basePrice: 1400, durationMinutes: 60, areas: ['Karachi', 'Lahore', 'Johar Town', 'Islamabad'], featured: false },
  { categorySlug: 'appliance-repair', title: 'Automatic Washing Machine & Fridge Diagnostics', titleUr: 'واشنگ مشین اور فریج مرمت', slug: 'washing-machine-fridge-diagnostics', description: 'Compressor relay testing, inverter board check, drum bearing inspection, and thermostat tuning.', descriptionUr: 'فریج اور آٹومیٹک واشنگ مشین کی مکمل جانچ۔', basePrice: 2000, durationMinutes: 75, areas: ['Karachi', 'Lahore', 'Islamabad'], featured: false },
  { categorySlug: 'general-physician', title: 'Home Visit General Physician Consultation', titleUr: 'گھر پر ڈاکٹر کا معائنہ', slug: 'home-visit-general-physician', description: '45-minute bedside clinical checkup including vitals, blood pressure, sugar screening, and prescription.', descriptionUr: 'بلڈ پریشر، شوگر اور عمومی طبی معائنہ گھر پر۔', basePrice: 3000, durationMinutes: 45, areas: ['Karachi', 'DHA Phase 6', 'Clifton', 'Lahore', 'Gulberg', 'Islamabad', 'F-10'], featured: true },
  { categorySlug: 'dentist', title: 'Home Dental Screening & Consultation', titleUr: 'گھر پر دانتوں کا معائنہ', slug: 'home-dental-screening', description: 'Comprehensive oral exam, sensitivity evaluation, and preventive care plan for families and seniors.', descriptionUr: 'خاندان اور بزرگوں کے لیے دانتوں کا معائنہ۔', basePrice: 2800, durationMinutes: 45, areas: ['Karachi', 'Clifton', 'Lahore', 'Islamabad'], featured: false },
  { categorySlug: 'physiotherapist', title: 'Orthopedic & Spine Physiotherapy Session', titleUr: 'فزیو تھراپی اور کمر درد کا علاج', slug: 'orthopedic-physiotherapy-session', description: 'Guided mobility rehabilitation, posture correction, and pain relief therapy at home.', descriptionUr: 'جوڑوں اور کمر درد کے لیے فزیو تھراپی سیشن۔', basePrice: 2600, durationMinutes: 60, areas: ['Karachi', 'Gulshan-e-Iqbal', 'DHA Phase 6', 'Lahore', 'Islamabad'], featured: true },
  { categorySlug: 'lab-test-booking', title: 'Home Blood Sample Collection (CBC & Lipid)', titleUr: 'گھر سے خون کا لیب ٹیسٹ سیمپل', slug: 'home-lab-sample-collection', description: 'Sterile home phlebotomy visit with cold-chain lab delivery and digital report coordination.', descriptionUr: 'محفوظ طریقے سے گھر سے لیب ٹیسٹ کے نمونے۔', basePrice: 1200, durationMinutes: 30, areas: ['Karachi', 'Lahore', 'Islamabad', 'Rawalpindi'], featured: false },
  { categorySlug: 'home-tutor', title: 'O/A-Level & FSc Mathematics Home Tutor', titleUr: 'ریاضی کا تجربہ کار ہوم ٹیوٹر', slug: 'olevel-fsc-math-home-tutor', description: 'Structured 90-minute home coaching covering past papers, calculus, and exam technique.', descriptionUr: 'او/اے لیول اور ایف ایس سی ریاضی کی تیاری۔', basePrice: 2200, durationMinutes: 90, areas: ['Karachi', 'Gulshan-e-Iqbal', 'PECHS', 'Lahore', 'Islamabad'], featured: false },
  { categorySlug: 'online-tutor', title: 'Live Online Python & Web Coding Mentorship', titleUr: 'آن لائن پروگرامنگ اور کوڈنگ کلاس', slug: 'online-python-web-mentorship', description: '1-on-1 interactive screen-share coding session tailored for school and university students.', descriptionUr: 'پائتھون اور ویب ڈویلپمنٹ کی ون آن ون کلاس۔', basePrice: 1600, durationMinutes: 60, areas: ['Karachi', 'Lahore', 'Islamabad', 'All Pakistan'], featured: false },
  { categorySlug: 'computer-repair', title: 'Laptop SSD Upgrade, Thermal Paste & OS Tuneup', titleUr: 'لیپ ٹاپ ایس ایس ڈی اور سروسنگ', slug: 'laptop-ssd-thermal-tuneup', description: 'Fan dust cleanup, thermal paste renewal, Windows/Linux recovery, and Wi-Fi optimization.', descriptionUr: 'لیپ ٹاپ کی مکمل سروس اور اسپیڈ بہتر بنانا۔', basePrice: 1900, durationMinutes: 60, areas: ['Karachi', 'Lahore', 'Islamabad'], featured: false },
  { categorySlug: 'home-maintenance', title: 'Quarterly Home Safety & Maintenance Audit', titleUr: 'گھر کا مکمل حفاظتی معائنہ', slug: 'quarterly-home-safety-audit', description: '30-point checklist covering earthing, gas valves, water pressure, and main door security.', descriptionUr: 'بجلی، گیس اور پانی کے نظام کا مکمل آڈٹ۔', basePrice: 3500, durationMinutes: 120, areas: ['Karachi', 'DHA Phase 6', 'Lahore', 'Islamabad'], featured: false },
];

export async function seedDatabase() {
  const existingUsersCount = await User.countDocuments();
  if (existingUsersCount > 0) {
    return { skipped: true, message: 'Database already contains data.' };
  }

  // 1. Categories
  const categoryDocs = await Category.insertMany(CATEGORIES_SEED);
  const categoryBySlug = new Map(categoryDocs.map((c) => [c.slug, c]));

  // 2. Services
  const servicePayload = SERVICES_SEED.map((s) => {
    const cat = categoryBySlug.get(s.categorySlug);
    return {
      category: cat._id,
      title: s.title,
      titleUr: s.titleUr,
      slug: s.slug,
      description: s.description,
      descriptionUr: s.descriptionUr,
      basePrice: s.basePrice,
      durationMinutes: s.durationMinutes,
      areas: s.areas,
      imageUrl: cat.imageUrl,
      featured: s.featured,
      isActive: true,
    };
  });
  const serviceDocs = await Service.insertMany(servicePayload);
  const serviceBySlug = new Map(serviceDocs.map((s) => [s.slug, s]));

  // 3. Users (Demo Credentials)
  const [custHash, provHash, adminHash] = await Promise.all([
    bcrypt.hash('Customer123!', 10),
    bcrypt.hash('Provider123!', 10),
    bcrypt.hash('Admin123!', 10),
  ]);

  const customer = await User.create({
    name: 'Ayesha Siddiqui',
    email: 'customer@sahulat.test',
    passwordHash: custHash,
    phone: '+92-300-2148890',
    city: 'Karachi',
    area: 'Gulshan-e-Iqbal',
    address: 'House B-42, Block 13-D, Gulshan-e-Iqbal, Karachi',
    role: 'customer',
    preferredLanguage: 'en',
  });

  const customer2 = await User.create({
    name: 'Usman Farooq',
    email: 'usman.customer@sahulat.test',
    passwordHash: custHash,
    phone: '+92-321-4490123',
    city: 'Lahore',
    area: 'Gulberg',
    address: 'Street 7, Block K, Gulberg III, Lahore',
    role: 'customer',
    preferredLanguage: 'en',
  });

  const provider1 = await User.create({
    name: 'Tariq Mehmood',
    email: 'provider@sahulat.test',
    passwordHash: provHash,
    phone: '+92-333-8821904',
    city: 'Karachi',
    area: 'Gulshan-e-Iqbal',
    address: 'Workshop 12, Civic Centre Road, Karachi',
    role: 'provider',
    avatarUrl: '/assets/images/provider_portrait_lead_1796541884356.jpg',
  });

  const provider2 = await User.create({
    name: 'Dr. Sana Farooq',
    email: 'dr.sana@sahulat.test',
    passwordHash: provHash,
    phone: '+92-345-5519203',
    city: 'Karachi',
    area: 'DHA Phase 6',
    address: 'Clinic 4, Bukhari Commercial, DHA Phase 6, Karachi',
    role: 'provider',
  });

  const provider3 = await User.create({
    name: 'Hamza Raza',
    email: 'ustad.hamza@sahulat.test',
    passwordHash: provHash,
    phone: '+92-312-9043211',
    city: 'Lahore',
    area: 'Gulberg',
    address: 'Suite 9, Main Boulevard, Gulberg II, Lahore',
    role: 'provider',
  });

  const pendingProvider = await User.create({
    name: 'Bilal Qureshi',
    email: 'pending.provider@sahulat.test',
    passwordHash: provHash,
    phone: '+92-301-7723400',
    city: 'Islamabad',
    area: 'F-10',
    address: 'Plot 18, F-10 Markaz, Islamabad',
    role: 'provider',
  });

  const admin = await User.create({
    name: 'Zainab Malik',
    email: 'admin@sahulat.test',
    passwordHash: adminHash,
    phone: '+92-300-1100220',
    city: 'Karachi',
    area: 'Clifton',
    address: 'Sahulat Operations HQ, Clifton Block 4, Karachi',
    role: 'admin',
  });

  // 4. Provider Profiles
  const homeCats = ['electrician', 'plumber', 'ac-repair', 'appliance-repair', 'home-maintenance'].map(
    (s) => categoryBySlug.get(s)._id
  );
  const homeServices = [
    'ups-inverter-wiring-inspection',
    'water-motor-leakage-fix',
    'inverter-split-ac-master-wash',
    'washing-machine-fridge-diagnostics',
    'quarterly-home-safety-audit',
  ].map((s) => serviceBySlug.get(s)._id);

  await ProviderProfile.create({
    user: provider1._id,
    businessName: 'Mehmood Technical & HVAC Works',
    bio: 'PEC-certified electrical and inverter HVAC specialist with 9 years serving Karachi homes.',
    experienceYears: 9,
    cnicMasked: '42201-*******-3',
    cnicHash: crypto.createHash('sha256').update('4220100000003').digest('hex'),
    categories: homeCats,
    services: homeServices,
    city: 'Karachi',
    operatingAreas: ['Gulshan-e-Iqbal', 'DHA Phase 6', 'PECHS', 'Clifton', 'Karachi'],
    verificationStatus: 'Approved',
    verifiedAt: new Date(Date.now() - 86400000 * 14),
    verifiedBy: admin._id,
    averageRating: 4.85,
    reviewCount: 2,
    completedJobsCount: 18,
    isAcceptingJobs: true,
  });

  const healthCats = ['general-physician', 'dentist', 'physiotherapist', 'lab-test-booking'].map(
    (s) => categoryBySlug.get(s)._id
  );
  const healthServices = [
    'home-visit-general-physician',
    'home-dental-screening',
    'orthopedic-physiotherapy-session',
    'home-lab-sample-collection',
  ].map((s) => serviceBySlug.get(s)._id);

  await ProviderProfile.create({
    user: provider2._id,
    businessName: 'Shifa Home Medical & Rehab Care',
    bio: 'PMC-registered family physician & home physiotherapy coordination team.',
    experienceYears: 7,
    cnicMasked: '42301-*******-8',
    cnicHash: crypto.createHash('sha256').update('4230100000008').digest('hex'),
    categories: healthCats,
    services: healthServices,
    city: 'Karachi',
    operatingAreas: ['DHA Phase 6', 'Clifton', 'Gulshan-e-Iqbal', 'Karachi'],
    verificationStatus: 'Approved',
    verifiedAt: new Date(Date.now() - 86400000 * 10),
    verifiedBy: admin._id,
    averageRating: 4.9,
    reviewCount: 1,
    completedJobsCount: 12,
    isAcceptingJobs: true,
  });

  const eduCats = ['home-tutor', 'online-tutor', 'computer-repair', 'cleaning'].map(
    (s) => categoryBySlug.get(s)._id
  );
  const eduServices = [
    'olevel-fsc-math-home-tutor',
    'online-python-web-mentorship',
    'laptop-ssd-thermal-tuneup',
    'water-tank-sanitization',
  ].map((s) => serviceBySlug.get(s)._id);

  await ProviderProfile.create({
    user: provider3._id,
    businessName: 'Beacon Tutors & Digital Systems',
    bio: 'FAST-NUCES graduate offering O/A-Level mathematics tutoring and laptop diagnostics.',
    experienceYears: 5,
    cnicMasked: '35202-*******-1',
    cnicHash: crypto.createHash('sha256').update('3520200000001').digest('hex'),
    categories: eduCats,
    services: eduServices,
    city: 'Lahore',
    operatingAreas: ['Gulberg', 'Johar Town', 'Lahore', 'All Pakistan'],
    verificationStatus: 'Approved',
    verifiedAt: new Date(Date.now() - 86400000 * 8),
    verifiedBy: admin._id,
    averageRating: 4.75,
    reviewCount: 1,
    completedJobsCount: 9,
    isAcceptingJobs: true,
  });

  await ProviderProfile.create({
    user: pendingProvider._id,
    businessName: 'Qureshi Carpentry & Maintenance',
    bio: 'Custom woodwork, door locks, and home maintenance specialist awaiting CNIC approval.',
    experienceYears: 4,
    cnicMasked: '61101-*******-5',
    cnicHash: crypto.createHash('sha256').update('6110100000005').digest('hex'),
    categories: [categoryBySlug.get('carpenter')._id, categoryBySlug.get('home-maintenance')._id],
    services: [serviceBySlug.get('door-lock-hinge-alignment')._id],
    city: 'Islamabad',
    operatingAreas: ['F-10', 'G-11', 'Islamabad'],
    verificationStatus: 'Pending',
    documents: [
      {
        docType: 'cnic_front',
        originalName: 'cnic-sample-front.pdf',
        filename: 'seeded-sample-cnic.pdf',
        mimeType: 'application/pdf',
        size: 14200,
        storageType: 'local',
        urlOrPath: 'seeded-sample-cnic.pdf',
      },
    ],
  });

  // 5. Availability for verified providers (days 1-6)
  const standardSlots = [
    { startTime: '09:00', endTime: '10:00', isAvailable: true },
    { startTime: '11:00', endTime: '12:00', isAvailable: true },
    { startTime: '14:00', endTime: '15:00', isAvailable: true },
    { startTime: '16:00', endTime: '17:00', isAvailable: true },
    { startTime: '18:00', endTime: '19:00', isAvailable: true },
  ];
  const availDocs = [];
  for (const prov of [provider1, provider2, provider3]) {
    for (let day = 0; day <= 6; day += 1) {
      availDocs.push({
        provider: prov._id,
        dayOfWeek: day,
        isAvailableDay: day !== 0, // Sunday off
        slots: day === 0 ? [] : standardSlots,
      });
    }
  }
  await ProviderAvailability.insertMany(availDocs);

  // 6. Wallets
  const custWallet = await Wallet.create({ user: customer._id, balance: 15000, currency: 'PKR', isSimulated: true });
  await Wallet.create({ user: customer2._id, balance: 12000, currency: 'PKR', isSimulated: true });
  await Wallet.create({ user: provider1._id, balance: 6500, currency: 'PKR', isSimulated: true });
  await Wallet.create({ user: provider2._id, balance: 3000, currency: 'PKR', isSimulated: true });
  await Wallet.create({ user: provider3._id, balance: 2200, currency: 'PKR', isSimulated: true });
  await Wallet.create({ user: admin._id, balance: 0, currency: 'PKR', isSimulated: true });

  await WalletTransaction.create({
    wallet: custWallet._id,
    user: customer._id,
    type: 'Credit',
    amount: 17500,
    balanceBefore: 0,
    balanceAfter: 17500,
    reference: 'TXN-SEED-0001',
    description: 'Initial Sahulat Demo Wallet Credit (Simulated)',
    isSimulated: true,
  });

  // 7. Seeded Bookings + Immutable History + Payment + Review
  const acService = serviceBySlug.get('inverter-split-ac-master-wash');
  const doctorService = serviceBySlug.get('home-visit-general-physician');
  const tutorService = serviceBySlug.get('olevel-fsc-math-home-tutor');

  const b1 = await Booking.create({
    trackingNumber: 'SH-2026-0001',
    publicTrackingToken: crypto.randomBytes(24).toString('hex'),
    customer: customer._id,
    provider: provider1._id,
    service: acService._id,
    category: acService.category,
    description: '1.5 Ton Gree Inverter AC water dripping and low cooling in master bedroom.',
    address: 'House B-42, Block 13-D, Gulshan-e-Iqbal, Karachi',
    area: 'Gulshan-e-Iqbal',
    city: 'Karachi',
    bookingDate: '2026-12-03',
    bookingTime: '11:00',
    price: acService.basePrice,
    paymentStatus: 'Paid',
    bookingStatus: 'Completed',
  });

  const b2 = await Booking.create({
    trackingNumber: 'SH-2026-0002',
    publicTrackingToken: crypto.randomBytes(24).toString('hex'),
    customer: customer._id,
    provider: provider2._id,
    service: doctorService._id,
    category: doctorService.category,
    description: 'Routine blood pressure and seasonal fever checkup for senior parent.',
    address: 'House B-42, Block 13-D, Gulshan-e-Iqbal, Karachi',
    area: 'Gulshan-e-Iqbal',
    city: 'Karachi',
    bookingDate: '2026-12-06',
    bookingTime: '16:00',
    price: doctorService.basePrice,
    paymentStatus: 'Unpaid',
    bookingStatus: 'In Progress',
  });

  const b3 = await Booking.create({
    trackingNumber: 'SH-2026-0003',
    publicTrackingToken: crypto.randomBytes(24).toString('hex'),
    customer: customer2._id,
    provider: provider3._id,
    service: tutorService._id,
    category: tutorService.category,
    description: 'O-Level Add Maths differentiation & integration past paper prep.',
    address: 'Street 7, Block K, Gulberg III, Lahore',
    area: 'Gulberg',
    city: 'Lahore',
    bookingDate: '2026-12-07',
    bookingTime: '18:00',
    price: tutorService.basePrice,
    paymentStatus: 'Paid',
    bookingStatus: 'Completed',
  });

  await BookingStatusHistory.insertMany([
    { booking: b1._id, previousStatus: null, newStatus: 'Requested', updatedBy: customer._id, updatedByRole: 'customer', note: 'Booking requested by customer', timestamp: new Date(Date.now() - 86400000 * 3) },
    { booking: b1._id, previousStatus: 'Requested', newStatus: 'Accepted', updatedBy: provider1._id, updatedByRole: 'provider', note: 'Accepted morning slot', timestamp: new Date(Date.now() - 86400000 * 2.9) },
    { booking: b1._id, previousStatus: 'Accepted', newStatus: 'On the way', updatedBy: provider1._id, updatedByRole: 'provider', note: 'En route with jet pump & gauges', timestamp: new Date(Date.now() - 86400000 * 2.8) },
    { booking: b1._id, previousStatus: 'On the way', newStatus: 'In Progress', updatedBy: provider1._id, updatedByRole: 'provider', note: 'Cleaning indoor and outdoor coils', timestamp: new Date(Date.now() - 86400000 * 2.7) },
    { booking: b1._id, previousStatus: 'In Progress', newStatus: 'Completed', updatedBy: provider1._id, updatedByRole: 'provider', note: 'Service finished and cooling verified', timestamp: new Date(Date.now() - 86400000 * 2.6) },
    { booking: b2._id, previousStatus: null, newStatus: 'Requested', updatedBy: customer._id, updatedByRole: 'customer', note: 'Doctor home visit requested', timestamp: new Date(Date.now() - 3600000 * 5) },
    { booking: b2._id, previousStatus: 'Requested', newStatus: 'Accepted', updatedBy: provider2._id, updatedByRole: 'provider', note: 'Visit confirmed', timestamp: new Date(Date.now() - 3600000 * 4) },
    { booking: b2._id, previousStatus: 'Accepted', newStatus: 'In Progress', updatedBy: provider2._id, updatedByRole: 'provider', note: 'Consultation underway', timestamp: new Date(Date.now() - 3600000 * 1) },
    { booking: b3._id, previousStatus: null, newStatus: 'Requested', updatedBy: customer2._id, updatedByRole: 'customer', note: 'Tutoring requested', timestamp: new Date(Date.now() - 86400000 * 2) },
    { booking: b3._id, previousStatus: 'Requested', newStatus: 'Completed', updatedBy: provider3._id, updatedByRole: 'provider', note: 'Session completed', timestamp: new Date(Date.now() - 86400000 * 1) },
  ]);

  await Payment.create([
    {
      receiptNumber: 'RCP-2026-0001',
      booking: b1._id,
      customer: customer._id,
      provider: provider1._id,
      amount: acService.basePrice,
      paymentMethod: 'Sahulat Wallet (Simulated)',
      idempotencyKey: 'seed-pay-b1-0001',
      transactionReference: 'SW-SEED-0001',
      status: 'Completed',
      isSimulated: true,
      paidAt: new Date(Date.now() - 86400000 * 2.5),
    },
    {
      receiptNumber: 'RCP-2026-0002',
      booking: b3._id,
      customer: customer2._id,
      provider: provider3._id,
      amount: tutorService.basePrice,
      paymentMethod: 'Sahulat Wallet (Simulated)',
      idempotencyKey: 'seed-pay-b3-0002',
      transactionReference: 'SW-SEED-0002',
      status: 'Completed',
      isSimulated: true,
      paidAt: new Date(Date.now() - 86400000 * 1),
    },
  ]);

  await WalletTransaction.create({
    wallet: custWallet._id,
    user: customer._id,
    type: 'Debit',
    amount: acService.basePrice,
    balanceBefore: 17500,
    balanceAfter: 15000,
    reference: 'SW-SEED-0001',
    idempotencyKey: 'seed-pay-b1-0001',
    relatedBooking: b1._id,
    description: `Simulated payment for ${b1.trackingNumber}`,
    isSimulated: true,
  });

  await Review.create([
    {
      booking: b1._id,
      customer: customer._id,
      provider: provider1._id,
      service: acService._id,
      rating: 5,
      comment: 'Arrived right on time in Gulshan-e-Iqbal and cleaned both units thoroughly without any mess.',
    },
    {
      booking: b3._id,
      customer: customer2._id,
      provider: provider3._id,
      service: tutorService._id,
      rating: 5,
      comment: 'Clear explanations of integration techniques with well-organized practice sheets.',
    },
  ]);

  await Notification.insertMany([
    {
      recipient: customer._id,
      recipientRole: 'customer',
      title: 'Welcome to Sahulat',
      titleUr: 'سہولت میں خوش آمدید',
      message: 'Your simulated Sahulat Wallet has been credited with PKR 15,000 for testing bookings and QR receipts.',
      messageUr: 'آپ کے سہولت والیٹ میں 15,000 روپے کا ڈیمو بیلنس شامل کر دیا گیا ہے۔',
      type: 'payment_successful',
      relatedBooking: b1._id,
      isRead: false,
    },
    {
      recipient: provider1._id,
      recipientRole: 'provider',
      title: 'Verified Provider Badge Active',
      titleUr: 'تصدیق شدہ فراہم کنندہ بیج فعال ہے',
      message: 'Your CNIC verification is approved. New customer bookings will appear here automatically via smart polling.',
      messageUr: 'آپ کی تصدیق مکمل ہو چکی ہے۔ نئی بکنگز خودکار طریقے سے یہاں ظاہر ہوں گی۔',
      type: 'provider_approved',
      isRead: false,
    },
  ]);

  await BookingCounter.updateOne({ _id: 'booking_2026' }, { $set: { seq: 3 } }, { upsert: true });
  await BookingCounter.updateOne({ _id: 'receipt_2026' }, { $set: { seq: 2 } }, { upsert: true });

  return { skipped: false, message: 'Sahulat synthetic database seeded successfully.' };
}
