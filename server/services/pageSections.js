import Chunk from '../models/Chunk.js';

// Splits a document into big sections, with [Page N] markers inside the text
export async function getPageSections(docId, maxChars = 12000, maxSections = 6) {
  const chunks = await Chunk.find({ docId }).sort({ chunkIndex: 1 }).select('text page -_id');

  const sections = [];
  let current = '';
  let lastPage = null;

  for (const c of chunks) {
    if (current && current.length + c.text.length > maxChars) {
      sections.push(current);
      current = '';
      lastPage = null;
    }
    if (c.page && c.page !== lastPage) {
      current += `\n[Page ${c.page}]\n`;
      lastPage = c.page;
    }
    current += c.text + ' ';
  }
  if (current.trim()) sections.push(current);

  if (sections.length <= maxSections) return sections;

  // Very long document: pick evenly spaced sections
  const picked = [];
  for (let i = 0; i < maxSections; i++) {
    picked.push(sections[Math.floor((i * sections.length) / maxSections)]);
  }
  return picked;
}