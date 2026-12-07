import OpenAI from 'openai';
import { QA_SYSTEM_PROMPT, REWRITE_PROMPT } from './prompts.js';

const client = new OpenAI({
  apiKey: process.env.LLM_API_KEY,
  baseURL: process.env.LLM_BASE_URL,
});

// Converts our saved messages into the format the model expects
function toChatMessages(history) {
  return history.map((m) => ({
    role: m.role === 'ai' ? 'assistant' : 'user',
    content: (m.text || '').slice(0, 1200),
  }));
}

// Turns a follow-up / Hinglish message into a standalone English search query
export async function rewriteQuery(question, history = []) {
  try {
    const response = await client.chat.completions.create({
      model: process.env.LLM_MODEL,
      max_tokens: 200,
      temperature: 0,
      messages: [
        { role: 'system', content: REWRITE_PROMPT },
        ...toChatMessages(history),
        { role: 'user', content: question },
      ],
    });
    const rewritten = response.choices[0].message.content?.trim();
    return rewritten || question;
  } catch (err) {
    console.error('Rewrite failed, using original question:', err.message);
    return question;
  }
}

export async function answerQuestion(question, chunks, history = []) {
  const context = chunks.length
    ? chunks.map((c, i) => `[Source ${i + 1}]\n${c.text}`).join('\n\n')
    : '(No relevant passages were found in the document.)';

  const response = await client.chat.completions.create({
    model: process.env.LLM_MODEL,
    max_tokens: 1500,
    messages: [
      { role: 'system', content: QA_SYSTEM_PROMPT },
      ...toChatMessages(history),
      { role: 'user', content: `Document context:\n${context}\n\nUser question: ${question}` },
    ],
  });

  return response.choices[0].message.content;
}

// Asks the model for JSON and parses it (retries once if parsing fails)
export async function generateJSON(system, user) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await client.chat.completions.create({
        model: process.env.LLM_MODEL,
        max_tokens: 3000,
        temperature: 0.4,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      });
      const raw = response.choices[0].message.content || '';
      const clean = raw.replace(/```json|```/g, '').trim();
      return JSON.parse(clean);
    } catch (err) {
      if (attempt === 1) throw err;
    }
  }
}

// Streams the answer piece by piece (an async generator)
export async function* streamAnswer(question, chunks, history = []) {
  const context = chunks.length
    ? chunks.map((c, i) => `[Source ${i + 1}]\n${c.text}`).join('\n\n')
    : '(No relevant passages were found in the document.)';

  const stream = await client.chat.completions.create({
    model: process.env.LLM_MODEL,
    max_tokens: 1500,
    stream: true,
    messages: [
      { role: 'system', content: QA_SYSTEM_PROMPT },
      ...toChatMessages(history),
      { role: 'user', content: `Document context:\n${context}\n\nUser question: ${question}` },
    ],
  });

  for await (const part of stream) {
    const text = part.choices?.[0]?.delta?.content;
    if (text) yield text;
  }
}