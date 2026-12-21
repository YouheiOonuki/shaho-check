'use strict';
// 開いた時の例（yorozu-plans Q-2194）: 入力が何も無い間は、例の人（週 22 時間・51 人以上・月の給与 11 万円）の答えを
// judge.js に渡した判定と保険料を出し、結果の見出しの上に「例: 〜の場合」の 1 行、固定バーに「例 」付きの判定を出す。
// 1 つでも答えたら例は消え、空に戻しても戻らない。ブラウザが戻した入力がある時も出さない。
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
      if (p === Symbol.toPrimitive) return () => '';
      return () => makeEl();
    },
    set(t, p, v) { data[p] = v; return true; },
  });
}

// index.html の form の欄（名前・型・既定）を写した替え玉。set(name, value) で欄を変える
function makeForm(restored) {
  const html = read('index.html');
  const fields = [...html.matchAll(/<input ([^>]*)>/g)].map(m => {
    const a = k => { const x = m[1].match(new RegExp(`\\b${k}="([^"]*)"`)); return x ? x[1] : null; };
    const type = a('type'), checked = /\bchecked\b/.test(m[1]), value = a('value') || '';
    return { name: a('name'), type, value, defaultValue: value, checked, defaultChecked: checked, listeners: {},
      addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); } };
  }).filter(f => f.name);
  const listeners = {};
  const form = {
    elements: fields,
    querySelector(sel) {
      const m = sel.match(/name="([^"]+)"\]:checked/);
      return fields.find(f => f.name === m[1] && f.checked) || null;
    },
    addEventListener(t, fn) { (listeners[t] = listeners[t] || []).push(fn); },
    set(name, value) {
      const fs2 = fields.filter(f => f.name === name);
      if (fs2[0].type === 'radio') fs2.forEach(f => { f.checked = f.value === value; });
      else fs2[0].value = value;
      const ev = fs2[0].name === 'monthlyWage' ? fs2[0].listeners : listeners;
      (ev.input || []).forEach(fn => fn({ target: fs2[0] }));
    },
  };
  fields.forEach(f => { if (f.type !== 'radio') form[f.name] = f; });
  (restored || []).forEach(([n, v]) => {
    const fs2 = fields.filter(f => f.name === n);
    if (fs2[0].type === 'radio') fs2.forEach(f => { f.checked = f.value === v; }); else fs2[0].value = v;
  });
  return form;
}

function openPage(restored) {
  const els = {};
  const form = makeForm(restored);
  const doc = {
    getElementById(id) { return id === 'check-form' ? form : (els[id] || (els[id] = makeEl())); },
    createElement() { return makeEl(); },
    createElementNS() { return makeEl(); },
    activeElement: null,
  };
  const bar = { text: null };
  const sb = { document: doc, console, setTimeout: () => 0, addEventListener() {} };
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(read('judge.js'), sb, { filename: 'judge.js' });
  sb.YorozuScreen = { fixedBar() { return { set(t) { bar.text = t; } }; }, detailsSummary() {} };
  let used = 0;
  sb.yzUsed = () => { used++; };
  vm.runInContext(read('app.js'), sb, { filename: 'app.js' });
  return { $: id => doc.getElementById(id), form, bar, used: () => used };
}

const EX = { weeklyHours: '22', fullTimeHours: '40', daysThreeQuarter: 'no', overTwoMonths: 'yes', student: 'none', employer: '51+', monthlyWage: '110000' };

test('開いた時: 例の人の判定と保険料が judge.js の答えのまま出て、例の 1 行とバーの「例」が付く', () => {
  const p = openPage();
  const r = J.judge(EX, todayIso());
  const pr = J.estimatePremium(EX.monthlyWage);
  // GENTEN の手で確かめた値（加入の対象・本人負担 月 約 15,636 円）
  assert.equal(r.title, '加入の対象です');
  assert.equal(pr.total, 15636);
  assert.equal(p.$('result-title').textContent, r.title);
  assert.equal(p.$('result-body').hidden, false);
  assert.equal(p.$('premium-wrap').hidden, false);
  assert.equal(p.$('p-pension').textContent, yen(pr.pension));
  assert.equal(p.$('p-health').textContent, yen(pr.health));
  assert.equal(p.$('p-kosodate').textContent, yen(pr.kosodate));
  assert.equal(p.$('p-total').textContent, '約 ' + yen(pr.total));
  assert.equal(p.$('r-example').hidden, false);
  assert.equal(p.$('r-example').textContent, '例: 週 22 時間・勤め先 51 人以上・月の給与 11 万円の場合');
  assert.equal(p.bar.text, '例 ' + r.title);
  assert.equal(p.used(), 0, '例は使われた回数に数えない');
});

test('1 つ答えると例は消え、必須がそろうまで「—」。空に戻しても例は戻らない', () => {
  const p = openPage();
  p.form.set('weeklyHours', '30');
  assert.equal(p.$('r-example').hidden, true);
  assert.equal(p.$('r-example').textContent, '');
  assert.equal(p.$('result-title').textContent, '—');
  assert.equal(p.$('result-body').hidden, true);
  assert.equal(p.bar.text, '');
  p.form.set('weeklyHours', '');
  assert.equal(p.$('r-example').hidden, true);
  assert.equal(p.$('result-title').textContent, '—');
});

test('既定のある問い（学生か）だけを変えても、例は消える', () => {
  const p = openPage();
  p.form.set('student', 'daytime');
  assert.equal(p.$('r-example').hidden, true);
  assert.equal(p.$('result-title').textContent, '—');
});

test('月の給与（form の外の欄）だけを入れても、例は消える', () => {
  const p = openPage();
  p.form.set('monthlyWage', '90000');
  assert.equal(p.$('r-example').hidden, true);
  assert.equal(p.$('result-title').textContent, '—');
});

test('答えると、例でなく入れた値の判定になる（36〜50 人）', () => {
  const p = openPage();
  p.form.set('weeklyHours', '22');
  p.form.set('employer', '36-50');
  const r = J.judge({ ...EX, employer: '36-50', monthlyWage: '' }, todayIso());
  assert.equal(p.$('result-title').textContent, r.title);
  assert.equal(p.bar.text, r.title);
  assert.equal(p.$('r-example').hidden, true);
  assert.equal(p.$('premium-wrap').hidden, true);
  assert.equal(p.used(), 1);
});

test('開いた時に欄の値が残っている（ブラウザが戻した）時は、例を出さずその値で出す', () => {
  const p = openPage([['weeklyHours', '25'], ['employer', '1-10']]);
  const r = J.judge({ ...EX, weeklyHours: '25', employer: '1-10', monthlyWage: '' }, todayIso());
  assert.equal(p.$('r-example').hidden, true);
  assert.equal(p.$('result-title').textContent, r.title);
  assert.equal(p.bar.text, r.title);
});

test('index.html: 例の 1 行の入れ物は判定の見出しの直前、バーは見出しの下で場所を取る', () => {
  const html = read('index.html');
  assert.match(html, /<p class="example-line" id="r-example" hidden><\/p>\s*<p id="result-title" class="result-title">—<\/p>/);
  assert.ok(html.indexOf('id="fixbar"') > html.indexOf('</header>'), 'バーは header の後');
  assert.match(html, /<div class="fixed-bar fixbar-inflow" id="fixbar"/);
  const css = read('style.css');
  assert.match(css, /\.fixed-bar\.fixbar-inflow \{ position: sticky; \}/);
  assert.match(css, /\.fixed-bar\.fixbar-inflow\[hidden\] \{ display: block !important; visibility: hidden; \}/);
});

function todayIso() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
