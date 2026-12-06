import mongoose from 'mongoose';

const verificationDocSchema = new mongoose.Schema(
  {
    docType: {
      type: String,
      enum: ['cnic_front', 'cnic_back', 'identity', 'certificate', 'service_license'],
      required: true,
    },
    originalName: { type: String, required: true },
    filename: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    storageType: {
      type: String,
      enum: ['cloudinary', 'local'],
      default: 'local',
    },
    urlOrPath: { type: String, required: true },
    publicId: { type: String, default: '' },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const providerProfileSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    businessName: {
      type: String,
      required: true,
      trim: true,
    },
    bio: {
      type: String,
      trim: true,
      default: '',
    },
    experienceYears: {
      type: Number,
      default: 2,
      min: 0,
      max: 60,
    },
    cnicMasked: {
      type: String,
      trim: true,
      default: '',
    },
    cnicHash: {
      type: String,
      default: '',
      select: false,
    },
    categories: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Category',
      },
    ],
    services: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Service',
      },
    ],
    city: {
      type: String,
      trim: true,
      default: 'Karachi',
      index: true,
    },
    operatingAreas: {
      type: [String],
      default: ['Gulshan-e-Iqbal', 'DHA Phase 6'],
      index: true,
    },
    verificationStatus: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Pending',
      index: true,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    rejectionReason: {
      type: String,
      default: '',
    },
    documents: {
      type: [verificationDocSchema],
      default: [],
      select: false,
    },
    averageRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    reviewCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    completedJobsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    isAcceptingJobs: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

export const ProviderProfile =
  mongoose.models.ProviderProfile ||
  mongoose.model('ProviderProfile', providerProfileSchema);
