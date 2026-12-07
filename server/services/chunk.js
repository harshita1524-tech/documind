export function chunkText(text, size = 800, overlap = 150) {
  const clean = text.replace(/\s+/g, ' ').trim();
  const chunks = [];
  for (let i = 0; i < clean.length; i += size - overlap) {
    chunks.push(clean.slice(i, i + size));
  }
  return chunks;
}

// Same chunking, but every chunk also remembers which page it mostly belongs to
export function chunkPages(pages, size = 800, overlap = 150) {
  const marks = []; // where each page starts inside the joined text
  let full = '';

  pages.forEach((p, i) => {
    const clean = p.replace(/\s+/g, ' ').trim();
    if (!clean) return; // skip empty pages but keep page numbers correct
    if (full) full += ' ';
    marks.push({ page: i + 1, start: full.length });
    full += clean;
  });

  const chunks = [];
  for (let i = 0; i < full.length; i += size - overlap) {
    const text = full.slice(i, i + size);

    // Use the middle of the chunk to decide its page (the start may be overlap from the previous page)
    const mid = i + Math.floor(text.length / 2);
    let page = marks[0]?.page ?? 1;
    for (const m of marks) {
      if (m.start <= mid) page = m.page;
      else break;
    }

    chunks.push({ text, page });
  }
  return chunks;
}