import mongoose from 'mongoose';

const usageSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  day: String, // e.g. "2026-12-05"
  chat: { type: Number, default: 0 },
  generate: { type: Number, default: 0 },
  upload: { type: Number, default: 0 },
});

// One record per user per day
usageSchema.index({ userId: 1, day: 1 }, { unique: true });

export default mongoose.model('Usage', usageSchema);