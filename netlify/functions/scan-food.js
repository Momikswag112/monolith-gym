// Модель можно сменить переменной GEMINI_MODEL в настройках Netlify
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const PROMPT = 'Определи блюдо на фото, примерный вес порции в граммах, калории, белки, жиры и углеводы. Верни ответ СТРОГО в формате JSON без markdown-разметки и лишнего текста: {"name": "Название блюда", "weight": 250, "calories": 350, "protein": 20, "fat": 12, "carbs": 40}. Если на фото не еда, верни {"error": "Еда не распознана"}';
const reply = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Только POST' });
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return reply(500, { error: 'На сервере не задан GEMINI_API_KEY' });
  try {
    const { image } = JSON.parse(event.body || '{}');
    if (!image || image.length > 1500000) return reply(400, { error: 'Фото не получено или слишком большое' });
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: 'image/jpeg', data: image } }] }] })
    });
    if (res.status === 429) return reply(429, { error: 'Дневной лимит сканирований исчерпан, попробуйте завтра' });
    const data = await res.json();
    if (!res.ok) {
      console.error(res.status, data.error && data.error.message);
      return reply(502, { error: `Ошибка Gemini (${res.status}). Проверьте ключ и модель` });
    }
    const text = (data.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
    const found = text.match(/\{[\s\S]*\}/);
    if (!found) return reply(502, { error: 'Не удалось разобрать ответ, попробуйте другое фото' });
    return reply(200, JSON.parse(found[0]));
  } catch (e) {
    console.error(e);
    return reply(500, { error: 'Ошибка сканирования, попробуйте ещё раз' });
  }
};
