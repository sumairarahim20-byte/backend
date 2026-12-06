import mongoose, { Schema } from 'mongoose';

const CategorySchema = new Schema(
  {
    name: { type: String, required: true },
    nameUr: { type: String, default: '' },
    slug: { type: String, required: true, unique: true },
    pillar: { type: String, enum: ['Home', 'Health', 'Education', 'Other'], default: 'Home' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const ServiceSchema = new Schema(
  {
    title: { type: String, required: true },
    titleUr: { type: String, default: '' },
    slug: { type: String, required: true, unique: true },
    description: { type: String, required: true },
    descriptionUr: { type: String, default: '' },
    category: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
    basePrice: { type: Number, required: true, min: 0 },
    durationMinutes: { type: Number, default: 60 },
    featured: { type: Boolean, default: false },
    areas: [{ type: String }],
    imageUrl: { type: String, default: '/assets/images/category_home_repair_1796541884217.jpg' },
  },
  { timestamps: true }
);

const UserSchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['customer', 'provider', 'admin'], default: 'customer' },
    phone: { type: String, default: '' },
    city: { type: String, default: 'Karachi' },
    area: { type: String, default: '' },
    address: { type: String, default: '' },
    preferredLanguage: { type: String, enum: ['en', 'ur'], default: 'en' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const ProviderProfileSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    businessName: { type: String, required: true },
    bio: { type: String, default: '' },
    experienceYears: { type: Number, default: 2 },
    cnicMasked: { type: String, default: '' },
    city: { type: String, default: 'Karachi' },
    operatingAreas: [{ type: String }],
    verificationStatus: { type: String, enum: ['Pending', 'Approved', 'Rejected'], default: 'Pending' },
    rejectionReason: { type: String, default: '' },
    averageRating: { type: Number, default: 0 },
    reviewCount: { type: Number, default: 0 },
    completedJobsCount: { type: Number, default: 0 },
    categories: [{ type: Schema.Types.ObjectId, ref: 'Category' }],
    services: [{ type: Schema.Types.ObjectId, ref: 'Service' }],
    documents: [
      {
        docType: { type: String, required: true },
        originalName: { type: String, required: true },
        size: { type: Number, default: 0 },
        storageType: { type: String, default: 'Protected Vault' },
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
    availability: [
      {
        dayOfWeek: { type: Number, required: true },
        isAvailableDay: { type: Boolean, default: true },
        slots: [
          {
            startTime: String,
            endTime: String,
            isAvailable: Boolean,
          },
        ],
      },
    ],
  },
  { timestamps: true }
);

const WalletSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    balance: { type: Number, default: 0, min: 0 },
    isFrozen: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const WalletTransactionSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reference: { type: String, required: true },
    type: { type: String, enum: ['Credit', 'Debit', 'Refund'], required: true },
    description: { type: String, required: true },
    amount: { type: Number, required: true, min: 0 },
    balanceAfter: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);

const BookingSchema = new Schema(
  {
    trackingNumber: { type: String, required: true, unique: true },
    publicTrackingToken: { type: String, required: true, unique: true },
    service: { type: Schema.Types.ObjectId, ref: 'Service', required: true },
    customer: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    provider: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    description: { type: String, required: true },
    address: { type: String, required: true },
    area: { type: String, required: true },
    city: { type: String, required: true },
    bookingDate: { type: String, required: true },
    bookingTime: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    bookingStatus: {
      type: String,
      enum: ['Requested', 'Accepted', 'On the way', 'In Progress', 'Completed', 'Cancelled'],
      default: 'Requested',
    },
    paymentStatus: { type: String, enum: ['Unpaid', 'Paid', 'Refunded'], default: 'Unpaid' },
  },
  { timestamps: true }
);

const BookingHistorySchema = new Schema(
  {
    booking: { type: Schema.Types.ObjectId, ref: 'Booking', required: true },
    previousStatus: { type: String, default: null },
    newStatus: { type: String, required: true },
    note: { type: String, default: '' },
    updatedByRole: { type: String, enum: ['customer', 'provider', 'admin', 'system'], required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const PaymentSchema = new Schema(
  {
    receiptNumber: { type: String, required: true, unique: true },
    transactionReference: { type: String, required: true },
    idempotencyKey: { type: String, required: true, unique: true },
    booking: { type: Schema.Types.ObjectId, ref: 'Booking', required: true },
    customer: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    provider: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['Paid', 'Refunded'], default: 'Paid' },
    paidAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const ReviewSchema = new Schema(
  {
    booking: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, unique: true },
    service: { type: Schema.Types.ObjectId, ref: 'Service', required: true },
    customer: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    provider: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true },
  },
  { timestamps: true }
);

const NotificationSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    isRead: { type: Boolean, default: false },
    relatedBooking: { type: Schema.Types.ObjectId, ref: 'Booking', default: null },
  },
  { timestamps: true }
);

export const CategoryModel: mongoose.Model<any> =
  mongoose.models.Category || mongoose.model<any>('Category', CategorySchema);
export const ServiceModel: mongoose.Model<any> =
  mongoose.models.Service || mongoose.model<any>('Service', ServiceSchema);
export const UserModel: mongoose.Model<any> =
  mongoose.models.User || mongoose.model<any>('User', UserSchema);
export const ProviderProfileModel: mongoose.Model<any> =
  mongoose.models.ProviderProfile || mongoose.model<any>('ProviderProfile', ProviderProfileSchema);
export const WalletModel: mongoose.Model<any> =
  mongoose.models.Wallet || mongoose.model<any>('Wallet', WalletSchema);
export const WalletTransactionModel: mongoose.Model<any> =
  mongoose.models.WalletTransaction || mongoose.model<any>('WalletTransaction', WalletTransactionSchema);
export const BookingModel: mongoose.Model<any> =
  mongoose.models.Booking || mongoose.model<any>('Booking', BookingSchema);
export const BookingHistoryModel: mongoose.Model<any> =
  mongoose.models.BookingHistory || mongoose.model<any>('BookingHistory', BookingHistorySchema);
export const PaymentModel: mongoose.Model<any> =
  mongoose.models.Payment || mongoose.model<any>('Payment', PaymentSchema);
export const ReviewModel: mongoose.Model<any> =
  mongoose.models.Review || mongoose.model<any>('Review', ReviewSchema);
export const NotificationModel: mongoose.Model<any> =
  mongoose.models.Notification || mongoose.model<any>('Notification', NotificationSchema);
