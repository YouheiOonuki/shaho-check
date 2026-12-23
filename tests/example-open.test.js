'use strict';
// 開いた時の例（yorozu-plans SCREEN 1.1「v3 の頁」、D2024・D2033・Q-2401）: 例の人（週 20 時間・51 人以上・2 か月を超える・学生ではない）の値が欄に入っていて、
// judge.js の判定が面に語 1 つで出る。触った欄だけ「例」の印が消える。ブラウザが戻した入力がある時は、その値で出す。
// 画面の app.js を、DOM の代わりに何でも受ける替え玉の上で走らせて確かめる。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const J = require('../judge.js');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const yen = n => n.toLocaleString('ja-JP') + '円';

// 何を呼ばれても受ける要素。textContent・hidden・className などは書いた値を覚える
function makeEl() {
  const data = { textContent: '', hidden: false, className: '', style: {}, listeners: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } } };
  return new Proxy(function () {}, {
    get(t, p) {
      if (p in data) return data[p];
      if (p === 'addEventListener') return (type, fn) => { (data.listeners[type] = data.listeners[type] || []).push(fn); };
      if (p === 'fire') return type => (data.listeners[type] || []).forEach(fn => fn({ target: {}, preventDefault() {} }));
      if (p === 'appendChild') return c => { data.textContent += c.textContent; return c; };
      if (p === Symbol.toPrimitive) return () => '';
      return () => makeEl();
    },
    set(t, p, v) { data[p] = v; return true; },
  });
}

// index.html の form の欄（名前・id・既定）を写した替え玉。set(name, value) で欄を変える
function makeForm(restored) {
  const html = read('index.html');
  const attr = (t, k) => { const x = t.match(new RegExp(`\\b${k}="([^"]*)"`)); return x ? x[1] : ''; };
  const form = {}, listeners = {};
  for (const m of html.matchAll(/<input ([^>]*\bname="[^>]*)>/g)) form[attr(m[1], 'name')] = { name: attr(m[1], 'name'), id: attr(m[1], 'id'), value: attr(m[1], 'value') };
  for (const m of html.matchAll(/<select ([^>]*)>([\s\S]*?)<\/select>/g)) {
    const options = [...m[2].matchAll(/<option value="([^"]*)"( selected)?>([^<]*)</g)].map(o => ({ value: o[1], selected: !!o[2], text: o[3] }));
    form[attr(m[1], 'name')] = { name: attr(m[1], 'name'), id: attr(m[1], 'id'), options, value: (options.find(o => o.selected) || options[0]).value,
      get selectedIndex() { return options.findIndex(o => o.value === this.value); } };
  }
  (restored || []).forEach(([n, v]) => { form[n].value = v; });
  form.addEventListener = (t, fn) => { (listeners[t] = listeners[t] || []).push(fn); };
  form.set = (n, v) => { form[n].value = v; listeners.input.forEach(fn => fn({ target: form[n] })); };
  return form;
}

function openPage(restored, hash, draft) {
  const els = {};
  const form = makeForm(restored);
  const doc = {
    getElementById(id) { return id === 'check-form' ? form : (els[id] || (els[id] = makeEl())); },
    createElement() { return makeEl(); },
    createElementNS() { return makeEl(); },
    activeElement: null, documentElement: makeEl(), createTextNode: () => makeEl(),
  };
  const bar = { text: null };
  const stored = { 'seido-keisan_juminzei_draft': draft };
  const localStorage = { getItem: k => (stored[k] === undefined ? null : stored[k]), setItem() { throw new Error('書かない'); } };
  const sb = { document: doc, location: { hash: hash || '' }, localStorage, console, setTimeout: () => 0, addEventListener() {} };
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(read('judge.js'), sb, { filename: 'judge.js' });
  sb.YorozuScreen = { fixedBar() { return { set(t) { bar.text = t; } }; }, detailsSummary() {} };
  const marks = {};
  sb.ScreenV3 = { others: require('../screen-v3.js').others, word(id, t) { doc.getElementById(id).textContent = t; }, example(id, on) { marks[id] = on; } };
  let used = 0;
  sb.yzUsed = () => { used++; };
  vm.runInContext(read('app.js'), sb, { filename: 'app.js' });
  return { $: id => doc.getElementById(id), form, bar, marks, used: () => used };
}

const EX = { weeklyHours: '20', fullTimeHours: '40', daysThreeQuarter: 'no', overTwoMonths: 'yes', student: 'none', employer: '51+', monthlyWage: '' };
const face = p => p.$('r-cond').textContent + '|' + p.$('r-lead').textContent + '|' + p.$('r-big').textContent;
const next = p => (p.$('next').hidden ? null : ['next-pre', 'next-yen', 'next-post'].map(id => p.$(id).textContent).join(''));
const LEAD = '|この働き方の社会保険は|';

test('開いた時: 例の人の判定が面に語 1 つで出て、2 つの欄に「例」が付く。保険料の 1 文は出ない', () => {
  const p = openPage();
  assert.equal(J.judge(EX, todayIso()).status, 'covered');
  assert.equal(face(p), '例:\u00a0週20時間・51人以上・2か月を超える・学生ではない' + LEAD + '加入の対象');
  assert.deepEqual(p.marks, { 'weekly-hours': true, employer: true });
  assert.equal(next(p), null);
  assert.equal(p.$('premium-wrap').hidden, true);
  assert.equal(p.$('result-title').hidden, true, '面の語と同じ見出しは出さない');
  assert.equal(p.bar.text, '社会保険 加入の対象');
  assert.equal(p.used(), 0, '例は使われた回数に数えない');
});

test('1 つ答えると、その欄の印だけ消える。時間を空にすると判定は出ない', () => {
  const p = openPage();
  p.form.set('weeklyHours', '19.5');
  assert.equal(face(p), '一部は例:\u00a0週19.5時間・51人以上・2か月を超える・学生ではない' + LEAD + '対象外');
  assert.deepEqual(p.marks, { 'weekly-hours': false, employer: true });
  assert.equal(p.used(), 1);
  p.form.set('employer', '51+');
  assert.deepEqual(p.marks, { 'weekly-hours': false, employer: false });
  p.form.set('weeklyHours', '');
  assert.equal(face(p), '|週の労働時間を入れると判定します|—');
  assert.deepEqual([p.$('result').hidden, p.bar.text], [true, '']);
});

test('月の給与を入れると、保険料の 1 文と内訳が出る。対象外の人には出ない', () => {
  const p = openPage();
  p.form.set('monthlyWage', '110000');
  const pr = J.estimatePremium('110000');
  // GENTEN の手で確かめた値（本人負担 月 約 15,636 円）
  assert.equal(pr.total, 15636);
  assert.equal(next(p), '保険料の目安は、月 15,636円（本人負担）。');
  assert.ok(p.$('r-cond').textContent.endsWith('・学生ではない・月の給与11万円'));
  assert.deepEqual(['p-pension', 'p-health', 'p-kosodate', 'p-total'].map(id => p.$(id).textContent), [yen(pr.pension), yen(pr.health), yen(pr.kosodate), '約 ' + yen(pr.total)]);
  assert.equal(p.$('premium-wrap').hidden, false);
  p.form.set('weeklyHours', '10');
  assert.deepEqual([next(p), p.$('premium-wrap').hidden], [null, true]);
});

test('面の語は judge.js の status の 3 つだけ。「わからない」と個人経営は「決まらない」で、確かめる事を理由の上に出す', () => {
  const p = openPage();
  for (const [k, v, word, title] of [['employer', 'unknown', '決まらない', '会社の規模しだいで対象になります'], ['employer', 'sole', '決まらない', '勤務先への確認が必要です'], ['employer', 'public', '加入の対象', null], ['student', 'daytime', '対象外', null], ['overTwoMonths', 'no', '対象外', '加入の対象外の可能性が高いです']]) {
    p.form.set(k, v);
    assert.equal(p.$('r-big').textContent, word, v);
    assert.equal(p.$('r-detail').hidden ? null : p.$('r-detail').textContent, { unknown: '厚生年金に入っている人が51人以上なら、加入の対象。', sole: '業種と人数を勤務先に確かめると、決まります。' }[v] || null, v);
    assert.equal(p.$('result-title').hidden ? null : p.$('result-title').textContent, title, v);
  }
  const q = openPage([['weeklyHours', '22'], ['employer', '1-10']]);
  assert.deepEqual([q.$('r-big').textContent, next(q), q.$('result-title').hidden], ['対象外', '2035年10月から対象。', true], 'いつから対象かは次の 1 文');
});

test('開いた時に欄の値が残っている（ブラウザが戻した）時は、その値で出す', () => {
  const p = openPage([['weeklyHours', '25'], ['employer', '1-10']]);
  assert.deepEqual(p.marks, { 'weekly-hours': false, employer: false });
  assert.ok(face(p).startsWith('週25時間・10人以下・'));
});

// 住民税の計算の「この給与で社会保険に入るか」から（yorozu-plans Q-2321）
const DRAFT = JSON.stringify({ income: 1200000 });
test('住民税から来ると、開いた時点で、その給与（年 ÷ 12）の保険料が出る。答えても給与は残る', () => {
  const p = openPage([], '#juminzei', DRAFT);
  const line = '保険料の目安は、月 ' + yen(J.estimatePremium('100000').total) + '（本人負担）。';
  assert.equal(p.form.monthlyWage.value, '100000');
  assert.equal(face(p), '例:\u00a0週20時間・51人以上・2か月を超える・学生ではない・月の給与10万円' + LEAD + '加入の対象');
  assert.equal(next(p), line);
  p.form.set('weeklyHours', '25');
  p.form.set('employer', '51+');
  assert.equal(next(p), line);
});

test('欄に自分の給与が在る時は書き換えない。印が無い・保存が無い・壊れている時はふつうの例で開く', () => {
  assert.equal(openPage([['monthlyWage', '90000']], '#juminzei', DRAFT).form.monthlyWage.value, '90000');
  [['', DRAFT], ['#juminzei', undefined], ['#juminzei', '{'], ['#juminzei', 'null'], ['#juminzei', '{"income":"x"}'], ['#juminzei', '{"income":0}']].forEach(([hash, draft]) => {
    const p = openPage([], hash, draft);
    assert.deepEqual([p.form.monthlyWage.value, next(p)], ['', null]);
  });
});

test('index.html: v3 の骨組み。面と必須の欄は 1 つの section の直の子、大きい字は 1 つ、理由は面の外。入力の名前と値', () => {
  const html = read('index.html');
  assert.ok(html.includes('<html lang="ja" data-field="jumin">'));
  const css = ['./style.css', './skin-v3.css', './check.css'].map(f => html.indexOf(`href="${f}"`));
  assert.ok(css[0] > 0 && css[0] < css[1] && css[1] < css[2]);
  const first = html.match(/<section class="v3-first"[\s\S]*?<\/section>/)[0];
  assert.match(first, /<\/h1>\s*<div class="v3-out"[\s\S]*<\/div><\/div>\s*<\/div>\s*<fieldset class="v3-in"/);
  assert.equal(first.match(/class="v3-num"/g).length, 1);
  assert.ok(!first.includes('result-reasons'));
  assert.deepEqual([...html.matchAll(/<(?:input|select) [^>]*\bname="([^"]+)"/g)].map(m => m[1]), ['weeklyHours', 'employer', 'overTwoMonths', 'student', 'fullTimeHours', 'daysThreeQuarter', 'monthlyWage']);
  const values = n => [...html.match(new RegExp(`<select [^>]*name="${n}"[^>]*>([\\s\\S]*?)</select>`))[1].matchAll(/value="([^"]*)"/g)].map(m => m[1]);
  assert.deepEqual(values('employer'), ['51+', '36-50', '21-35', '11-20', '1-10', 'public', 'sole', 'unknown']);
  assert.deepEqual([values('overTwoMonths'), values('student'), values('daysThreeQuarter')], [['yes', 'no'], ['none', 'daytime', 'other'], ['yes', 'no', 'unknown']]);
  assert.doesNotMatch(html, /→\s*<a |<a [^>]*>[^<]*→|▸/);
});

function todayIso() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

test('条件の行の「・ほか N 項目」: 正社員の時間・出勤日数で判定が変わる時に数える（D2119）', () => {
  const cond = (o) => openPage(Object.entries(Object.assign({}, EX, o))).$('r-cond').textContent;
  assert.doesNotMatch(cond({}), /ほか/);
  assert.doesNotMatch(cond({ weeklyHours: '30' }), /ほか/);
  assert.doesNotMatch(cond({ weeklyHours: '10', fullTimeHours: '38' }), /ほか/, '変えても判定が同じ');
  // 学生で週 30 時間: 4 分の 3 の決まりだけで決まるので、日数で判定が替わる
  assert.match(cond({ weeklyHours: '30', student: 'daytime', daysThreeQuarter: 'yes' }), /・ほか\u00a01\u00a0項目$/);
  assert.match(cond({ weeklyHours: '28', student: 'daytime', fullTimeHours: '36', daysThreeQuarter: 'yes' }), /・ほか\u00a02\u00a0項目$/);
});
