// 大会準備ログの計算ロジック（DOM非依存・テスト可能）
export const FIXED_TARGETS = [
  { id: 'gifu', name: 'JBBF 岐阜大会', date: '2027-08-01' },
  { id: 'osaka', name: 'JBBF 大阪大会', date: '2027-08-08' },
];

// 開始時の記録（本人のベスト。合計555kgは各種目の時期が別なため、
// 合計は「その日の記録としての合計」として別に保持する）
export const SEED_ENTRY = {
  id: 'seed-2026',
  date: '2026-11-23',
  sq: 190, sqRpe: null,
  bp: 155, bpRpe: null,
  dl: 212.5, dlRpe: null,
  weight: 90,
  bf: null,
  total: 555,
  seed: true,
};

const DAY_MS = 86400000;

export function dateKeyOf(d) {
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// 'YYYY-MM-DD' までの残り日数（ローカル日付ベース、当日=0、過ぎたら負）
export function daysUntil(dateStr, today = new Date()) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((target - base) / DAY_MS);
}

const num = v => (Number.isFinite(v) && v > 0 ? v : null);
const rpe = v => (Number.isFinite(v) && v >= 1 && v <= 10 ? v : null);
const pct = v => (Number.isFinite(v) && v > 0 && v < 100 ? Math.round(v * 10) / 10 : null);

export function sanitizeEntries(value) {
  if (!Array.isArray(value)) return [];
  return value.filter(e => e && typeof e.id === 'string' && typeof e.date === 'string')
    .map(e => ({
      id: e.id,
      date: e.date,
      sq: num(e.sq), sqRpe: rpe(e.sqRpe),
      bp: num(e.bp), bpRpe: rpe(e.bpRpe),
      dl: num(e.dl), dlRpe: rpe(e.dlRpe),
      weight: num(e.weight),
      bf: pct(e.bf),
      total: num(e.total),
      seed: e.seed === true,
    }));
}

// その日の3種目合計（実施した種目だけ合算。無ければnull）
export function entryTotal(e) {
  if (Number.isFinite(e.total) && e.total > 0) return e.total;
  const lifts = [e.sq, e.bp, e.dl].filter(v => Number.isFinite(v));
  return lifts.length ? lifts.reduce((a, b) => a + b, 0) : null;
}

// 種目別ベストと、ベスト合計（日ごとの合計の最大）
export function bests(entries) {
  const max = k => entries.reduce((m, e) => (Number.isFinite(e[k]) && (m === null || e[k] > m) ? e[k] : m), null);
  const totals = entries.map(entryTotal).filter(v => v !== null);
  return {
    sq: max('sq'), bp: max('bp'), dl: max('dl'),
    total: totals.length ? Math.max(...totals) : null,
  };
}

// 体組成の自動計算（体重・体脂肪率・身長から）
// 脂肪量 = 体重 × 体脂肪率 / 除脂肪体重 = 体重 − 脂肪量
// 筋肉量は骨格筋量の推定として 除脂肪体重 × 0.55
// FFMI = 除脂肪体重 ÷ 身長(m)^2（身長が無ければ null）
export function bodyComposition(weight, bodyFatPct, heightCm) {
  if (!Number.isFinite(weight) || weight <= 0) return null;
  if (!Number.isFinite(bodyFatPct) || bodyFatPct <= 0 || bodyFatPct >= 100) return null;
  const round1 = v => Math.round(v * 10) / 10;
  const fatMass = weight * (bodyFatPct / 100);
  const ffm = weight - fatMass;
  const h = Number.isFinite(heightCm) && heightCm > 0 ? heightCm / 100 : null;
  return {
    fatMass: round1(fatMass),
    ffm: round1(ffm),
    muscleMass: round1(ffm * 0.55),
    ffmi: h ? round1(ffm / (h * h)) : null,
  };
}

// 直近の「体重＋体脂肪率」がそろった記録の体組成
export function latestComposition(entries, heightCm) {
  const sorted = entries.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  for (const e of sorted) {
    const comp = bodyComposition(e.weight, e.bf, heightCm);
    if (comp) return { date: e.date, weight: e.weight, bf: e.bf, ...comp };
  }
  return null;
}

// 体重の推移（日付昇順・体重がある記録のみ）
export function weightSeries(entries) {
  return entries
    .filter(e => Number.isFinite(e.weight))
    .slice()
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .map(e => ({ date: e.date, weight: e.weight }));
}
