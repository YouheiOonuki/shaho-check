'use strict';
// 型 A: <main> の最初の段落は答えの文。今の最初の段落（「▶ …」のリンク）は字を変えずにその後ろ。
// 足した回: yorozu-plans D992・Q-1199
// title・description・h1 は変えない（このテストは見ない。字は行のまま）
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const firstP = html => {
  const main = html.slice(html.indexOf('<main'));
  return { main, text: main.match(/<p\b[^>]*>([\s\S]*?)<\/p>/)[1] };
};

const PAGES = [
  ["guide.html",
    "2026年10月から、パート・アルバイトが社会保険に加入する条件のうち「月額賃金8.8万円以上」（106万円の壁）がなくなりました。残る条件は、契約上の週の労働時間が20時間以上、2か月を超えて働く見込み、学生ではない、勤務先が一定の人数以上（いまは51人以上）です。会社の人数の条件は、2035年10月からなくなります。",
    "▶ 自分が対象か、質問に答えてチェックする"],
];

for (const [file, answer, link] of PAGES) {
  test(`型 A: ${file} の最初の段落は答えの文、リンクの段落はその後ろ`, () => {
    const { main, text } = firstP(read(file));
    assert.equal(text, answer);
    assert.ok(main.indexOf(link) > main.indexOf(answer));
    assert.equal(main.split(answer).length - 1, 1);
  });
}
