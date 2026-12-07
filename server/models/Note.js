import mongoose from 'mongoose';

const noteSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    docId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document', index: true },
    text: { type: String, required: true },
    page: Number,
  },
  { timestamps: true } // adds createdAt and updatedAt automatically
);

export default mongoose.model('Note', noteSchema);