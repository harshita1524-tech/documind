import Chunk from '../models/Chunk.js';

// Joins chunks into bigger sections that cover the whole document
export async function getSections(docId, chunksPerSection = 10, maxSections = 6) {
  const chunks = await Chunk.find({ docId }).sort({ chunkIndex: 1 }).select('text -_id');

  const sections = [];
  for (let i = 0; i < chunks.length; i += chunksPerSection) {
    sections.push(
      chunks.slice(i, i + chunksPerSection).map((c) => c.text).join(' ')
    );
  }

  if (sections.length <= maxSections) return sections;

  // Too many sections: pick evenly spaced ones so the whole document is covered
  const picked = [];
  for (let i = 0; i < maxSections; i++) {
    picked.push(sections[Math.floor((i * sections.length) / maxSections)]);
  }
  return picked;
}