import mongoose from 'mongoose';

const insightSchema = new mongoose.Schema({
  docId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document', unique: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  lang: String, // 'en' or 'hinglish'
  docType: String,
  facts: [{ label: String, value: String, page: Number }],
  flags: [{ title: String, detail: String, severity: String, page: Number }],
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.model('Insight', insightSchema);