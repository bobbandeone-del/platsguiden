// Lägger ett språkpaket (innehall/mord-<språk>.js) ovanpå mordspelen. Föremål, rätt svar, poäng och ikoner tas från originalet.
export const MORD_LANGS = ['de', 'es', 'fr', 'pl', 'pt', 'zh', 'hi', 'ar'];
// null för svenska, engelska och när filen inte går att hämta. Då används spelets egna texter.
export const mordPack = (lang) => (MORD_LANGS.includes(lang) ? import(`./mord-${lang}.js`).then((m) => m.default, () => null) : Promise.resolve(null));
export function applyMord(src, p) {
  if (!p) return src;
  return { ...src, title: p.title, desc: p.desc,
    ...(src.roles && { roles: src.roles.map((r, i) => [r[0], ...p.roles[i]]), mole: p.mole }),
    steps: src.steps.map(([, , things, ch], i) => {
      const [name, story, texts, q, hint, answer] = p.steps[i];
      return [name, story, things.map((t, j) => (Array.isArray(t) ? [t[0], texts[j]] : texts[j])),
        ch && { ...ch, q, hint, ...(ch.type === 'quiz' ? { options: answer } : { answer }) }];
    }) };
}
