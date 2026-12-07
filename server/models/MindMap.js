import mongoose from 'mongoose';

const mindMapSchema = new mongoose.Schema({
  docId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document', unique: true, index: true },
  tree: mongoose.Schema.Types.Mixed,
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.model('MindMap', mindMapSchema);