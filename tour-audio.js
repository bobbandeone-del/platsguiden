// Ljud till turernas stopp: längder, storlekar och ljudfiler som är klippta i ett annat program.
export const MAX_REC_S = 600; // sekunder per stopp
export const MAX_TOUR_S = 3600; // sekunder i hela turen, det som avgiften täcker
export const MAX_FILE = 8e6; // byte, ungefär 8 minuter i 128 kbit/s
export const REC_BITS = 64000;
// Bara format som alla telefoner kan spela.
const KINDS = { mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav' };

export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function dataToBlob(data) {
  const [head, body] = data.split(','), bin = atob(body), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: head.slice(5).split(';')[0] });
}

// Ger filen med rätt typ och hur många sekunder den är, eller kastar 'size' eller 'format'.
export async function checkFile(file) {
  if (file.size > MAX_FILE) throw new Error('size');
  const type = KINDS[file.name.split('.').pop().toLowerCase()];
  if (!type) throw new Error('format');
  const blob = new Blob([file], { type }), url = URL.createObjectURL(blob);
  let sec = 0;
  try {
    sec = await new Promise((ok, fail) => {
      const a = new Audio();
      const late = setTimeout(fail, 10000);
      a.preload = 'metadata';
      a.onloadedmetadata = () => { clearTimeout(late); ok(Number.isFinite(a.duration) ? Math.round(a.duration) : 0); };
      a.onerror = () => { clearTimeout(late); fail(); };
      a.src = url;
    });
  } catch { throw new Error('format'); } finally { URL.revokeObjectURL(url); }
  return { blob, sec };
}
