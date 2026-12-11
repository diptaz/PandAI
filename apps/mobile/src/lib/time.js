// Helpers for "HH:mm" times on a 24-hour clock. Ranges may cross midnight
// (e.g. sleep 23:00 → 06:00).
const DAY = 24 * 60;

export const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

export const toHHmm = (minutes) => {
  const m = ((minutes % DAY) + DAY) % DAY;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

export const rangeLength = ({ start, end }) => (toMinutes(end) - toMinutes(start) + DAY) % DAY;

// "7 jam", "7 jam 30 mnt"
export function formatDuration(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h && m) return `${h} jam ${m} mnt`;
  if (h) return `${h} jam`;
  return `${m} mnt`;
}

// Split a range into pieces inside [0, 1440) so midnight-crossing ranges work.
function pieces({ start, end }) {
  const s = toMinutes(start);
  const e = toMinutes(end);
  return s < e ? [[s, e]] : [[s, DAY], [0, e]];
}

export const isInRange = (minute, range) =>
  pieces(range).some(([s, e]) => minute >= s && minute < e);

export function rangesOverlap(a, b) {
  return pieces(a).some(([as, ae]) => pieces(b).some(([bs, be]) => as < be && bs < ae));
}

export const isComplete = (range) => Boolean(range?.start && range?.end);

// Segments for the "Gambaran 24 Jammu" bar: [{ kind, minutes }] from 00:00.
// Ranges that aren't fully set yet are left out.
export function dayRhythm(sleepRange, focusRange) {
  const sleep = isComplete(sleepRange) ? sleepRange : null;
  const focus = isComplete(focusRange) ? focusRange : null;
  const times = [sleep, focus].filter(Boolean).flatMap((r) => [r.start, r.end]);
  const cuts = [0, DAY, ...times.map(toMinutes)];
  const points = [...new Set(cuts)].sort((x, y) => x - y);
  const segments = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const mid = (points[i] + points[i + 1]) / 2;
    const kind =
      sleep && isInRange(mid, sleep) ? 'sleep' : focus && isInRange(mid, focus) ? 'focus' : 'free';
    const minutes = points[i + 1] - points[i];
    const last = segments[segments.length - 1];
    if (last && last.kind === kind) last.minutes += minutes;
    else segments.push({ kind, minutes });
  }
  return segments;
}
