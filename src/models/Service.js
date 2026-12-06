import mongoose from 'mongoose';

const serviceSchema = new mongoose.Schema(
  {
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    titleUr: {
      type: String,
      trim: true,
      default: '',
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    descriptionUr: {
      type: String,
      trim: true,
      default: '',
    },
    basePrice: {
      type: Number,
      required: true,
      min: 100,
    },
    durationMinutes: {
      type: Number,
      default: 60,
      min: 15,
    },
    areas: {
      type: [String],
      default: ['Karachi', 'Lahore', 'Islamabad'],
      index: true,
    },
    imageUrl: {
      type: String,
      default: '',
    },
    featured: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  { timestamps: true }
);

serviceSchema.index({ title: 'text', description: 'text' });

export const Service = mongoose.models.Service || mongoose.model('Service', serviceSchema);
