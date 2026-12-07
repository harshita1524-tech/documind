import { Router } from 'express';
import Insight from '../models/Insight.js';
import { getPageSections } from '../services/pageSections.js';
import { generateJSON } from '../services/gemini.js';
import { insightsPrompt } from '../services/insightsPrompt.js';
import { ownDoc } from '../middleware/ownDoc.js';
import { limit } from '../middleware/limit.js';

const router = Router();

const SEVERITIES = ['high', 'medium', 'low'];
const ORDER = { high: 0, medium: 1, low: 2 };

const str = (v, max) => String(v ?? '').trim().slice(0, max);
const pageNum = (p) => {
  const n = Number(p);
  return Number.isInteger(n) && n > 0 ? n : null;
};

// Get the saved analysis
router.get('/:docId', ownDoc, async (req, res) => {
  try {
    const saved = await Insight.findOne({ docId: req.params.docId });
    res.json({ insight: saved || null });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load key facts' });
  }
});

// Generate (or regenerate) the analysis
router.post('/:docId/generate', ownDoc, limit('generate'), async (req, res) => {
  try {
    const { docId } = req.params;
    const lang = req.body.lang === 'hinglish' ? 'hinglish' : 'en';

    const sections = await getPageSections(docId);
    if (sections.length === 0) {
      return res.status(404).json({ error: 'Document not found' });
    }

    let docType = '';
    const facts = [];
    const flags = [];
    const seenFacts = new Set();
    const seenFlags = new Set();

    for (const section of sections) {
      try {
        const data = await generateJSON(insightsPrompt(lang), section);

        if (!docType) docType = str(data.docType, 60);

        for (const f of Array.isArray(data.facts) ? data.facts : []) {
          const label = str(f.label, 60);
          const value = str(f.value, 200);
          if (!label || !value) continue;

          const key = label.toLowerCase();
          if (seenFacts.has(key)) continue;
          seenFacts.add(key);
          facts.push({ label, value, page: pageNum(f.page) });
        }

        for (const g of Array.isArray(data.flags) ? data.flags : []) {
          const title = str(g.title, 120);
          const detail = str(g.detail, 500);
          if (!title || !detail) continue;

          const key = title.toLowerCase();
          if (seenFlags.has(key)) continue;
          seenFlags.add(key);

          const severity = SEVERITIES.includes(g.severity) ? g.severity : 'medium';
          flags.push({ title, detail, severity, page: pageNum(g.page) });
        }
      } catch (err) {
        console.error('Section failed, skipping:', err.message);
      }
    }

    if (facts.length === 0 && flags.length === 0) {
      return res.status(500).json({ error: 'Could not analyse this document. Try again in a minute.' });
    }

    flags.sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);

    const insight = await Insight.findOneAndUpdate(
      { docId },
      {
        docId,
        userId: req.userId,
        lang,
        docType,
        facts: facts.slice(0, 20),
        flags: flags.slice(0, 10),
        createdAt: new Date(),
      },
      { upsert: true, new: true }
    );

    res.json({ insight });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to analyse document' });
  }
});

export default router;