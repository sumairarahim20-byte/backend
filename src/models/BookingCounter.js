import mongoose from 'mongoose';

const bookingCounterSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    seq: { type: Number, default: 0 },
  },
  { versionKey: false }
);

export const BookingCounter =
  mongoose.models.BookingCounter ||
  mongoose.model('BookingCounter', bookingCounterSchema);

export async function getNextSequence(counterId) {
  const counter = await BookingCounter.findOneAndUpdate(
    { _id: counterId },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return counter.seq;
}
