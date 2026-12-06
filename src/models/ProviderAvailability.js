import mongoose from 'mongoose';

const slotSchema = new mongoose.Schema(
  {
    startTime: { type: String, required: true }, // "09:00"
    endTime: { type: String, required: true },   // "10:00"
    isAvailable: { type: Boolean, default: true },
  },
  { _id: false }
);

const providerAvailabilitySchema = new mongoose.Schema(
  {
    provider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    dayOfWeek: {
      type: Number,
      min: 0,
      max: 6,
      required: true,
    },
    isAvailableDay: {
      type: Boolean,
      default: true,
    },
    slots: {
      type: [slotSchema],
      default: [],
    },
  },
  { timestamps: true }
);

providerAvailabilitySchema.index({ provider: 1, dayOfWeek: 1 }, { unique: true });

export const ProviderAvailability =
  mongoose.models.ProviderAvailability ||
  mongoose.model('ProviderAvailability', providerAvailabilitySchema);
