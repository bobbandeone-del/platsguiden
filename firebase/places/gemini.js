// Ett anrop till Gemini med svar i bestämt format. Modellerna provas i ordning, som i functions/ai.js.
const MODELS = ['gemini-2.5-flash-lite', 'gemini-3.5-flash-lite'];
export async function askGemini({ fetch: get, key, system, schema, input }) {
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: JSON.stringify(input) }] }],
    generationConfig: { temperature: 0, maxOutputTokens: 1500, responseMimeType: 'application/json', responseSchema: schema },
  });
  for (const [i, model] of MODELS.entries()) {
    const r = await get(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', signal: AbortSignal.timeout(25000), headers: { 'content-type': 'application/json', 'x-goog-api-key': key() }, body });
    if (r.status === 404 && i < MODELS.length - 1) continue; // modellen har tagits bort
    if (!r.ok) throw new Error(`Gemini ${r.status}`);
    const c = (await r.json()).candidates?.[0];
    if (c?.finishReason !== 'STOP') throw new Error(`Gemini ${c?.finishReason || 'inget svar'}`);
    return JSON.parse(c.content.parts.map((x) => (x.thought ? '' : x.text || '')).join(''));
  }
}
