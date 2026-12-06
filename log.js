// 崖っぷちメタボRPGの計算ロジック（DOM非依存・テスト可能）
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

// ===== RPG要素 =====

// レベル: Lv = floor(トータルkg / 10)。次のレベルは次の10kg刻み。
// 進捗バー用に「今のレベル内で何kg進んだか」「次まであと何kgか」も返す。
export function levelInfo(total) {
  if (!Number.isFinite(total) || total <= 0) return null;
  const level = Math.floor(total / 10);
  const into = total - level * 10;
  const nextTotal = (level + 1) * 10;
  return {
    level,
    into,
    nextTotal,
    remain: nextTotal - total,
    progress: into / 10, // 0〜1
  };
}

// 章立て（今日の日付で自動判定）
// 第1章 パワー編: 〜2027-04-30（ボスは4月の大会・日程未定）
// 第2章 減量編: 2027-05-01〜2027-07-31（ボスは岐阜大会として残り日数を出す）
// 第3章 ボディメイク編: 2027-08-01〜（ボスは岐阜→大阪の順）
export function chapterFor(dateKey) {
  const key = typeof dateKey === 'string' ? dateKey : dateKeyOf(dateKey || new Date());
  if (key <= '2027-04-30') {
    return {
      num: 1,
      name: 'パワー編',
      label: '第1章 パワー編',
      bossName: '2027年4月 パワーリフティング大会',
      bossDate: null, // 日程未定
      bossNote: '日程未定',
    };
  }
  if (key <= '2027-07-31') {
    return {
      num: 2,
      name: '減量編',
      label: '第2章 減量編',
      bossName: 'JBBF 岐阜大会',
      bossDate: '2027-08-01',
      bossNote: '',
    };
  }
  if (key <= '2027-08-01') {
    return {
      num: 3,
      name: 'ボディメイク編',
      label: '第3章 ボディメイク編',
      bossName: 'JBBF 岐阜大会',
      bossDate: '2027-08-01',
      bossNote: '',
    };
  }
  return {
    num: 3,
    name: 'ボディメイク編',
    label: '第3章 ボディメイク編',
    bossName: 'JBBF 大阪大会',
    bossDate: '2027-08-08',
    bossNote: '',
  };
}

// 称号（条件はベスト記録に対して判定）
export const TITLES = [
  { id: 'sq180', name: 'スクワット180kgの男', test: b => Number.isFinite(b.sq) && b.sq >= 180 },
  { id: 'bp150', name: 'ベンチ150kgクラブ', test: b => Number.isFinite(b.bp) && b.bp >= 150 },
  { id: 'dl200', name: 'デッド200kgの男', test: b => Number.isFinite(b.dl) && b.dl >= 200 },
  { id: 'total500', name: 'トータル500超え', test: b => Number.isFinite(b.total) && b.total >= 500 },
  { id: 'total550', name: 'トータル550超え', test: b => Number.isFinite(b.total) && b.total >= 550 },
];

// 称号の獲得状況（{id, name, earned} の配列）
export function titleStatus(b) {
  return TITLES.map(t => ({ id: t.id, name: t.name, earned: !!t.test(b) }));
}

// ===== 取り込み（インポート）のマージ =====

// 重複判定キー: 日付＋各種の値が全部一致したら同じ記録とみなす
export function entryKey(e) {
  return [e.date, e.sq, e.bp, e.dl, e.weight, e.bf, e.total]
    .map(v => (v === null || v === undefined ? '' : v))
    .join('|');
}

// 取り込んだ記録を既存にマージする。idが無い取り込みデータには新しいidを付ける。
// 戻り値: { merged, added }（added = 新しく増えた件数）
export function mergeEntries(existing, incomingRaw, makeId) {
  const genId = typeof makeId === 'function'
    ? makeId
    : () => `imp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const prepared = (Array.isArray(incomingRaw) ? incomingRaw : []).map(e => {
    if (e && typeof e === 'object' && (typeof e.id !== 'string' || !e.id)) {
      return { ...e, id: genId() };
    }
    return e;
  });
  const incoming = sanitizeEntries(prepared);
  const seen = new Set(existing.map(entryKey));
  const added = [];
  for (const e of incoming) {
    const k = entryKey(e);
    if (seen.has(k)) continue;
    seen.add(k);
    added.push(e);
  }
  return { merged: [...added, ...existing], added: added.length };
}
