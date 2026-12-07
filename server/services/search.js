import mongoose from 'mongoose';
import Chunk from '../models/Chunk.js';
import { embed } from './embed.js';

export async function searchChunks(question, docId, k = 5) {
  const queryVector = await embed(question);

  return Chunk.aggregate([
    {
      $vectorSearch: {
        index: 'autoembed_index',
        path: 'embedding',
        queryVector,
        numCandidates: 100,
        limit: k,
        filter: { docId: new mongoose.Types.ObjectId(docId) },
      },
    },
        {
      $project: {
        _id: 0,
        text: 1,
        chunkIndex: 1,
        page: 1,
        score: { $meta: 'vectorSearchScore' },
      },
    },
  ]);
}