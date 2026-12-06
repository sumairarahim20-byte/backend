import mongoose from 'mongoose';
import { BOOKING_STATUSES } from './Booking.js';

const bookingStatusHistorySchema = new mongoose.Schema(
  {
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      index: true,
    },
    previousStatus: {
      type: String,
      enum: [...BOOKING_STATUSES, null],
      default: null,
    },
    newStatus: {
      type: String,
      enum: BOOKING_STATUSES,
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    updatedByRole: {
      type: String,
      enum: ['customer', 'provider', 'admin', 'system'],
      required: true,
    },
    note: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500,
    },
    timestamp: {
      type: Date,
      default: Date.now,
      immutable: true,
    },
  },
  {
    versionKey: false,
  }
);

function rejectMutation(next) {
  next(new Error('BookingStatusHistory is append-only and cannot be modified or deleted.'));
}

bookingStatusHistorySchema.pre('updateOne', rejectMutation);
bookingStatusHistorySchema.pre('updateMany', rejectMutation);
bookingStatusHistorySchema.pre('findOneAndUpdate', rejectMutation);
bookingStatusHistorySchema.pre('deleteOne', rejectMutation);
bookingStatusHistorySchema.pre('deleteMany', rejectMutation);
bookingStatusHistorySchema.pre('findOneAndDelete', rejectMutation);

export const BookingStatusHistory =
  mongoose.models.BookingStatusHistory ||
  mongoose.model('BookingStatusHistory', bookingStatusHistorySchema);
