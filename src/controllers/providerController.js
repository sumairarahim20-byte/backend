import crypto from 'crypto';
import fs from 'fs';
import { uploadVerificationAsset } from '../config/cloudinary.js';
import { isCloudinaryConfigured } from '../config/env.js';
import { resolveSafeUploadPath, saveLocalVerificationFile } from '../middleware/upload.js';
import { Booking } from '../models/Booking.js';
import { ProviderAvailability } from '../models/ProviderAvailability.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { Review } from '../models/Review.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { escapeRegex, isValidObjectId } from '../utils/sanitize.js';

export const listVerifiedProviders = asyncHandler(async (req, res) => {
  const { city, area, serviceId, categoryId } = req.query;
  const query = { verificationStatus: 'Approved' };

  if (city) query.city = new RegExp(escapeRegex(String(city)), 'i');
  if (area) query.operatingAreas = new RegExp(escapeRegex(String(area)), 'i');
  if (serviceId && isValidObjectId(String(serviceId))) query.services = serviceId;
  if (categoryId && isValidObjectId(String(categoryId))) query.categories = categoryId;

  const providers = await ProviderProfile.find(query)
    .populate('user', 'name city area avatarUrl')
    .populate('categories', 'name nameUr slug')
    .populate('services', 'title titleUr basePrice')
    .sort({ averageRating: -1, completedJobsCount: -1 });

  res.json({ success: true, providers });
});

export const getPublicProviderProfile = asyncHandler(async (req, res) => {
  const { providerUserId } = req.params;
  if (!isValidObjectId(providerUserId)) {
    throw new AppError('Invalid provider ID.', 400, 'INVALID_ID');
  }

  const profile = await ProviderProfile.findOne({ user: providerUserId })
    .populate('user', 'name city area avatarUrl')
    .populate('categories', 'name nameUr slug')
    .populate('services', 'title titleUr basePrice durationMinutes');

  if (!profile) {
    throw new AppError('Provider profile not found.', 404, 'PROVIDER_NOT_FOUND');
  }

  const [reviews, availability] = await Promise.all([
    Review.find({ provider: providerUserId })
      .populate('customer', 'name city')
      .populate('service', 'title')
      .sort({ createdAt: -1 })
      .limit(20),
    ProviderAvailability.find({ provider: providerUserId }).sort({ dayOfWeek: 1 }),
  ]);

  res.json({ success: true, profile, reviews, availability });
});

export const getMyProviderProfile = asyncHandler(async (req, res) => {
  const profile = await ProviderProfile.findOne({ user: req.user._id })
    .select('+documents')
    .populate('categories', 'name nameUr slug')
    .populate('services', 'title titleUr basePrice');

  const availability = await ProviderAvailability.find({ provider: req.user._id }).sort({ dayOfWeek: 1 });

  res.json({ success: true, profile, availability });
});

export const applyOrUpdateProvider = asyncHandler(async (req, res) => {
  const { businessName, bio, experienceYears, cnicNumber, city, operatingAreas, categoryIds, serviceIds } = req.body;

  const digits = String(cnicNumber).replace(/\D/g, '');
  const cnicMasked = `${digits.slice(0, 5)}-*******-${digits.slice(12)}`;
  const cnicHash = crypto.createHash('sha256').update(digits).digest('hex');

  let profile = await ProviderProfile.findOne({ user: req.user._id });
  if (!profile) {
    profile = new ProviderProfile({ user: req.user._id });
  }

  profile.businessName = businessName;
  profile.bio = bio;
  profile.experienceYears = experienceYears;
  profile.cnicMasked = cnicMasked;
  profile.cnicHash = cnicHash;
  profile.city = city;
  profile.operatingAreas = operatingAreas;
  profile.categories = categoryIds;
  profile.services = serviceIds;
  if (profile.verificationStatus === 'Rejected') {
    profile.verificationStatus = 'Pending';
    profile.rejectionReason = '';
  }

  await profile.save();

  res.json({
    success: true,
    message: 'Provider application saved. Upload verification documents to complete review.',
    profile,
  });
});

export const uploadVerificationDocs = asyncHandler(async (req, res) => {
  const files = req.files || [];
  if (!files.length) {
    throw new AppError('Please attach at least one verification document.', 400, 'NO_FILES');
  }

  const profile = await ProviderProfile.findOne({ user: req.user._id }).select('+documents');
  if (!profile) {
    throw new AppError('Provider profile not found.', 404, 'PROVIDER_NOT_FOUND');
  }

  const docTypes = Array.isArray(req.body.docTypes)
    ? req.body.docTypes
    : req.body.docType
      ? [req.body.docType]
      : [];

  const savedDocs = [];
  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const docType = ['cnic_front', 'cnic_back', 'identity', 'certificate', 'service_license'].includes(docTypes[i])
      ? docTypes[i]
      : 'identity';

    if (isCloudinaryConfigured()) {
      const cloudRes = await uploadVerificationAsset(file.buffer, { folder: `sahulat/verification/${req.user._id}` });
      savedDocs.push({
        docType,
        originalName: file.originalname,
        filename: cloudRes.publicId,
        mimeType: file.mimetype,
        size: file.size,
        storageType: 'cloudinary',
        urlOrPath: cloudRes.secureUrl,
        publicId: cloudRes.publicId,
      });
    } else {
      const localRes = saveLocalVerificationFile(file.buffer, file.originalname);
      savedDocs.push({
        docType,
        originalName: file.originalname,
        filename: localRes.filename,
        mimeType: file.mimetype,
        size: file.size,
        storageType: 'local',
        urlOrPath: localRes.relativePath,
      });
    }
  }

  profile.documents.push(...savedDocs);
  if (profile.verificationStatus === 'Rejected') {
    profile.verificationStatus = 'Pending';
    profile.rejectionReason = '';
  }
  await profile.save();

  res.status(201).json({
    success: true,
    documents: profile.documents,
    verificationStatus: profile.verificationStatus,
  });
});

export const getPrivateVerificationDocument = asyncHandler(async (req, res) => {
  const { providerUserId, docId } = req.params;
  if (!isValidObjectId(providerUserId) || !isValidObjectId(docId)) {
    throw new AppError('Invalid identifier.', 400, 'INVALID_ID');
  }

  // Strictly authorized: only owning provider or admin
  if (req.user.role !== 'admin' && String(req.user._id) !== String(providerUserId)) {
    throw new AppError('Access denied to private verification documents.', 403, 'FORBIDDEN');
  }

  const profile = await ProviderProfile.findOne({ user: providerUserId }).select('+documents');
  if (!profile) {
    throw new AppError('Provider profile not found.', 404, 'NOT_FOUND');
  }

  const doc = profile.documents.id(docId);
  if (!doc) {
    throw new AppError('Document not found.', 404, 'DOC_NOT_FOUND');
  }

  if (doc.storageType === 'cloudinary') {
    return res.json({ success: true, document: doc });
  }

  const filePath = resolveSafeUploadPath(doc.urlOrPath);
  if (!fs.existsSync(filePath)) {
    throw new AppError('Stored document file is missing on server.', 404, 'FILE_MISSING');
  }

  res.setHeader('Content-Type', doc.mimeType);
  res.setHeader('Content-Disposition', `inline; filename="${doc.originalName}"`);
  fs.createReadStream(filePath).pipe(res);
});

export const updateAvailability = asyncHandler(async (req, res) => {
  const { schedule } = req.body;
  const ops = schedule.map((item) => ({
    updateOne: {
      filter: { provider: req.user._id, dayOfWeek: item.dayOfWeek },
      update: {
        $set: {
          provider: req.user._id,
          dayOfWeek: item.dayOfWeek,
          isAvailableDay: item.isAvailableDay,
          slots: item.slots,
        },
      },
      upsert: true,
    },
  }));

  await ProviderAvailability.bulkWrite(ops);
  const updated = await ProviderAvailability.find({ provider: req.user._id }).sort({ dayOfWeek: 1 });
  res.json({ success: true, availability: updated });
});

export const getProviderDashboardStats = asyncHandler(async (req, res) => {
  const profile = await ProviderProfile.findOne({ user: req.user._id })
    .populate('categories', 'name nameUr')
    .populate('services', 'title titleUr basePrice');

  const [jobs, completedBookings] = await Promise.all([
    Booking.find({ provider: req.user._id })
      .populate('service', 'title titleUr basePrice')
      .populate('category', 'name nameUr')
      .populate('customer', 'name city area phone')
      .sort({ updatedAt: -1 }),
    Booking.find({ provider: req.user._id, bookingStatus: 'Completed' }),
  ]);

  const totalEarnings = completedBookings
    .filter((b) => b.paymentStatus === 'Paid')
    .reduce((sum, b) => sum + b.price, 0);
  const pendingPayout = completedBookings
    .filter((b) => b.paymentStatus === 'Unpaid')
    .reduce((sum, b) => sum + b.price, 0);

  // Privacy: only expose customer phone/address once booking is accepted or active
  const safeJobs = jobs.map((job) => {
    const obj = job.toObject();
    if (obj.bookingStatus === 'Requested' || obj.bookingStatus === 'Cancelled') {
      if (obj.customer) {
        obj.customer = {
          _id: obj.customer._id,
          name: obj.customer.name,
          city: obj.customer.city,
          area: obj.customer.area,
        };
      }
    }
    return obj;
  });

  res.json({
    success: true,
    profile,
    stats: {
      totalJobs: jobs.length,
      requestedJobs: jobs.filter((j) => j.bookingStatus === 'Requested').length,
      activeJobs: jobs.filter((j) => ['Accepted', 'On the way', 'In Progress'].includes(j.bookingStatus)).length,
      completedJobs: completedBookings.length,
      totalEarnings,
      pendingPayout,
    },
    jobs: safeJobs,
    serverTimestamp: new Date().toISOString(),
  });
});
