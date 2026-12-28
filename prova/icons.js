// Linjeikoner för valen i appen. Samma stil överallt och alltid med text bredvid. En ikon betyder en sak.
const P = {
  pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  play: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>',
  trip: '<circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8.5 19H16a3.5 3.5 0 0 0 0-7H8a3.5 3.5 0 0 1 0-7h7.5"/>',
  me: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>',
  car: '<path d="M4 16v-4l2-5.5h12L20 12v4zM4 12h16"/><circle cx="7.5" cy="17" r="1.8"/><circle cx="16.5" cy="17" r="1.8"/>',
  pen: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  cam: '<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18"/>',
  r: '<path d="M9 5l7 7-7 7"/>',
  q: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 16.8v.1"/>',
  star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z"/>',
  book: '<path d="M5 4h13v16H6.5A1.5 1.5 0 0 1 5 18.5zM5 17h13"/>',
  ppl: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5M16 5a3.5 3.5 0 0 1 0 6.5M18 15c2.2.7 3.5 2.5 3.5 5"/>',
  gear: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  msg: '<path d="M4 5h16v11H9l-5 4z"/>',
  walk: '<circle cx="13" cy="4.5" r="1.8"/><path d="M12 9l-1 5 3 3v4M11 14l-3 7M12 9l4 3M12 9l-4 3"/>',
  game: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 8.5v.1M15.5 8.5v.1M12 12v.1M8.5 15.5v.1M15.5 15.5v.1" stroke-width="2.8"/>',
  quiz: '<path d="M4 4h16v13H9l-5 4z"/><path d="M10 8.5a2 2 0 1 1 2.8 1.9c-.6.3-.8.6-.8 1.2M12 13.8v.1"/>',
  bulb: '<path d="M9 17.5h6M10 20.5h4M8.5 14.5a6 6 0 1 1 7 0c-.7.6-1 1.5-1 3h-5c0-1.5-.3-2.4-1-3z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/>',
  flag: '<path d="M6 21V4M6 5c4-2.5 7 2.5 12 0v9c-5 2.5-8-2.5-12 0"/>',
  chest: '<path d="M4 11V9a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2zM4 11h16v8H4zM12 10v4"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  img: '<rect x="4" y="5" width="16" height="14" rx="3"/><path d="M5 17l5-5 3.5 3.5L16 13l4 4"/><circle cx="15.5" cy="9" r="1.2"/>',
  file: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9.5 12v4M12 10.5v7M14.5 12.5v3"/>',
  lay: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5.5 5.5"/>',
  food: '<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 3c-2 2-3 5-3 9h3v9"/>',
};
export const icon = (k) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg>`;
// Ett val på en egen rad: ikon, text och en pil. attrs är data-attributen som säger vad trycket gör. Texterna ska redan vara säkra.
export const row = (ic, title, sub, attrs, extra = '') => `<button type="button" class="nav-row" ${attrs}>${icon(ic)}<span class="nav-txt"><b>${title}</b>${sub ? `<span class="meta">${sub}</span>` : ''}</span>${extra}${icon('r')}</button>`;
export const iconChip = (ic, label, on, attrs) => `<button type="button" class="chip ic ${on ? 'on' : ''}" aria-pressed="${!!on}" ${attrs}>${icon(ic)}<span>${label}</span></button>`;
