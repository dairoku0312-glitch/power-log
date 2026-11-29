import { FIXED_TARGETS, SEED_ENTRY, daysUntil, dateKeyOf, sanitizeEntries, entryTotal, bests, weightSeries, latestComposition } from './log.js?v=20261129-1';
const $ = id => document.getElementById(id);
const ENTRIES_KEY = 'power-log.entries.v1';
const TARGET_KEY = 'power-log.target.v1';
const HEIGHT_KEY = 'power-log.height.v1';
let heightCm = 162; // 本人の身長を初期値にし、画面で変更できる
try {
  const saved = parseFloat(localStorage.getItem(HEIGHT_KEY));
  if (Number.isFinite(saved) && saved > 0) heightCm = saved;
} catch { /* 読めなければ初期値 */ }

let entries;
try {
  const raw = localStorage.getItem(ENTRIES_KEY);
  entries = raw === null ? [SEED_ENTRY] : sanitizeEntries(JSON.parse(raw));
  if (raw === null) persist();
} catch { entries = [SEED_ENTRY]; }
let customTarget = null;
try { customTarget = JSON.parse(localStorage.getItem(TARGET_KEY) || 'null'); } catch { customTarget = null; }

function persist() {
  try { localStorage.setItem(ENTRIES_KEY, JSON.stringify(entries)); } catch { /* 保存不可でも表示は続行 */ }
}
const fmtKg = v => (v === null || v === undefined ? '—' : `${v}<small> kg</small>`);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function renderCountdowns() {
  const targets = [...FIXED_TARGETS];
  if (customTarget && customTarget.date) targets.unshift(customTarget);
  $('countdown-list').replaceChildren(...targets.map(t => {
    const days = daysUntil(t.date);
    const div = document.createElement('div');
    div.className = 'countdown';
    const label = days > 0 ? `あと <b>${days}</b> 日` : days === 0 ? '<b>当日</b>' : '終了';
    div.innerHTML = `<span><span class="cd-name">${esc(t.name)}</span><span class="cd-date">${esc(t.date)}</span></span><span class="cd-days">${label}</span>`;
    return div;
  }));
  $('target-clear').hidden = !customTarget;
}

function renderBests() {
  const b = bests(entries);
  $('best-sq').innerHTML = fmtKg(b.sq);
  $('best-bp').innerHTML = fmtKg(b.bp);
  $('best-dl').innerHTML = fmtKg(b.dl);
  $('best-total').innerHTML = fmtKg(b.total);
  const series = weightSeries(entries);
  if (series.length) {
    const latest = series[series.length - 1];
    const first = series[0];
    $('weight-latest').textContent = `${latest.weight} kg`;
    const diff = Math.round((latest.weight - first.weight) * 10) / 10;
    $('weight-change').textContent = series.length > 1
      ? `（開始 ${first.weight} kg から ${diff > 0 ? '+' : ''}${diff} kg）`
      : `（${first.date}）`;
  } else {
    $('weight-latest').textContent = '—';
    $('weight-change').textContent = '';
  }
  renderWeightChart(series);
}

function renderWeightChart(series) {
  const box = $('weight-chart');
  if (series.length < 2) {
    box.innerHTML = series.length === 1 ? '<p class="wc-note">体重をもう1回記録すると、推移グラフが出ます。</p>' : '';
    return;
  }
  const W = 300, H = 90, P = 8;
  const weights = series.map(s => s.weight);
  const min = Math.min(...weights), max = Math.max(...weights);
  const span = (max - min) || 1;
  const x = i => P + (i * (W - 2 * P)) / (series.length - 1);
  const y = w => H - P - ((w - min) / span) * (H - 2 * P);
  const points = series.map((s, i) => `${x(i)},${y(s.weight)}`).join(' ');
  const dots = series.map((s, i) => `<circle cx="${x(i)}" cy="${y(s.weight)}" r="2.5" fill="#e8c832"/>`).join('');
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="体重の推移グラフ"><polyline points="${points}" fill="none" stroke="#e8c832" stroke-width="2"/>${dots}</svg><p class="wc-note">${series[0].date}：${series[0].weight} kg → ${series[series.length - 1].date}：${series[series.length - 1].weight} kg</p>`;
}

function liftText(label, kg, rpe) {
  if (!Number.isFinite(kg)) return '';
  return `${label} <b>${kg}</b>${Number.isFinite(rpe) ? ` <span class="h-rpe">RPE${rpe}</span>` : ''}`;
}

function renderBodyComp() {
  const comp = latestComposition(entries, heightCm);
  $('body-comp').hidden = !comp;
  if (!comp) return;
  $('bc-fat').innerHTML = fmtKg(comp.fatMass);
  $('bc-ffm').innerHTML = fmtKg(comp.ffm);
  $('bc-muscle').innerHTML = fmtKg(comp.muscleMass);
  $('bc-ffmi').textContent = comp.ffmi === null ? '—' : comp.ffmi;
  $('bc-note').textContent = `${comp.date} の記録（体重 ${comp.weight} kg ・ 体脂肪率 ${comp.bf}%）から計算。筋肉量は除脂肪体重からの推定値です。`;
}

function renderHistory() {
  const sorted = entries.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  $('history-empty').hidden = sorted.length > 0;
  $('history-list').replaceChildren(...sorted.map(e => {
    const li = document.createElement('li');
    const lifts = [liftText('SQ', e.sq, e.sqRpe), liftText('BP', e.bp, e.bpRpe), liftText('DL', e.dl, e.dlRpe)].filter(Boolean).join(' ・ ');
    const total = entryTotal(e);
    const left = document.createElement('div');
    left.innerHTML = `<div class="h-date">${esc(e.date)}${e.seed ? '<span class="h-seed">開始記録</span>' : ''}</div><div class="h-lifts">${lifts || '体重のみ'}</div>`;
    const meta = document.createElement('div');
    meta.className = 'h-meta';
    meta.innerHTML = `${total !== null ? `合計 <b>${total}</b> kg<br>` : ''}${Number.isFinite(e.weight) ? `体重 <b>${e.weight}</b> kg` : ''}${Number.isFinite(e.bf) ? `<br>体脂肪 <b>${e.bf}</b> %` : ''}`;
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'h-del'; del.textContent = '×';
    del.setAttribute('aria-label', `${e.date}の記録を削除`);
    del.addEventListener('click', () => {
      if (!confirm(`${e.date} の記録を削除しますか？`)) return;
      entries = entries.filter(x => x.id !== e.id);
      persist(); render();
    });
    li.append(left, meta, del);
    return li;
  }));
}

function render() { renderCountdowns(); renderBests(); renderBodyComp(); renderHistory(); }

const numVal = id => {
  const v = parseFloat($(id).value);
  return Number.isFinite(v) && v > 0 ? v : null;
};
const rpeVal = id => {
  const v = parseFloat($(id).value);
  return Number.isFinite(v) && v >= 1 && v <= 10 ? v : null;
};
const bfVal = id => {
  const v = parseFloat($(id).value);
  return Number.isFinite(v) && v > 0 && v < 100 ? Math.round(v * 10) / 10 : null;
};

$('entry-form').addEventListener('submit', event => {
  event.preventDefault();
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    date: $('f-date').value || dateKeyOf(new Date()),
    sq: numVal('f-sq'), sqRpe: rpeVal('f-sq-rpe'),
    bp: numVal('f-bp'), bpRpe: rpeVal('f-bp-rpe'),
    dl: numVal('f-dl'), dlRpe: rpeVal('f-dl-rpe'),
    weight: numVal('f-weight'),
    bf: bfVal('f-bf'),
    total: null, seed: false,
  };
  if (entry.sq === null && entry.bp === null && entry.dl === null && entry.weight === null) {
    $('form-note').textContent = 'どれか1つは入力してください。';
    return;
  }
  entries.unshift(entry);
  persist();
  event.target.reset();
  $('f-date').value = dateKeyOf(new Date());
  $('form-note').textContent = '記録しました。';
  render();
});

$('target-add').addEventListener('click', () => {
  const name = $('target-name').value.trim();
  const date = $('target-date').value;
  if (!name || !date) return;
  customTarget = { id: 'custom', name, date };
  try { localStorage.setItem(TARGET_KEY, JSON.stringify(customTarget)); } catch { /* 保存不可でも表示はする */ }
  render();
});
$('target-clear').addEventListener('click', () => {
  customTarget = null;
  try { localStorage.removeItem(TARGET_KEY); } catch { /* noop */ }
  render();
});

$('f-height').value = heightCm;
$('f-height').addEventListener('change', () => {
  const v = parseFloat($('f-height').value);
  if (Number.isFinite(v) && v > 0) {
    heightCm = v;
    try { localStorage.setItem(HEIGHT_KEY, String(v)); } catch { /* 保存不可でも計算には使う */ }
  }
  render();
});

$('f-date').value = dateKeyOf(new Date());
render();
