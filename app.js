import { FIXED_TARGETS, SEED_ENTRY, daysUntil, dateKeyOf, sanitizeEntries, entryTotal, bests, weightSeries, latestComposition, levelInfo, chapterFor, titleStatus, mergeEntries } from './log.js?v=20261206-1';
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
let editingId = null;

function persist() {
  try { localStorage.setItem(ENTRIES_KEY, JSON.stringify(entries)); } catch { /* 保存不可でも表示は続行 */ }
}
const fmtKg = v => (v === null || v === undefined ? '—' : `${v}<small> kg</small>`);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function daysLabel(dateStr) {
  const days = daysUntil(dateStr);
  return days > 0 ? `あと <b>${days}</b> 日` : days === 0 ? '<b>当日</b>' : '終了';
}

function renderStatus() {
  const today = dateKeyOf(new Date());
  const ch = chapterFor(today);
  $('chapter-label').textContent = ch.label;
  $('boss-line').textContent = ch.bossDate
    ? `ボス：${ch.bossName}（${ch.bossDate}）`
    : `ボス：${ch.bossName}（${ch.bossNote}）`;
  if (ch.bossDate) {
    $('boss-countdown').innerHTML = `${esc(ch.bossName)}まで ${daysLabel(ch.bossDate)}`;
  } else if (customTarget && customTarget.date) {
    $('boss-countdown').innerHTML = `${esc(customTarget.name)}まで ${daysLabel(customTarget.date)}（ボスの日程は未定）`;
  } else {
    $('boss-countdown').textContent = 'ボスの日程が決まったら、下の「目標日を追加」から入れてください。';
  }

  const b = bests(entries);
  const lv = levelInfo(b.total);
  if (lv) {
    $('level-value').textContent = `Lv.${lv.level}`;
    $('level-next').textContent = `次のレベルまで あと ${lv.remain} kg（合計 ${lv.nextTotal} kg）`;
    $('level-bar-fill').style.width = `${Math.round(lv.progress * 100)}%`;
  } else {
    $('level-value').textContent = 'Lv.—';
    $('level-next').textContent = '三種目を記録するとレベルが出ます。';
    $('level-bar-fill').style.width = '0%';
  }

  $('best-sq').innerHTML = fmtKg(b.sq);
  $('best-bp').innerHTML = fmtKg(b.bp);
  $('best-dl').innerHTML = fmtKg(b.dl);
  $('best-total').innerHTML = fmtKg(b.total);

  // ボディ値：いちばん新しい体重・体脂肪率と、体組成
  const series = weightSeries(entries);
  const sorted = entries.slice().sort((a, b2) => (a.date < b2.date ? 1 : a.date > b2.date ? -1 : 0));
  const latestW = sorted.find(e => Number.isFinite(e.weight));
  const latestBf = sorted.find(e => Number.isFinite(e.bf));
  $('body-weight').innerHTML = fmtKg(latestW ? latestW.weight : null);
  $('body-bf').innerHTML = latestBf ? `${latestBf.bf}<small> %</small>` : '—';
  const comp = latestComposition(entries, heightCm);
  $('bc-fat').innerHTML = fmtKg(comp ? comp.fatMass : null);
  $('bc-ffm').innerHTML = fmtKg(comp ? comp.ffm : null);
  $('bc-muscle').innerHTML = fmtKg(comp ? comp.muscleMass : null);
  $('bc-ffmi').textContent = comp && comp.ffmi !== null ? comp.ffmi : '—';
  $('bc-note').textContent = comp
    ? `体組成は ${comp.date} の記録（体重 ${comp.weight} kg ・ 体脂肪率 ${comp.bf}%）から計算。筋肉量は推定値です。`
    : '体重と体脂肪率を両方記録すると、体組成が自動で出ます。';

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

  $('title-list').replaceChildren(...titleStatus(b).map(t => {
    const li = document.createElement('li');
    li.className = t.earned ? 'title earned' : 'title locked';
    li.innerHTML = t.earned
      ? `<span class="t-mark">★</span>${esc(t.name)}`
      : `<span class="t-mark">？</span>？？？`;
    return li;
  }));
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
  const dots = series.map((s, i) => `<circle cx="${x(i)}" cy="${y(s.weight)}" r="2.5" fill="#57d977"/>`).join('');
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="体重の推移グラフ"><polyline points="${points}" fill="none" stroke="#57d977" stroke-width="2"/>${dots}</svg><p class="wc-note">${series[0].date}：${series[0].weight} kg → ${series[series.length - 1].date}：${series[series.length - 1].weight} kg</p>`;
}

function renderCountdowns() {
  const targets = [...FIXED_TARGETS];
  if (customTarget && customTarget.date) targets.unshift(customTarget);
  $('countdown-list').replaceChildren(...targets.map(t => {
    const div = document.createElement('div');
    div.className = 'countdown';
    div.innerHTML = `<span><span class="cd-name">${esc(t.name)}</span><span class="cd-date">${esc(t.date)}</span></span><span class="cd-days">${daysLabel(t.date)}</span>`;
    return div;
  }));
  $('target-clear').hidden = !customTarget;
}

function liftText(label, kg, rpe) {
  if (!Number.isFinite(kg)) return '';
  return `${label} <b>${kg}</b>${Number.isFinite(rpe) ? ` <span class="h-rpe">RPE${rpe}</span>` : ''}`;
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
    const actions = document.createElement('div');
    actions.className = 'h-actions';
    const edit = document.createElement('button');
    edit.type = 'button'; edit.className = 'h-edit'; edit.textContent = '編集';
    edit.setAttribute('aria-label', `${e.date}の記録を編集`);
    edit.addEventListener('click', () => startEdit(e));
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'h-del'; del.textContent = '×';
    del.setAttribute('aria-label', `${e.date}の記録を削除`);
    del.addEventListener('click', () => {
      if (!confirm(`${e.date} の記録を削除しますか？`)) return;
      entries = entries.filter(x => x.id !== e.id);
      if (editingId === e.id) cancelEdit();
      persist(); render();
    });
    actions.append(edit, del);
    li.append(left, meta, actions);
    return li;
  }));
}

function render() { renderStatus(); renderCountdowns(); renderHistory(); }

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
const setVal = (id, v) => { $(id).value = v === null || v === undefined ? '' : v; };

function startEdit(e) {
  editingId = e.id;
  $('f-date').value = e.date;
  setVal('f-weight', e.weight);
  setVal('f-bf', e.bf);
  setVal('f-sq', e.sq); setVal('f-sq-rpe', e.sqRpe);
  setVal('f-bp', e.bp); setVal('f-bp-rpe', e.bpRpe);
  setVal('f-dl', e.dl); setVal('f-dl-rpe', e.dlRpe);
  if (Number.isFinite(e.sq) || Number.isFinite(e.bp) || Number.isFinite(e.dl)) {
    document.querySelector('.lift-details').open = true;
  }
  $('entry-heading').textContent = `${e.date} の記録を編集`;
  $('save-entry').textContent = '直して保存する';
  $('cancel-edit').hidden = false;
  $('form-note').textContent = '直したら「直して保存する」を押してください。';
  $('entry-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function cancelEdit() {
  editingId = null;
  $('entry-form').reset();
  $('f-date').value = dateKeyOf(new Date());
  $('entry-heading').textContent = '今日の記録';
  $('save-entry').textContent = '記録する';
  $('cancel-edit').hidden = true;
  $('form-note').textContent = '体重と体脂肪率だけでもOKです。';
}
$('cancel-edit').addEventListener('click', cancelEdit);

$('entry-form').addEventListener('submit', event => {
  event.preventDefault();
  const values = {
    date: $('f-date').value || dateKeyOf(new Date()),
    sq: numVal('f-sq'), sqRpe: rpeVal('f-sq-rpe'),
    bp: numVal('f-bp'), bpRpe: rpeVal('f-bp-rpe'),
    dl: numVal('f-dl'), dlRpe: rpeVal('f-dl-rpe'),
    weight: numVal('f-weight'),
    bf: bfVal('f-bf'),
    total: null,
  };
  if (values.sq === null && values.bp === null && values.dl === null && values.weight === null && values.bf === null) {
    $('form-note').textContent = 'どれか1つは入力してください。';
    return;
  }
  if (editingId) {
    const idx = entries.findIndex(x => x.id === editingId);
    if (idx >= 0) {
      const old = entries[idx];
      const merged = { ...old, ...values };
      // 開始記録のように「保持された合計」があり、三種目が変わっていない場合は合計を残す
      merged.total = Number.isFinite(old.total)
        && old.sq === values.sq && old.bp === values.bp && old.dl === values.dl
        ? old.total : null;
      entries[idx] = merged;
    }
    cancelEdit();
    $('form-note').textContent = '直しました。';
  } else {
    entries.unshift({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, seed: false, ...values });
    event.target.reset();
    $('f-date').value = dateKeyOf(new Date());
    $('form-note').textContent = '記録しました。';
  }
  persist();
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

$('export-btn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(entries, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `metabo-rpg-backup-${dateKeyOf(new Date())}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  $('data-note').textContent = '書き出しました。大事に保管してください。';
});

$('import-file').addEventListener('change', event => {
  const file = event.target.files && event.target.files[0];
  event.target.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      const list = Array.isArray(parsed) ? parsed : parsed.entries;
      if (!Array.isArray(list)) throw new Error('形式が違います');
      const { merged, added } = mergeEntries(entries, list);
      entries = merged;
      persist();
      render();
      $('data-note').textContent = added > 0
        ? `${added}件の記録を取り込みました。`
        : '新しい記録はありませんでした（同じ記録は重ねて入りません）。';
    } catch {
      $('data-note').textContent = '読み込めませんでした。書き出したファイルを選んでください。';
    }
  };
  reader.readAsText(file);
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
