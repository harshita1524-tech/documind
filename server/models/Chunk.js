import mongoose from 'mongoose';

const chunkSchema = new mongoose.Schema({
  docId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document', index: true },
  chunkIndex: Number,
  page: Number,
  text: String,
  embedding: [Number],
});

export default mongoose.model('Chunk', chunkSchema);