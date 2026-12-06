import mongoose from 'mongoose';

export const BOOKING_STATUSES = [
  'Requested',
  'Accepted',
  'On the way',
  'In Progress',
  'Completed',
  'Cancelled',
];

const bookingSchema = new mongoose.Schema(
  {
    trackingNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    publicTrackingToken: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    provider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    address: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    area: {
      type: String,
      required: true,
      trim: true,
    },
    city: {
      type: String,
      required: true,
      trim: true,
      default: 'Karachi',
    },
    bookingDate: {
      type: String, // YYYY-MM-DD
      required: true,
      index: true,
    },
    bookingTime: {
      type: String, // HH:mm
      required: true,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    paymentStatus: {
      type: String,
      enum: ['Unpaid', 'Paid', 'Refunded'],
      default: 'Unpaid',
      index: true,
    },
    bookingStatus: {
      type: String,
      enum: BOOKING_STATUSES,
      default: 'Requested',
      index: true,
    },
    cancellationReason: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

// Prevent concurrent double-booking for the same provider, date, and time while active
bookingSchema.index(
  { provider: 1, bookingDate: 1, bookingTime: 1 },
  {
    unique: true,
    partialFilterExpression: {
      bookingStatus: { $in: ['Requested', 'Accepted', 'On the way', 'In Progress'] },
    },
  }
);

bookingSchema.index({ updatedAt: -1 });

export const Booking = mongoose.models.Booking || mongoose.model('Booking', bookingSchema);
