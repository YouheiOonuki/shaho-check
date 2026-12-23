// ===========================
// 画面の制御：入力が変わるたびに判定して結果を表示する（ボタン不要）
// 入力内容は保存も送信もしない。開いた時は、例の人の値が欄に入っていて判定が出ている（yorozu-plans SCREEN 1.1「v3 の頁」）
// ===========================
(function () {
  'use strict';

  var form = document.getElementById('check-form');
  var el = {
    result: document.getElementById('result'),
    title: document.getElementById('result-title'),
    reasons: document.getElementById('result-reasons'),
    notesWrap: document.getElementById('result-notes-wrap'),
    notes: document.getElementById('result-notes'),
    premiumWrap: document.getElementById('premium-wrap'),
    pension: document.getElementById('p-pension'),
    health: document.getElementById('p-health'),
    kosodate: document.getElementById('p-kosodate'),
    total: document.getElementById('p-total'),
    grade: document.getElementById('p-grade'),
  };

  // 今日の日付（端末の日付。YYYY-MM-DD）
  function todayIso() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function fillList(ul, items) {
    ul.textContent = '';
    items.forEach(function (t) {
      var li = document.createElement('li');
      // 日付・月数の途中で折らない
      t.split(/(\d+年\d+月(?:\d+日)?|\d+か月(?:以内)?|\d+時間(?:以上|未満)?)/).forEach(function (x, i) {
        if (!x) return;
        if (i % 2) { var s = document.createElement('span'); s.className = 'nb'; s.textContent = x; li.appendChild(s); }
        else li.appendChild(document.createTextNode(x));
      });
      ul.appendChild(li);
    });
  }

  function yen(n) { return n.toLocaleString('ja-JP') + '円'; }
  // 1万円単位の額は「10万円」
  function man(n) { return n >= 10000 && n % 1000 === 0 ? (n / 10000).toLocaleString('ja-JP') + '万円' : yen(n); }
  function pick(select) { return select.options[select.selectedIndex].text; }

  // --- 開いた時の例（D2024）: 週 20 時間・51 人以上（2 か月を超える・学生ではないは欄の既定）。ex は人が触っていない例の欄。画面に印を出す ---
  var V3 = window.ScreenV3;
  var EXAMPLE = { weeklyHours: '20', employer: '51+' };
  var ex = {};
  // 欄に例と違う値が在れば（ブラウザが戻る時に入力を戻した場合）、人の値
  function markExamples() {
    Object.keys(EXAMPLE).forEach(function (k) { ex[k] = ex[k] !== false && form[k].value === EXAMPLE[k]; });
  }
  if (form.weeklyHours.value === '') form.weeklyHours.value = EXAMPLE.weeklyHours;
  markExamples();
  // 住民税の計算（seido-keisan の juminzei）の「この給与で社会保険に入るか」から来た時（#juminzei。yorozu-plans Q-2321）:
  // 端末に保存されている住民税の画面の入力から給与（年）を読み、12 で割って月の給与の欄に入れる。読むだけで、書き換えない。欄に値が在れば触らない。
  var relayWage = (function () {
    if (location.hash !== '#juminzei' || form.monthlyWage.value !== '') return '';
    try {
      var w = Math.floor(Number(JSON.parse(localStorage.getItem('seido-keisan_juminzei_draft')).income) / 12);
      return w > 0 && isFinite(w) ? String(w) : '';
    } catch (e) { return ''; }   // 保存が無い・読めない環境では、ふつうに開く
  })();
  if (relayWage) {
    form.monthlyWage.value = relayWage;
    document.getElementById('opt-wage').open = true;
  }
  // 上端に貼り付く 1 行（screen.js。yorozu-plans の SCREEN.md 1.1「v3 の頁」）: 判定が出て、面の語の上端が画面の外に出たら、判定の語を出す
  var bar = window.YorozuScreen.fixedBar({ bar: 'fixbar', watch: 'r-lead', jump: 'result-card', text: 'fixbar-text' });

  // --- 結果の下の年表: 規模の条件が下がる階段と、勤務先が対象に入る節目の印（段・節目・印は ShahoJudge.sizeTimeline） ---
  var SVGNS = 'http://www.w3.org/2000/svg';
  var W = 520, L = 110, R = 14, TOP = 22, GAP = 38, AXIS = 196, HGT = 252;
  function months(iso) { var p = iso.split('-'); return Number(p[0]) * 12 + Number(p[1]) - 1; }
  function renderTimeline(t, label) {
    var box = document.getElementById('nenpyo');
    box.textContent = '';
    var steps = t.steps, x0 = months(steps[0].from);
    var x1 = months(steps[steps.length - 1].from) + 6;   // 最後の段（すべて）を短く見せる分
    function sx(iso) { return L + (months(iso) - x0) / (x1 - x0) * (W - L - R); }
    function sy(i) { return TOP + i * GAP; }
    var svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + HGT);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', label);
    function el(name, attrs, text) {
      var e = document.createElementNS(SVGNS, name);
      Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
      if (text !== undefined) e.textContent = text;
      svg.appendChild(e); return e;
    }
    var mi = -1;
    steps.forEach(function (s, i) { if (t.mark && s.from <= t.mark) mi = i; });
    if (t.mark) el('rect', { class: 'nenpyo-fill', x: sx(t.mark).toFixed(1), y: TOP - 14, width: (W - R - sx(t.mark)).toFixed(1), height: AXIS - TOP + 14 });
    el('line', { class: 'nenpyo-axis', x1: L, y1: AXIS, x2: W - R, y2: AXIS });
    // 段の名前（左の列）と、節目の縦の目盛り・年月（過ぎた節目は実線、これからは破線）
    var d = '';
    steps.forEach(function (s, i) {
      el('text', { class: 'nenpyo-num', x: L - 12, y: sy(i) + 7, 'text-anchor': 'end' }, s.min === null ? 'すべて' : s.min + '人以上');
      var x = sx(s.from).toFixed(1);
      d += (i === 0 ? 'M' + x + ' ' + sy(0) : ' H' + x + ' V' + sy(i));
      if (i === 0) return;
      el('line', { class: 'nenpyo-tick' + (s.passed ? ' passed' : ''), x1: x, y1: TOP - 14, x2: x, y2: AXIS + 8 });
      var ym = window.ShahoJudge.formatYm(s.from).split('年');
      var tx = el('text', { class: 'nenpyo-ym', x: x, y: AXIS + 30, 'text-anchor': 'middle' });
      var a = document.createElementNS(SVGNS, 'tspan'); a.setAttribute('x', x); a.textContent = ym[0]; tx.appendChild(a);
      var b = document.createElementNS(SVGNS, 'tspan'); b.setAttribute('x', x); b.setAttribute('dy', '22'); b.textContent = ym[1]; tx.appendChild(b);
    });
    el('path', { class: 'nenpyo-line', d: d + ' H' + (W - R) });
    if (t.mark) el('circle', { class: 'nenpyo-dot', cx: sx(t.mark).toFixed(1), cy: sy(mi), r: 10 });
    box.appendChild(svg);
  }

  // --- 週の労働時間の欄の下の、週の労働時間の線（Q-526）: 横は 0 から正社員の時間まで。境目は 20 時間と正社員の 4 分の 3（ShahoJudge.hoursLines）。
  // 印を引く・← → で欄の値を書き換え、欄の input の道（update）で結果を出し直す。判定は結果の所だけが言う（帯に字も色も付けない）
  var HL = { W: 520, L: 40, R: 40, Y20: 24, Y34: 52, TRACK: 88, YEND: 128, H: 140 };
  var hl = (function () {
    var box = document.getElementById('hours-line');
    var J = window.ShahoJudge;
    var field = form.weeklyHours;
    var svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + HL.W + ' ' + HL.H);
    function mk(parent, name, attrs) {
      var e = document.createElementNS(SVGNS, name);
      Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
      parent.appendChild(e); return e;
    }
    mk(svg, 'line', { class: 'hl-track', x1: HL.L, y1: HL.TRACK, x2: HL.W - HL.R, y2: HL.TRACK });
    var line20 = mk(svg, 'line', { class: 'hl-edge', y1: HL.Y20 + 8, y2: HL.TRACK + 14 });
    var line34 = mk(svg, 'line', { class: 'hl-edge', y1: HL.Y34 + 8, y2: HL.TRACK + 14 });
    var t20 = mk(svg, 'text', { class: 'hl-num', y: HL.Y20, 'text-anchor': 'middle' });
    var t34 = mk(svg, 'text', { class: 'hl-num', y: HL.Y34, 'text-anchor': 'middle' });
    var t0 = mk(svg, 'text', { class: 'hl-num', x: HL.L, y: HL.YEND, 'text-anchor': 'middle' });
    var tMax = mk(svg, 'text', { class: 'hl-num', y: HL.YEND, 'text-anchor': 'middle' });
    t0.textContent = '0';
    var mark = mk(svg, 'g', { class: 'hl-mark', tabindex: '0', role: 'slider', 'aria-label': '契約上の週の労働時間', 'aria-valuemin': '0' });
    var hit = mk(mark, 'rect', { class: 'hl-hit' });
    var dot = mk(mark, 'circle', { class: 'hl-dot', r: 12, cy: HL.TRACK });
    box.appendChild(svg);

    var active = false, dragging = false, frozenMax = null;
    function num(n) { return String(Number(n.toFixed(3))); }
    function curMax() { return frozenMax != null ? frozenMax : J.hoursLines(form.fullTimeHours.value).max; }
    function sx(h, max) { return HL.L + h / max * (HL.W - HL.L - HL.R); }
    function hoursAt(clientX) {
      var p = svg.createSVGPoint(); p.x = clientX; p.y = 0;
      var x = p.matrixTransform(svg.getScreenCTM().inverse()).x;
      var max = curMax(), step = J.HOURS_STEP;
      var h = Math.round((x - HL.L) / (HL.W - HL.L - HL.R) * max / step) * step;
      return Math.min(Math.floor(max / step) * step, Math.max(step, h));   // 0 は「入力してください」になるので、線の上の最小は 1 刻み
    }
    // 端に字が出ないように、字の中心を図の中に寄せる
    function placeText(t, x, left) {
      var w = 0;
      try { w = t.getComputedTextLength(); } catch (e) { w = 0; }
      var half = w / 2;
      t.setAttribute('x', Math.min(HL.W - half, Math.max(half, x, left ? left + half : 0)).toFixed(1));
    }
    function setHours(h) {
      if (field.value !== '' && Number(field.value) === h) return;
      field.value = num(h);
      field.dispatchEvent(new Event('input', { bubbles: true }));   // 欄に打ったときと同じ道（form の input → update）
    }
    function render() {
      var lines = J.hoursLines(form.fullTimeHours.value);
      var max = curMax();
      tMax.textContent = num(max) + '時間';
      var x20 = sx(lines.min, max), x34 = sx(lines.threeQuarter, max);
      var show20 = lines.min <= max;
      [line20, t20].forEach(function (e) { e.style.display = show20 ? '' : 'none'; });
      line20.setAttribute('x1', x20.toFixed(1)); line20.setAttribute('x2', x20.toFixed(1));
      line34.setAttribute('x1', x34.toFixed(1)); line34.setAttribute('x2', x34.toFixed(1));
      t20.textContent = num(lines.min) + '時間';
      t34.textContent = num(lines.threeQuarter) + '時間（4分の3）';
      placeText(t20, x20); placeText(t34, x34, show20 && x34 > x20 ? x20 + 12 : 0);   // 20 時間の線に字が触れない
       placeText(tMax, HL.W - HL.R);
      var v = field.value === '' ? NaN : Number(field.value);
      var has = v > 0;
      mark.style.display = has ? '' : 'none';
      svg.classList.toggle('hl-empty', !has);
      if (!has) return;
      var cx = sx(Math.min(v, max), max);   // 正社員の時間を超える値は右の端に
      // 当たりは画面の上で 44px 以上（図の縮みに合わせて viewBox の単位を広げる）
      var scale = svg.getBoundingClientRect().width / HL.W || 1;
      var s = Math.max(48, 48 / scale);
      hit.setAttribute('x', (cx - s / 2).toFixed(1)); hit.setAttribute('y', (HL.TRACK - s / 2).toFixed(1));
      hit.setAttribute('width', s.toFixed(1)); hit.setAttribute('height', s.toFixed(1));
      dot.setAttribute('cx', cx.toFixed(1));
      mark.setAttribute('aria-valuemax', num(max));
      mark.setAttribute('aria-valuenow', num(v));
      mark.setAttribute('aria-valuetext', num(v) + '時間');
    }
    function start() { if (!active) { active = true; frozenMax = curMax(); } }
    function stop() { if (active && !dragging && document.activeElement !== mark) { active = false; frozenMax = null; render(); } }

    mark.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      start(); dragging = true;
      try { mark.setPointerCapture(e.pointerId); } catch (err) { /* 取れなくても動く */ }
      try { mark.focus({ preventScroll: true }); } catch (err) { mark.focus(); }
    });
    mark.addEventListener('pointermove', function (e) { if (dragging) setHours(hoursAt(e.clientX)); });
    function release() { if (!dragging) return; dragging = false; stop(); }
    mark.addEventListener('pointerup', release);
    mark.addEventListener('pointercancel', release);
    mark.addEventListener('focus', start);
    mark.addEventListener('blur', function () { dragging = false; stop(); });
    mark.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      var max = curMax(), step = e.shiftKey ? J.HOURS_BIG_STEP : J.HOURS_STEP;
      var cur = Math.min(Number(field.value), max);   // 欄が正社員の時間を超えていれば、正社員の時間から
      var next = cur + (e.key === 'ArrowRight' ? step : -step);
      next = Math.min(Math.floor(max / J.HOURS_STEP) * J.HOURS_STEP, Math.max(J.HOURS_STEP, next));
      if (next !== cur) setHours(next);
    });
    // 欄が空のときは印を出さず、線の上を押した所の時間が入る
    svg.addEventListener('click', function (e) {
      if (field.value !== '') return;
      setHours(hoursAt(e.clientX));
    });
    window.addEventListener('resize', render);
    return { render: render };
  })();

  function show(lead, word, bartext) {
    document.getElementById('r-lead').textContent = lead;
    V3.word('r-big', word);
    bar.set(bartext);
  }
  var WORD = { covered: '加入の対象', not: '対象外', check: '決まらない' };
  function update() {
    hl.render();
    Object.keys(EXAMPLE).forEach(function (k) { V3.example(form[k].id, ex[k]); });
    var wage = form.monthlyWage.value;
    window.YorozuScreen.detailsSummary({ 'opt-wage': wage === '' ? '入力なし' : yen(Number(wage)) });
    var cond = document.getElementById('r-cond'), next = document.getElementById('next');
    var hours = form.weeklyHours.value;
    // 時間が空の間は判定を出さない
    if (!(Number(hours) > 0)) {
      cond.textContent = '';
      show('週の労働時間を入れると判定します', '—', '');
      next.hidden = true;
      document.getElementById('r-detail').hidden = true;
      el.result.hidden = true;
      el.premiumWrap.hidden = true;
      return;
    }

    var answers = {
      weeklyHours: hours,
      fullTimeHours: form.fullTimeHours.value,
      daysThreeQuarter: form.daysThreeQuarter.value,
      overTwoMonths: form.overTwoMonths.value,
      student: form.student.value,
      employer: form.employer.value,
      monthlyWage: wage,
    };
    var today = todayIso();
    var r = window.ShahoJudge.judge(answers, today);

    // 面: 使った条件・判定の語 1 つ・保険料（月の給与が入っている時だけ）
    var all = ex.weeklyHours && ex.employer, some = ex.weeklyHours || ex.employer;
    cond.textContent = (all ? '例:\u00a0' : some ? '一部は例:\u00a0' : '') + ['週' + Number(hours) + '時間',
      answers.employer === 'unknown' ? '人数はわからない' : pick(form.employer),
      answers.overTwoMonths === 'yes' ? '2か月を超える' : '2か月以内',
      pick(form.student)].concat(wage === '' ? [] : ['月の給与' + man(Number(wage))]).join('・') +
      V3.others(answers, { fullTimeHours: '40', daysThreeQuarter: 'no' }, [['fullTimeHours'], ['daysThreeQuarter']], function (a) { return window.ShahoJudge.judge(a, today).status; });
    show('この働き方の社会保険は', WORD[r.status], '社会保険 ' + WORD[r.status]);

    // 面の語で足りない時（何を確かめるか）だけ、判定の見出しを理由の上に出す
    el.title.textContent = r.title;
    el.title.hidden = r.status !== 'check' && r.title.indexOf('可能性') < 0;
    renderTimeline(window.ShahoJudge.sizeTimeline(answers, r, today), r.title);
    fillList(el.reasons, r.reasons);
    fillList(el.notes, r.notes);
    el.notesWrap.hidden = r.notes.length === 0;
    el.result.hidden = false;

    // 保険料の目安は「対象」または「確認が必要」のときだけ出す
    var p = window.ShahoJudge.estimatePremium(answers.monthlyWage);
    var on = !!p && r.status !== 'not';
    el.premiumWrap.hidden = !on;
    // 決まらない時: 何が分かれば決まるか（人数の線は judge.js の段）
    var ask = r.status !== 'check' ? [] : answers.employer === 'sole' ? ['業種と人数を勤務先に確かめると、', '決まります。'] : ['厚生年金に入っている人が', window.ShahoJudge.sizeThresholdAt(today) + '人以上なら、加入の対象。'];
    var detail = document.getElementById('r-detail');
    detail.textContent = ''; detail.hidden = !ask.length;
    ask.forEach(function (t) { var b = document.createElement('span'); b.className = 'ask'; b.textContent = t; detail.appendChild(b); });   // 狭い画面では句の間で折る
    // 次の 1 文: 保険料か、いまは対象外の人が対象になる年月
    var line = on ? ['保険料の目安は、', '月 ' + yen(p.total), '（本人負担）。'] : r.coveredFrom ? ['', window.ShahoJudge.formatYm(r.coveredFrom), 'から対象。'] : null;
    next.hidden = !line;
    ['next-pre', 'next-yen', 'next-post'].forEach(function (id, i) { document.getElementById(id).textContent = line ? line[i] : ''; });
    if (on) {
      el.pension.textContent = yen(p.pension);
      el.health.textContent = yen(p.health);
      el.kosodate.textContent = yen(p.kosodate);
      el.total.textContent = '約 ' + yen(p.total);
      el.grade.textContent = p.hyojunKenpo === p.hyojunPension
        ? yen(p.hyojunKenpo)
        : '健康保険 ' + yen(p.hyojunKenpo) + '・厚生年金 ' + yen(p.hyojunPension);
    }
    if (!all) window.yzUsed?.();
  }

  function onInput(e) { if (e.target.name in EXAMPLE) ex[e.target.name] = false; update(); }
  form.addEventListener('input', onInput);
  form.addEventListener('change', onInput);
  // ブラウザが戻る時に欄の値を戻したら、その値で出し直す
  window.addEventListener('pageshow', function () { markExamples(); update(); });
  // Enter キーでフォームが送信（ページ再読み込み）されないようにする
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  update();

  // 判定の根拠：確認日・出典・料率の時点を表示し、確認日から6か月（183日）たったら注意を出す
  var J = window.ShahoJudge;
  var c = J.CHECKED.split('-');
  var checked = document.getElementById('checked-date');
  checked.dateTime = J.CHECKED;
  checked.textContent = c[0] + '年' + Number(c[1]) + '月' + Number(c[2]) + '日';
  document.getElementById('rates-asof').textContent = J.RATES.asOf;
  var ul = document.getElementById('sources');
  J.SOURCES.forEach(function (src) {
    var li = document.createElement('li');
    var a = document.createElement('a');
    a.href = src.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    a.textContent = src.name;
    li.appendChild(a); ul.appendChild(li);
  });
  var pul = document.getElementById('premium-sources');
  J.PREMIUM_SOURCES.forEach(function (src) {
    var li = document.createElement('li');
    var a = document.createElement('a');
    a.href = src.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    a.textContent = src.name;
    li.appendChild(a); pul.appendChild(li);
  });
  document.getElementById('stale-warning').hidden = J.daysSinceChecked(todayIso()) < 183;
  document.documentElement.classList.remove('js-loading');
})();
