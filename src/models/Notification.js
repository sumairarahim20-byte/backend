import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    recipientRole: {
      type: String,
      enum: ['customer', 'provider', 'admin'],
      required: true,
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
    message: {
      type: String,
      required: true,
      trim: true,
    },
    messageUr: {
      type: String,
      trim: true,
      default: '',
    },
    type: {
      type: String,
      enum: [
        'new_booking',
        'booking_accepted',
        'provider_on_the_way',
        'work_started',
        'work_completed',
        'booking_cancelled',
        'payment_successful',
        'provider_approved',
        'provider_rejected',
      ],
      required: true,
    },
    relatedBooking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      default: null,
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  { timestamps: true }
);

notificationSchema.index({ recipient: 1, updatedAt: -1 });

export const Notification =
  mongoose.models.Notification ||
  mongoose.model('Notification', notificationSchema);
