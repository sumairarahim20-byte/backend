import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    phone: {
      type: String,
      trim: true,
      default: '+92-300-0000000',
    },
    city: {
      type: String,
      trim: true,
      default: 'Karachi',
    },
    area: {
      type: String,
      trim: true,
      default: 'Gulshan-e-Iqbal',
    },
    address: {
      type: String,
      trim: true,
      default: '',
    },
    role: {
      type: String,
      enum: ['customer', 'provider', 'admin'],
      default: 'customer',
      index: true,
    },
    preferredLanguage: {
      type: String,
      enum: ['en', 'ur'],
      default: 'en',
    },
    avatarUrl: {
      type: String,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

userSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id,
    _id: this._id,
    name: this.name,
    email: this.email,
    phone: this.phone,
    city: this.city,
    area: this.area,
    address: this.address,
    role: this.role,
    preferredLanguage: this.preferredLanguage,
    avatarUrl: this.avatarUrl,
    isActive: this.isActive,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

export const User = mongoose.models.User || mongoose.model('User', userSchema);
