// On your computer this falls back to localhost. After deploying, we set VITE_API_URL.
const API = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// ---- session (token + user saved in the browser) ----
export function saveSession(token, user) {
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}

export function getUser() {
  try {
    return JSON.parse(localStorage.getItem('user'));
  } catch {
    return null;
  }
}

// ---- one helper that adds the token to every request ----
async function request(path, options = {}) {
  const token = localStorage.getItem('token');
  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  // Token expired or invalid: log out
  if (res.status === 401 && token) {
    clearSession();
    window.location.reload();
    throw new Error('Session expired. Please log in again.');
  }

  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

function postJSON(path, body) {
  return request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

// ---- auth ----
export const register = (name, email, password) => postJSON('/auth/register', { name, email, password });
export const login = (email, password) => postJSON('/auth/login', { email, password });

// ---- documents ----
export function uploadDoc(file) {
  const form = new FormData();
  form.append('file', file);
  return request('/docs/upload', { method: 'POST', body: form });
}

export const listDocs = () => request('/docs');
export const deleteDoc = (id) => request(`/docs/${id}`, { method: 'DELETE' });

// ---- chat (streamed) ----
export async function askQuestionStream(docId, question, { onSources, onToken }) {
  const token = localStorage.getItem('token');

  const res = await fetch(`${API}/ask`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ docId, question }),
  });

  // Errors before streaming starts come back as normal JSON
  if (!res.ok) {
    if (res.status === 401) {
      clearSession();
      window.location.reload();
    }
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Something went wrong');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    // Each event ends with a blank line
    const events = buffer.split('\n\n');
    buffer = events.pop();

    for (const evt of events) {
      const line = evt.trim();
      if (!line.startsWith('data:')) continue;

      const data = JSON.parse(line.slice(5).trim());
      if (data.type === 'sources') onSources?.(data.sources);
      else if (data.type === 'token') onToken?.(data.text);
      else if (data.type === 'error') throw new Error(data.message);
    }
  }
}

// ---- flashcards ----
export const getFlashcards = (docId) => request(`/flashcards/${docId}`);
export const generateFlashcards = (docId) => request(`/flashcards/${docId}/generate`, { method: 'POST' });

// ---- chat history ----
export const getChat = (docId) => request(`/chats/${docId}`);
export const clearChat = (docId) => request(`/chats/${docId}`, { method: 'DELETE' });

// ---- quiz ----
export const getQuiz = (docId) => request(`/quizzes/${docId}`);
export const generateQuiz = (docId, count, difficulty) =>
  postJSON(`/quizzes/${docId}/generate`, { count, difficulty });
export const saveAttempt = (quizId, score, total) =>
  postJSON(`/quizzes/${quizId}/attempt`, { score, total });

// ---- original PDF (fetched with the login token, shown via a temporary local URL) ----
export async function getPdfUrl(docId) {
  const token = localStorage.getItem('token');
  const res = await fetch(`${API}/docs/${docId}/file`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('PDF not available');
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

// ---- mind map ----
export const getMindMap = (docId) => request(`/mindmaps/${docId}`);
export const generateMindMap = (docId) => request(`/mindmaps/${docId}/generate`, { method: 'POST' });

// ---- summary + suggested questions ----
export const getOverview = (docId, refresh = false) =>
  request(`/docs/${docId}/overview${refresh ? '?refresh=1' : ''}`);

// ---- key facts + things to watch out for ----
export const getInsights = (docId) => request(`/insights/${docId}`);
export const generateInsights = (docId, lang) => postJSON(`/insights/${docId}/generate`, { lang });

// ---- notes ----
export const getNotes = (docId) => request(`/notes/doc/${docId}`);
export const createNote = (docId, text, page) => postJSON(`/notes/doc/${docId}`, { text, page });
export const updateNote = (id, text) =>
  request(`/notes/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
export const deleteNote = (id) => request(`/notes/${id}`, { method: 'DELETE' });