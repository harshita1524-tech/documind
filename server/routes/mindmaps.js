import { Router } from 'express';
import MindMap from '../models/MindMap.js';
import Document from '../models/Document.js';
import { getSections } from '../services/mapReduce.js';
import { generateJSON } from '../services/gemini.js';
import { MINDMAP_PROMPT } from '../services/prompts.js';
import { ownDoc } from '../middleware/ownDoc.js';
import { limit } from '../middleware/limit.js';

const router = Router();

// Cleans whatever the model returned: trims titles, limits depth and branching
function clean(node, depth = 0) {
  const title = String(node?.title ?? node?.topic ?? '').trim().slice(0, 90);
  if (!title) return null;

  const out = { title };
  if (depth < 2 && Array.isArray(node.children)) {
    const kids = node.children
      .map((k) => clean(k, depth + 1))
      .filter(Boolean)
      .slice(0, 8);
    if (kids.length) out.children = kids;
  }
  return out;
}

// Get the saved mind map
router.get('/:docId', ownDoc, async (req, res) => {
  try {
    const saved = await MindMap.findOne({ docId: req.params.docId });
    res.json({ tree: saved?.tree || null });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load mind map' });
  }
});

// Generate (or regenerate) the mind map
router.post('/:docId/generate', ownDoc, limit('generate'), async (req, res) => {
  try {
    const { docId } = req.params;
    const doc = await Document.findById(docId).select('name');
    const sections = await getSections(docId);

    if (!doc || sections.length === 0) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const branches = new Map();

    for (const section of sections) {
      try {
        const data = await generateJSON(MINDMAP_PROMPT, section);
        const branch = clean(data);
        if (!branch) continue;

        const key = branch.title.toLowerCase();
        if (branches.has(key)) {
          // Same topic came up twice: merge the details
          const old = branches.get(key);
          old.children = [...(old.children || []), ...(branch.children || [])].slice(0, 10);
        } else {
          branches.set(key, branch);
        }
      } catch (err) {
        console.error('Section failed, skipping:', err.message);
      }
    }

    if (branches.size === 0) {
      return res.status(500).json({ error: 'Could not generate the mind map. Try again in a minute.' });
    }

    const tree = {
      title: doc.name.replace(/\.pdf$/i, '').slice(0, 80),
      children: [...branches.values()],
    };

    await MindMap.findOneAndUpdate(
      { docId },
      { docId, tree, createdAt: new Date() },
      { upsert: true }
    );

    res.json({ tree });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to generate mind map' });
  }
});

export default router;