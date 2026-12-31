/* 운·명 공개 화면 — API 클라이언트 + 완전체 풀이 화면 (C안, 2026-12-29 · 지인 체험 완전체 2026-12-30)
 *
 * - 엔진·원고·말맛 DB 없음. 화면 조립과 API 호출만 한다.
 * - 공개 화면은 처음부터 v2(최신) 결과만 받는다 → 호출 대상은 POST /api/report/v21 (mode 'full', 완전체 리포트).
 *   2026-12-31: /api/report/full 과 같은 정규화 데이터 + 말맛 관문(x-mattam-gate 헤더)을 타는 V21 어댑터로 바꿈(응답에 v21 블록이 더 붙지만 이 화면은 안 씀).
 *   스테이징 Worker 게이트를 지인 체험용으로 연 상태(2026-12-30 대표 지시)이며, 문장은 전부 서버에서만 만든다.
 *   구세대 무료 체험·도구 API 는 부르지 않는다(구세대는 저장만, 2026-12-29 대표 지시).
 * - 응답(opening·sections 10칸·closingDrama·newYear2027·fengshui·bodyHeadToToe·career 등)을 어둡고 금빛 테마로 그린다.
 * - API 주소: 기본 같은 오리진 `/api/*` (onverion.com 연결 뒤 Pages+Worker 같은 오리진).
 *   `?api=same` → 같은 오리진 강제 · `?api=`는 허용 목록(STAGING_API·PROD_API)만 받는다(임의 주소 금지, 2026-12-30 보안 지적).
 * - Turnstile sitekey: 지금은 스테이징 전용 Cloudflare 공개 테스트 키(1x00000000000000000000AA).
 *   R3 공개 전환 때 prod sitekey(0x4AAAAAAHHK7CvPayC9itq8)로 교체한다.
 */
(function () {
  'use strict';

  var STAGING_API = 'https://onverion-api-staging.onverion-biz.workers.dev';
  var PROD_API = 'https://onverion-api.onverion.com'; // R3 공개 전환 뒤 운영 주소(허용 목록 고정)
  var TS_SITEKEY = '1x00000000000000000000AA'; // 스테이징 테스트 sitekey (R3에서 prod 키로 교체)
  var TS_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  var PREVIEW_PATH = '/api/preview'; // v2 무료 미리보기 (화면에서는 더 안 씀 · UM.preview 자리만 남김)
  var REPORT_PATH = '/api/report/v21'; // V21 어댑터 — /api/report/full 정규화 데이터 그대로 + 말맛 관문(2026-12-31)
  var REPORT_MODE = 'full';
  var PV_CSS = '' +
    '#ask.pv-mode{background:linear-gradient(180deg,#0d0c1000 0,#0d0c10d9 46px,#0d0c10f5 100%);text-shadow:none}' +
    '.fv{padding-top:6px;color:var(--ink);word-break:keep-all;overflow-wrap:break-word}' +
    '.fv p{margin:0 0 9px;line-height:1.8}' +
    '.fv-k{font-size:12px;letter-spacing:.22em;color:var(--brass);margin-bottom:6px}' +
    '.fv-hook{font-size:19px;line-height:1.6;font-weight:700;margin-bottom:10px}' +
    '.fv-lead{border-left:2px solid var(--brass);padding:2px 0 2px 12px;color:#f1ece6;font-size:16px;line-height:1.8;margin-bottom:4px}' +
    '.fv-sec{margin-top:30px;padding-top:22px;border-top:1px solid var(--line)}' +
    '.fv-h2{font-size:18px;line-height:1.4;margin:0 0 12px;color:var(--brass);font-weight:700}' +
    '.fv-h3{font-size:15px;line-height:1.5;margin:22px 0 8px;color:#e7c9a0;font-weight:700}' +
    '.fv-h4{font-size:15px;line-height:1.5;margin:0 0 6px;color:var(--ink);font-weight:700}' +
    '.fv-em{font-style:normal;font-size:12px;font-weight:400;color:var(--brass);letter-spacing:.06em}' +
    '.fv-rule{margin:0 0 16px}' +
    '.fv-rhook{font-weight:700;font-size:16px;line-height:1.7;margin-bottom:6px}' +
    '.fv-rbody{color:#ddd6cd}' +
    '.fv-kick{margin:8px 0 0;padding-left:10px;border-left:2px solid var(--brass);color:#f1ece6;font-size:15px;line-height:1.7}' +
    '.fv-label{font-size:12px;letter-spacing:.08em;color:var(--brass);margin-bottom:4px}' +
    '.fv-pack,.fv-card{padding:12px 12px 8px;border:1px solid var(--line);background:#0d0c1099;margin:0 0 10px}' +
    '.fv-box{padding:12px 12px 6px;border:1px solid var(--brass);background:#1d1310;margin:0 0 10px}' +
    '.fv-sum{color:#ddd6cd;font-size:15px}' +
    '.fv-txt{color:#ddd6cd}' +
    '.fv-note{font-size:13px;line-height:1.65;color:var(--soft)}' +
    '.fv-chips{display:flex;flex-wrap:wrap;gap:5px;margin:2px 0 8px}' +
    '.fv-chips span{border:1px solid var(--line);padding:2px 8px;font-size:13px;color:var(--soft)}' +
    '.fv-list{margin:0 0 8px;padding-left:18px}' +
    '.fv-list li{margin-bottom:4px;line-height:1.7}' +
    '.fv-warn li{color:#e8cfc2}' +
    '.fv-sub{margin:0 0 6px;font-size:14px;line-height:1.7}' +
    '.fv-pre{white-space:pre-wrap;font-size:13px;line-height:1.75;color:#ddd6cd}' +
    '.fv-months{display:grid;gap:2px;margin:4px 0 10px}' +
    '.fv-mrow{display:grid;grid-template-columns:40px 42px 1fr;gap:6px;align-items:baseline;font-size:14px;padding:4px 0;border-bottom:1px solid var(--line)}' +
    '.fv-mrow b{font-weight:700}.fv-mrow span{color:var(--soft)}.fv-mrow em{font-style:normal;color:#e7c9a0}' +
    '.fv-mrow small{grid-column:1/-1;font-size:12px;color:var(--soft);line-height:1.5}' +
    '.fv-close-p{font-size:16px;line-height:1.9;color:#f1ece6}' +
    '.fv-quote{margin-top:26px;padding:14px 14px 10px;border:1px solid var(--brass);background:#1d1310}' +
    '.pv-again{width:100%;min-height:52px;margin-top:4px}' +
    '.fv-again{margin-top:20px;font-size:16px}';
  var pvCssDone = false;
  function ensurePvCss() {
    if (pvCssDone) return;
    pvCssDone = true;
    var s = document.createElement('style');
    s.id = 'pvCss';
    s.textContent = PV_CSS;
    document.head.appendChild(s);
  }

  function $(id) { return document.getElementById(id); }

  function apiBase() {
    var q = '';
    try { q = new URLSearchParams(location.search).get('api') || ''; } catch (e) {}
    if (q === 'same') return '';
    if (q) {
      var c = q.replace(/\/+$/, '');
      if (c === STAGING_API || c === PROD_API) return c;
      return STAGING_API;
    }
    if (window.UM_API_BASE != null) return String(window.UM_API_BASE).replace(/\/+$/, '');
    if (/(^|\.)onverion\.com$/i.test(location.hostname)) return '';
    return /^https?:$/.test(location.protocol) ? STAGING_API : '';
  }

  /* ---------- API ---------- */
  function apiCall(method, path, body) {
    var url = apiBase() + path;
    var opt = { method: method, headers: { accept: 'application/json' }, cache: 'no-store', credentials: 'same-origin' };
    if (body !== undefined) {
      opt.headers['content-type'] = 'application/json';
      opt.body = JSON.stringify(body);
    }
    return fetch(url, opt).then(function (res) {
      var ra = res.headers.get('retry-after');
      return res.text().then(function (txt) {
        var j = null;
        try { j = txt ? JSON.parse(txt) : null; } catch (e) {}
        var err = j && j.error ? j.error : null;
        return {
          status: res.status,
          ok: !!(res.ok && j && j.ok === true),
          code: err && err.code ? String(err.code) : '',
          message: err && err.message ? String(err.message) : '',
          retryAfter: ra ? parseInt(ra, 10) || 0 : 0,
          data: j && j.ok === true ? j.data : null
        };
      });
    }).catch(function () {
      return { status: 0, ok: false, code: 'NETWORK', message: '', retryAfter: 0, data: null };
    });
  }

  function errText(r) {
    if (r.status === 0) return '서버에 연결하지 못했어요. 잠시 뒤에 다시 시도해 주세요.';
    switch (r.code) {
      case 'INVALID_INPUT': return r.message || '입력값을 확인해 주세요.';
      case 'TURNSTILE_FAILED': return '사람 확인에 실패했어요. 다시 시도해 주세요.';
      case 'RATE_LIMITED': return r.message || '잠시 뒤에 다시 시도해 주세요.';
      case 'NOT_OPEN': return '아직 결과를 열지 않았어요. 곧 열려요.';
      case 'NOT_IMPLEMENTED': return '아직 결과를 만들 준비 중이에요.';
      case 'NOT_CONFIGURED': return '지금은 볼 수 없어요. 잠시 뒤에 다시 시도해 주세요.';
      case 'INTERNAL': return '잠시 문제가 있었어요. 다시 시도해 주세요.';
      case 'PAYLOAD_TOO_LARGE': return '요청이 너무 커요.';
      case 'NOT_FOUND': return '없는 주소예요.';
      case 'METHOD_NOT_ALLOWED': return '요청을 확인해 주세요.';
      default: return r.message || '잠시 문제가 있었어요. 다시 시도해 주세요.';
    }
  }

  /* ---------- Turnstile (explicit render · 스테이징 테스트 키) ---------- */
  var ts = { script: null, widget: null, token: '', waiters: [], err: false };

  function loadTurnstile() {
    if (window.turnstile && window.turnstile.render) return Promise.resolve(window.turnstile);
    if (ts.script) return ts.script;
    ts.script = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = TS_SRC; s.async = true; s.defer = true;
      s.onload = function () {
        if (window.turnstile && window.turnstile.render) resolve(window.turnstile);
        else reject(new Error('turnstile'));
      };
      s.onerror = function () { reject(new Error('turnstile')); };
      document.head.appendChild(s);
    });
    return ts.script;
  }

  function flushTS() {
    var w = ts.waiters.splice(0);
    for (var i = 0; i < w.length; i++) w[i](ts.err ? '' : ts.token);
  }

  function ensureTurnstile() {
    var box = $('ts');
    if (!box || ts.widget !== null) return;
    loadTurnstile().then(function (T) {
      if (ts.widget !== null) return;
      try {
        ts.widget = T.render(box, {
          sitekey: TS_SITEKEY,
          action: 'report',
          language: 'ko',
          callback: function (t) { ts.token = t; ts.err = false; flushTS(); },
          'expired-callback': function () { ts.token = ''; },
          'error-callback': function () { ts.err = true; ts.token = ''; flushTS(); },
          'timeout-callback': function () { ts.err = true; ts.token = ''; flushTS(); }
        });
      } catch (e) { ts.err = true; flushTS(); }
    }).catch(function () { ts.err = true; flushTS(); });
  }

  function freshToken(timeoutMs) {
    ensureTurnstile();
    if (ts.token) return Promise.resolve(ts.token);
    if (ts.widget !== null && window.turnstile && window.turnstile.reset) {
      try { window.turnstile.reset(ts.widget); } catch (e) {}
    }
    return new Promise(function (resolve) {
      var done = false;
      var timer = setTimeout(function () { if (!done) { done = true; resolve(''); } }, timeoutMs || 8000);
      ts.waiters.push(function (t) { if (!done) { done = true; clearTimeout(timer); resolve(t || ''); } });
    });
  }

  /* ---------- 화면: 대문 → 첫 장면 → 입력 ---------- */
  var st = { who: 'my', topic: 'year', cal: 'solar', sex: '', love: '', job: '', timeNone: false, busy: false };

  // 후기 작성칸(한 벌)을 대문 게시판 ↔ 완전체 결과 맨 끝으로 옮겨 단다 — index.html 의 umReviewMount.
  function mountReview(place) {
    try { if (typeof window.umReviewMount === 'function') window.umReviewMount(place); } catch (e) {}
  }

  // 방문 카운트 — 탭(세션)당 1회만 POST /api/hit (숫자만 집계 · 개인정보 0).
  function countVisit() {
    try {
      if (sessionStorage.getItem('um_hit_v1')) return;
      sessionStorage.setItem('um_hit_v1', '1');
    } catch (e) {}
    try {
      fetch(apiBase() + '/api/hit', { method: 'POST', mode: 'cors', credentials: 'omit', cache: 'no-store', keepalive: true }).catch(function () {});
    } catch (e) {}
  }

  function setErr(msg) { var e = $('fErr'); if (e) e.textContent = msg || ''; }

  function stopVideos() {
    var vs = document.querySelectorAll('#scene video');
    for (var i = 0; i < vs.length; i++) { vs[i].classList.remove('on', 'plain', 'was'); try { vs[i].pause(); } catch (e) {} }
  }

  function showVideo(id, loop, onFail) {
    var vs = document.querySelectorAll('#scene video');
    for (var i = 0; i < vs.length; i++) {
      if (vs[i].id === id) { vs[i].classList.remove('was', 'plain'); vs[i].classList.add('on'); }
      else { vs[i].classList.remove('on', 'plain', 'was'); try { vs[i].pause(); } catch (e) {} }
    }
    var v = $(id);
    if (!v) { if (onFail) onFail(); return null; }
    if (loop) { v.loop = true; v.muted = true; }
    try { if (v.currentTime) v.currentTime = 0; } catch (e) {}
    var fail = function () { if (onFail) onFail(); };
    try {
      var p = v.play();
      if (p && p.catch) p.catch(function () {
        try { v.muted = true; var p2 = v.play(); if (p2 && p2.catch) p2.catch(fail); } catch (e) { fail(); }
      });
    } catch (e) { fail(); }
    return v;
  }

  function syncFront() {
    var entered = $('gate').classList.contains('go');
    var gbg = $('gbg'), cat = $('cat'), f = $('mainGate');
    if (gbg) gbg.hidden = entered;
    if (cat) cat.hidden = entered;
    if (f) f.style.display = entered ? 'none' : 'block';
    document.body.classList.toggle('um-front', !entered);
  }

  function toGate() {
    st.busy = false;
    if (ts.widget !== null && window.turnstile && window.turnstile.remove) { try { window.turnstile.remove(ts.widget); } catch (e) {} }
    ts.widget = null; ts.token = ''; ts.err = false;
    $('gate').classList.remove('go');
    $('scene').hidden = true;
    $('ask').hidden = true;
    $('ask').innerHTML = '';
    $('ask').classList.remove('pv-mode');
    $('ask').style.maxHeight = '';
    $('ask').style.overflowY = '';
    $('open').hidden = true;
    $('skip').hidden = true;
    $('back').hidden = true;
    $('say').innerHTML = '';
    stopVideos();
    syncFront();
    mountReview('front');
    var f = $('mainGate'); if (f) f.style.display = 'block';
  }

  function enter(who) {
    st.who = who === 'un' ? 'un' : 'my';
    st.busy = false;
    $('wrap').classList.toggle('un', st.who === 'un');
    $('gate').classList.add('go');
    syncFront();
    mountReview('home');
    var scene = $('scene'), ask = $('ask');
    scene.hidden = false; scene.className = 'intro';
    ask.hidden = true;
    $('say').innerHTML = '';
    $('mute').hidden = true;
    $('open').hidden = true;
    $('skip').hidden = false;
    $('back').hidden = false;
    var v = null, moved = false;
    function next() {
      if (moved) return; moved = true;
      if (v) { v.onended = null; try { v.pause(); } catch (e) {} }
      $('shade').onclick = null;
      $('skip').onclick = null;
      showForm();
    }
    v = showVideo(st.who === 'un' ? 'un' : 'my', false, next);
    if (v) { v.onended = next; v.addEventListener('error', next, { once: true }); }
    $('shade').onclick = next;
    $('skip').onclick = next;
    // 영상이 늦게 오거나 자동재생이 막히면 입력 화면으로 바로 넘어간다
    setTimeout(function () { if (!moved && (!v || v.paused || v.readyState < 2)) next(); }, 4000);
  }

  var SEX_LABELS = [['F', '여자'], ['M', '남자']];
  var TOPICS = [['year', '2027 신년운세'], ['re', '재회'], ['gu', '궁합'], ['money', '돈']];
  var LOVES = [['solo', '혼자'], ['some', '마음 가는 사람'], ['pair', '만나는 사람'], ['ex', '헤어진'], ['wed', '결혼']];
  var JOBS = [['biz', '사업·장사'], ['work', '직장인'], ['free', '프리랜서'], ['invest', '투자'], ['ready', '구직 중']];
  // 주제 → /api/report/v21 mode · context 매핑 (Phase 5에서 확정)
  var LOVE_STATUS = { solo: 'solo', some: 'some', pair: 'dating', ex: 'reunion', wed: 'married' };
  var JOB_STATUS = { biz: 'business', work: 'employed', free: 'unknown', invest: 'unknown', ready: 'seeking' };

  function optBtns(list, attr, cur) {
    return list.map(function (o) {
      return '<button type="button" class="opt" data-' + attr + '="' + o[0] + '" aria-pressed="' + (cur === o[0] ? 'true' : 'false') + '">' + o[1] + '</button>';
    }).join('');
  }

  function extraHtml() {
    if (st.topic === 'year') return '<p class="sub">지금 연애는?</p><div class="two">' + optBtns(LOVES, 'love', st.love) + '</div>';
    if (st.topic === 'money') return '<p class="sub">지금 일은?</p><div class="two">' + optBtns(JOBS, 'job', st.job) + '</div>';
    return '';
  }

  function showForm() {
    mountReview('home'); // #ask 를 새로 그리기 전에 후기 작성칸을 안전한 곳으로 치운다
    var scene = $('scene'), ask = $('ask');
    ask.classList.remove('pv-mode');
    scene.hidden = false; scene.className = 'asking';
    showVideo('stare', true);
    $('skip').hidden = true;
    $('mute').hidden = true;
    $('back').hidden = false;
    $('open').hidden = true;
    ask.hidden = false;
    ask.style.maxHeight = 'calc(100% - 56px)';
    ask.style.overflowY = 'auto';
    ask.style.webkitOverflowScrolling = 'touch';
    ask.innerHTML =
      '<p class="sub">태어난 날부터 볼게.</p>' +
      '<h1>어떤 걸 볼까?</h1>' +
      '<div class="two" id="fTopic">' + optBtns(TOPICS, 'topic', st.topic) + '</div>' +
      '<div class="row" style="margin-top:8px">' +
        '<button type="button" class="opt" style="flex:none" id="fCal" aria-label="양력 음력 윤달 바꾸기">' + (st.cal === 'solar' ? '양력' : st.cal === 'lunar' ? '음력' : '윤달') + '</button>' +
        '<input id="fBirth" inputmode="numeric" maxlength="10" placeholder="19950515" aria-label="생년월일 여덟 자리">' +
      '</div>' +
      '<div class="row" style="margin-top:8px">' +
        '<input id="fTime" inputmode="numeric" maxlength="5" placeholder="예) 1430" aria-label="태어난 시각 네 자리">' +
        '<button type="button" class="opt" style="flex:none" id="fTimeNone" aria-pressed="false">몰라</button>' +
      '</div>' +
      '<div class="two" id="fSex" style="margin-top:8px">' + optBtns(SEX_LABELS, 'sex', st.sex) + '</div>' +
      '<div id="fExtra" style="margin-top:8px">' + extraHtml() + '</div>' +
      '<div class="row" style="margin-top:8px"><input id="fName" maxlength="20" placeholder="이름이나 별명 (선택)" aria-label="이름이나 별명"></div>' +
      '<div class="row" style="margin-top:8px"><textarea id="fWorry" maxlength="200" placeholder="제일 걸리는 것 한 줄 (선택)" aria-label="제일 걸리는 것"></textarea></div>' +
      '<div class="row" style="margin-top:10px"><div id="ts"></div></div>' +
      '<div class="row" style="margin-top:10px"><button type="button" class="next" id="fGo" style="flex:1;min-height:52px">사주 보기</button></div>' +
      '<p class="err" id="fErr" role="alert"></p>' +
      '<div id="out" hidden></div>';
    bindForm();
    ensureTurnstile();
  }

  function bindForm() {
    var ask = $('ask');
    ask.onclick = function (e) {
      var b = e.target.closest ? e.target.closest('button') : null;
      if (!b) return;
      if (b.dataset.topic) { st.topic = b.dataset.topic; syncPressed('#fTopic', 'topic', st.topic); $('fExtra').innerHTML = extraHtml(); return; }
      if (b.id === 'fCal') {
        st.cal = st.cal === 'solar' ? 'lunar' : st.cal === 'lunar' ? 'leap' : 'solar';
        b.textContent = st.cal === 'solar' ? '양력' : st.cal === 'lunar' ? '음력' : '윤달';
        return;
      }
      if (b.id === 'fTimeNone') {
        st.timeNone = !st.timeNone;
        b.setAttribute('aria-pressed', st.timeNone ? 'true' : 'false');
        $('fTime').disabled = st.timeNone;
        return;
      }
      if (b.dataset.sex) { st.sex = b.dataset.sex; syncPressed('#fSex', 'sex', st.sex); return; }
      if (b.dataset.love) { st.love = b.dataset.love; syncPressed('#fExtra', 'love', st.love); return; }
      if (b.dataset.job) { st.job = b.dataset.job; syncPressed('#fExtra', 'job', st.job); return; }
      if (b.id === 'fGo') { submit(); return; }
      if (b.id === 'fAgain') { showForm(); return; }
    };
  }

  function syncPressed(sel, attr, cur) {
    var root = $(sel.replace('#', ''));
    if (!root) return;
    var bs = root.querySelectorAll('button[data-' + attr + ']');
    for (var i = 0; i < bs.length; i++) bs[i].setAttribute('aria-pressed', bs[i].dataset[attr] === cur ? 'true' : 'false');
  }

  function readInput() {
    var b = ($('fBirth').value || '').replace(/\D/g, '');
    if (b.length !== 8) return { err: '여덟 자리로 적어 줘. 1995년 5월 15일이면 19950515.' };
    var y = +b.slice(0, 4), m = +b.slice(4, 6), d = +b.slice(6, 8);
    if (y < 1900 || y > 2008) return { err: '태어난 해를 다시 봐 줘. (1900~2008)' };
    if (m < 1 || m > 12) return { err: '태어난 달을 다시 봐 줘.' };
    var dayMax = st.cal === 'solar' ? new Date(y, m, 0).getDate() : 30;
    if (d < 1 || d > dayMax) return { err: '없는 날짜야. 다시 적어 줘.' };
    var birth = { year: y, month: m, day: d, calendar: st.cal, gender: st.sex };
    if (!birth.gender) return { err: '여자·남자를 골라 줘.' };
    if (!st.timeNone) {
      var t = ($('fTime').value || '').replace(/\D/g, '');
      if (t.length === 3) t = '0' + t;
      if (t.length !== 0) {
        var hh = +t.slice(0, 2), mi = +t.slice(2);
        if (t.length !== 4 || hh > 23 || mi > 59) return { err: '네 자리로 적어 줘. 오후 2시 30분이면 1430.' };
        birth.hour = hh; birth.minute = mi;
      }
    }
    var name = ($('fName').value || '').trim();
    var worry = ($('fWorry').value || '').trim();
    if (name.length > 20) return { err: '이름은 20자까지 들어갈 수 있어요.' };
    if (worry.length > 200) return { err: '고민은 200자까지 들어갈 수 있어요.' };
    if (st.topic === 'year' && !st.love) return { err: '지금 연애를 골라 줘.' };
    if (st.topic === 'money' && !st.job) return { err: '지금 일을 골라 줘.' };

    // 지인 체험은 주제와 상관없이 mode 'full' — 주제는 아래 context(연애·일 상태)로만 반영한다.
    // (재회·궁합 주제는 상대 생일 입력칸이 없어 relation 모드를 쓸 수 없다.)
    var payload = {
      birth: birth,
      partner: null,
      mode: REPORT_MODE,
      context: {
        loveStatus: st.topic === 'year' ? (LOVE_STATUS[st.love] || 'unknown') : 'unknown',
        jobStatus: st.topic === 'money' ? (JOB_STATUS[st.job] || 'unknown') : 'unknown'
      },
      concern: worry,
      accessTime: null,
      entitlement: null, // Phase 5: 결제 후 서버가 발급한 이용권 토큰 자리
      turnstileToken: ''
    };
    return { payload: payload, name: name };
  }

  function submit() {
    if (st.busy) return;
    setErr('');
    var got = readInput();
    if (got.err) { setErr(got.err); return; }
    var go = $('fGo');
    st.busy = true; go.disabled = true; go.textContent = '보는 중…';
    freshToken(8000).then(function (token) {
      got.payload.turnstileToken = token || '';
      return apiCall('POST', REPORT_PATH, got.payload);
    }).then(function (r) {
      st.busy = false;
      if ($('fGo')) { $('fGo').disabled = false; $('fGo').textContent = '사주 보기'; }
      if (ts.widget !== null && window.turnstile && window.turnstile.reset) { ts.token = ''; try { window.turnstile.reset(ts.widget); } catch (e) {} }
      if (r.ok) { showResult(r.data); } else { setErr(errText(r)); }
    });
  }

  function esc(v) {
    return String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // 완전체 리포트(mode 'full') 그리기 — opening · cards → report.sections → closingDrama → newYear2027
  // → fengshui → bodyHeadToToe → career → relation → 나머지(loveOutlook·concernAnswer·temperamentPattern·salHighlight 등)
  // 문장은 전부 서버가 만든 것만 받아 esc() 로 이스케이프해 그린다. 계산·원고 없음.

  // 줄바꿈 하나를 문단 하나로 본다(빈 줄은 건너뜀).
  function paras(text, cls) {
    var out = '';
    var ls = String(text == null ? '' : text).split(/\n/);
    for (var i = 0; i < ls.length; i++) {
      var t = ls[i].replace(/\s+$/, '');
      if (!t.trim()) continue;
      out += '<p' + (cls ? ' class="' + cls + '"' : '') + '>' + esc(t) + '</p>';
    }
    return out;
  }

  function chips(arr) {
    if (!arr || !arr.length) return '';
    var out = '<div class="fv-chips">';
    for (var i = 0; i < arr.length; i++) out += '<span>' + esc(arr[i]) + '</span>';
    return out + '</div>';
  }

  function ruleHtml(r) {
    var o = '<div class="fv-rule">';
    if (r.hook) o += '<p class="fv-rhook">' + esc(r.hook) + '</p>';
    if (r.body) o += paras(r.body, 'fv-rbody');
    if (r.kicker) o += '<p class="fv-kick">' + esc(r.kicker) + '</p>';
    return o + '</div>';
  }

  function packHtml(p) {
    var o = '<div class="fv-pack">';
    if (p.label) o += '<p class="fv-label">' + esc(p.label) + '</p>';
    if (p.hook) o += '<p class="fv-rhook">' + esc(p.hook) + '</p>';
    if (p.body) o += paras(p.body, 'fv-rbody');
    if (p.kicker) o += '<p class="fv-kick">' + esc(p.kicker) + '</p>';
    return o + '</div>';
  }

  // 일·재주 칸의 분야 목록(이름·한 줄 요약·키워드·일하는 방식·주의)
  function careerFieldsHtml(career) {
    var out = '';
    var fs = (career && career.fields) || [];
    for (var i = 0; i < fs.length; i++) {
      var f = fs[i];
      out += '<div class="fv-card"><h4 class="fv-h4">' + esc(f.name) + '</h4>';
      if (f.summary) out += '<p class="fv-sum">' + esc(f.summary) + '</p>';
      if (f.terms && f.terms.length) out += chips(f.terms);
      if (f.strengthTemplates && f.strengthTemplates.length) {
        out += '<ul class="fv-list">';
        for (var j = 0; j < f.strengthTemplates.length; j++) {
          var st = f.strengthTemplates[j];
          out += '<li>' + (st.old ? '<b>' + esc(st.old) + '</b> → ' : '') + esc(st.now) + '</li>';
        }
        out += '</ul>';
      }
      if (f.cautions && f.cautions.length) {
        out += '<p class="fv-label">주의</p><ul class="fv-list fv-warn">';
        for (var k = 0; k < f.cautions.length; k++) out += '<li>' + esc(f.cautions[k]) + '</li>';
        out += '</ul>';
      }
      out += '</div>';
    }
    return out;
  }

  // careerText — [제목] 줄은 소제목, "라벨: 값" 줄은 라벨을 굵게. introOnly 면 첫 번호 항목 앞 소개만.
  function careerTextHtml(t, introOnly) {
    var lines = String(t || '').split(/\n/);
    var out = '';
    for (var i = 0; i < lines.length; i++) {
      var s = lines[i].trim();
      if (!s) continue;
      if (/^\d+\.\s/.test(s)) {
        if (introOnly) break;
        out += '<h4 class="fv-h4">' + esc(s) + '</h4>';
        continue;
      }
      if (s.charAt(0) === '[' && s.charAt(s.length - 1) === ']') {
        out += '<h4 class="fv-h4">' + esc(s.slice(1, -1)) + '</h4>';
        continue;
      }
      var m = s.match(/^([가-힣]{2,6}):\s*(.+)$/);
      if (m && /^(키워드|일하는 방식|주의)$/.test(m[1])) {
        out += '<p class="fv-sub"><b>' + esc(m[1]) + '</b> ' + esc(m[2]) + '</p>';
        continue;
      }
      out += '<p>' + esc(s) + '</p>';
    }
    return out;
  }

  function sectionHtml(s) {
    var h = '<section class="fv-sec"><h2 class="fv-h2">' + esc(s.key) + '</h2>';
    if (s.type === 'timeline' && s.text) {
      // 고비↔풀림 막대 그림은 칸 정렬이 중요해 줄바꿈·공백을 그대로 살린다.
      h += '<p class="fv-pre">' + esc(s.text) + '</p>';
    } else if (s.type) {
      h += paras(s.text, 'fv-txt');
    } else {
      var rs = s.rules || [];
      for (var i = 0; i < rs.length; i++) h += ruleHtml(rs[i]);
      if (s.depth && s.depth.packs && s.depth.packs.length) {
        h += '<h3 class="fv-h3">' + esc(s.depth.title || '') + '</h3>';
        for (var j = 0; j < s.depth.packs.length; j++) h += packHtml(s.depth.packs[j]);
      }
      if (s.career && s.career.fields && s.career.fields.length) {
        if (s.careerText) h += careerTextHtml(s.careerText, true);
        h += careerFieldsHtml(s.career);
      } else if (s.careerText) {
        h += careerTextHtml(s.careerText, false);
      }
      if (s.branchText) h += paras(s.branchText, 'fv-txt');
    }
    return h + '</section>';
  }

  function closingHtml(c) {
    if (!c || !c.blocks || !c.blocks.length) return '';
    var h = '<section class="fv-sec fv-close"><h2 class="fv-h2">' + esc(c.title || '마지막으로, 너한테') + '</h2>';
    for (var i = 0; i < c.blocks.length; i++) h += '<p class="fv-close-p">' + esc(c.blocks[i]) + '</p>';
    return h + '</section>';
  }

  function newYearHtml(n) {
    if (!n) return '';
    var h = '<section class="fv-sec"><h2 class="fv-h2">' + esc(n.title || '2027년 신년운세') + '</h2>';
    var sm = n.summary || {};
    if (sm.line1) h += '<p class="fv-rhook">' + esc(sm.line1) + '</p>';
    if (sm.line2) h += '<p class="fv-txt">' + esc(sm.line2) + '</p>';
    if (n.coreLine) h += '<p class="fv-kick">' + esc(n.coreLine) + '</p>';
    if (n.boxLines && n.boxLines.length) {
      h += '<div class="fv-box">';
      for (var i = 0; i < n.boxLines.length; i++) h += '<p>' + esc(n.boxLines[i]) + '</p>';
      h += '</div>';
    }
    if (n.months && n.months.length) {
      h += '<h3 class="fv-h3">열두 달 지도</h3><div class="fv-months">';
      for (var j = 0; j < n.months.length; j++) {
        var m = n.months[j];
        var detail = String(m.line || '').split(' — ')[1] || '';
        var lab = m.categoryLabel || '';
        if (lab && detail.indexOf(lab + ' · ') === 0) detail = detail.slice(lab.length + 3);
        h += '<div class="fv-mrow"><b>' + esc(m.month) + '월</b><span>' + esc(m.pillar || '') + '</span><em>' + esc(m.categoryLabel || m.category || '') + '</em>';
        if (detail) h += '<small>' + esc(detail) + '</small>';
        h += '</div>';
      }
      h += '</div>';
    }
    var cs = n.cautions || [];
    if (cs.length) {
      h += '<h3 class="fv-h3">조심할 것</h3>';
      for (var k = 0; k < cs.length; k++) {
        var c = cs[k];
        h += '<div class="fv-card"><h4 class="fv-h4">' + esc(c.title) + (c.level ? ' <em class="fv-em">' + esc(c.level) + '</em>' : '') + '</h4>';
        h += paras(c.line || c.text, 'fv-txt');
        h += '</div>';
      }
    }
    if (n.lucky && (n.lucky.line || n.lucky.extraLine)) {
      h += '<div class="fv-card"><h4 class="fv-h4">행운 포인트</h4>' + paras(n.lucky.line, 'fv-txt');
      if (n.lucky.extraLine) h += '<p class="fv-note">' + esc(n.lucky.extraLine) + '</p>';
      h += '</div>';
    }
    if (n.monthPointer) h += '<p class="fv-note">' + esc(n.monthPointer) + '</p>';
    return h + '</section>';
  }

  function fengshuiHtml(f) {
    if (!f) return '';
    var h = '<section class="fv-sec"><h2 class="fv-h2">' + esc(f.title || '생활 풍수') + '</h2>';
    if (f.notice) h += '<p class="fv-note">' + esc(f.notice) + '</p>';
    if (f.desk && f.desk.text) h += '<div class="fv-card"><h4 class="fv-h4">책상' + (f.desk.el ? ' — ' + esc(f.desk.el) : '') + '</h4>' + paras(f.desk.text) + '</div>';
    if (f.bed && f.bed.text) h += '<div class="fv-card"><h4 class="fv-h4">침대' + (f.bed.el ? ' — ' + esc(f.bed.el) : '') + '</h4>' + paras(f.bed.text) + '</div>';
    var cb = [];
    if (f.colors) {
      if (f.colors.bringText) cb.push(f.colors.bringText);
      if (f.colors.avoidText) cb.push(f.colors.avoidText);
    }
    var toneKeys = ['deficits', 'thin', 'excesses'];
    for (var t = 0; t < toneKeys.length; t++) {
      var arr = f[toneKeys[t]] || [];
      for (var i = 0; i < arr.length; i++) if (arr[i].text) cb.push(arr[i].text);
    }
    if (cb.length) {
      h += '<div class="fv-card"><h4 class="fv-h4">색과 기운</h4>';
      for (var j = 0; j < cb.length; j++) h += '<p>' + esc(cb[j]) + '</p>';
      h += '</div>';
    }
    if (f.clashes && f.clashes.length) {
      h += '<div class="fv-card"><h4 class="fv-h4">이웃 글자 상극</h4>';
      for (var k = 0; k < f.clashes.length; k++) h += '<p>' + esc(f.clashes[k].text) + '</p>';
      h += '</div>';
    }
    if (f.warehouse && f.warehouse.text) {
      h += '<div class="fv-card"><h4 class="fv-h4">' + esc(f.warehouse.title || '창고 자리') + '</h4>' + paras(f.warehouse.text) + '</div>';
    }
    return h + '</section>';
  }

  function bodyHtml(b) {
    if (!b || !b.zones || !b.zones.length) return '';
    var h = '<section class="fv-sec"><h2 class="fv-h2">' + esc(b.title || '머리끝 → 발끝') + '</h2>';
    if (b.notice) h += '<p class="fv-note">' + esc(b.notice) + '</p>';
    if (b.summary) h += '<p class="fv-rhook">' + esc(b.summary) + '</p>';
    if (b.clashLine) h += '<p class="fv-txt">' + esc(b.clashLine) + '</p>';
    var order = (b.order && b.order.length) ? b.order : b.zones.map(function (z) { return z.no; });
    for (var oi = 0; oi < order.length; oi++) {
      var z = null;
      for (var zi = 0; zi < b.zones.length; zi++) if (b.zones[zi].no === order[oi]) { z = b.zones[zi]; break; }
      if (!z) continue;
      h += '<div class="fv-card"><h4 class="fv-h4">' + esc(z.no) + '. ' + esc(z.name) + (z.levelLabel ? ' <em class="fv-em">' + esc(z.levelLabel) + '</em>' : '') + '</h4>';
      if (z.part || z.el) h += '<p class="fv-label">' + esc(z.part || '') + (z.el ? (z.part ? ' · ' : '') + esc(z.el) : '') + '</p>';
      if (z.signal) h += paras(z.signal, 'fv-txt');
      if (z.routine) h += '<p class="fv-kick">' + esc(z.routine) + '</p>';
      h += '</div>';
    }
    return h + '</section>';
  }

  function careerHtml(c) {
    if (!c) return '';
    var ti = c.titles || {};
    var h = '<section class="fv-sec"><h2 class="fv-h2">일·재주 깊이 보기</h2>';
    if (c.branches) {
      var br = c.branches;
      h += '<h3 class="fv-h3">' + esc(ti.branches || '두 갈래 시나리오') + '</h3>';
      if (br.lead) h += '<p class="fv-txt">' + esc(br.lead) + '</p>';
      var sides = ['A', 'B'];
      for (var si = 0; si < sides.length; si++) {
        var x = br[sides[si]];
        if (!x) continue;
        h += '<div class="fv-card"><h4 class="fv-h4">' + esc(sides[si]) + ' · ' + esc(x.name) + '</h4>';
        if (x.subtitle) h += '<p class="fv-sum">' + esc(x.subtitle) + '</p>';
        if (x.signals && x.signals.length) h += chips(x.signals.map(function (g) { return g.label; }));
        if (x.text) {
          var tx = String(x.text).split('\n');
          if (tx.length && tx[0].charAt(0) === '▶') tx.shift();
          if (tx.length && tx[0].indexOf('근거:') === 0) tx.shift();
          h += paras(tx.join('\n'), 'fv-txt');
        }
        h += '</div>';
      }
      if (br.verdict) {
        h += '<div class="fv-box">';
        if (br.verdict.text) h += '<p>' + esc(br.verdict.text) + '</p>';
        if (br.verdict.note) h += '<p class="fv-note">' + esc(br.verdict.note) + '</p>';
        h += '</div>';
      }
    }
    if (c.steps && c.steps.items && c.steps.items.length) {
      h += '<h3 class="fv-h3">' + esc(ti.steps || '실전 행동') + '</h3>';
      for (var i = 0; i < c.steps.items.length; i++) {
        var s = c.steps.items[i];
        h += '<div class="fv-card"><h4 class="fv-h4">' + esc(s.no) + '. ' + esc(s.title) + '</h4>';
        if (s.why) h += '<p>' + esc(s.why) + '</p>';
        if (s.how) h += '<p>' + esc(s.how) + '</p>';
        if (s.line) h += '<p class="fv-kick">' + esc(s.line) + '</p>';
        if (s.fieldName) h += '<p class="fv-label">' + esc(s.fieldName) + '</p>';
        h += '</div>';
      }
    }
    if (c.months) {
      var mo = c.months;
      h += '<h3 class="fv-h3">' + esc(ti.months || '월별 흐름') + '</h3>';
      if (mo.boxLines && mo.boxLines.length) {
        h += '<div class="fv-box">';
        for (var bi = 0; bi < mo.boxLines.length; bi++) h += '<p>' + esc(mo.boxLines[bi]) + '</p>';
        h += '</div>';
      }
      if (mo.rows && mo.rows.length) {
        h += '<div class="fv-months">';
        for (var ri = 0; ri < mo.rows.length; ri++) {
          var r = mo.rows[ri];
          h += '<div class="fv-mrow"><b>' + esc(r.month) + '월</b><span>' + esc(r.pillar || '') + '</span><em>' + esc(r.category || '') + '</em>';
          if (r.reasons && r.reasons.length) h += '<small>' + esc(r.reasons.join(' · ')) + '</small>';
          h += '</div>';
        }
        h += '</div>';
      }
    }
    if (c.cases && c.cases.items && c.cases.items.length) {
      h += '<h3 class="fv-h3">' + esc(ti.cases || '유사 케이스') + '</h3>';
      for (var ci = 0; ci < c.cases.items.length; ci++) {
        var cs = c.cases.items[ci];
        h += '<div class="fv-card"><h4 class="fv-h4">' + esc(cs.title) + '</h4>';
        if (cs.split) h += '<p class="fv-label">' + esc(cs.split) + '</p>';
        if (cs.story) h += paras(cs.story, 'fv-txt');
        if (cs.point) h += '<p class="fv-kick">' + esc(cs.point) + '</p>';
        if (cs.tagName) h += '<p class="fv-label">' + esc(cs.tagName) + '</p>';
        h += '</div>';
      }
    }
    if (c.statusBody && c.statusBody.text) {
      h += '<h3 class="fv-h3">지금 상태</h3>' + paras(c.statusBody.text, 'fv-txt');
    }
    if (c.jobFocus && c.jobFocus.text) {
      h += '<h3 class="fv-h3">직업 초점</h3>' + paras(c.jobFocus.text, 'fv-txt');
    }
    return h + '</section>';
  }

  function relationHtml(r) {
    if (!r) return '';
    var h = '<section class="fv-sec"><h2 class="fv-h2">두 사람 사이</h2>';
    if (r.chemi && (r.chemi.tag || r.chemi.summary)) {
      h += '<div class="fv-box">';
      if (r.chemi.tag) h += '<p><b>' + esc(r.chemi.tag) + '</b></p>';
      if (r.chemi.summary) h += '<p>' + esc(r.chemi.summary) + '</p>';
      h += '</div>';
    }
    var ss = r.sections || [];
    for (var i = 0; i < ss.length; i++) {
      var s = ss[i];
      h += '<div class="fv-card"><h4 class="fv-h4">' + esc(s.title) + '</h4>';
      if (s.tag || s.summary) h += '<p class="fv-label">' + esc([s.tag, s.summary].filter(Boolean).join(' — ')) + '</p>';
      if (s.hook) h += '<p class="fv-rhook">' + esc(s.hook) + '</p>';
      if (s.body) {
        if (Object.prototype.toString.call(s.body) === '[object Array]') {
          for (var b = 0; b < s.body.length; b++) h += '<p class="fv-txt">' + esc(s.body[b]) + '</p>';
        } else {
          h += paras(s.body, 'fv-txt');
        }
      }
      if (s.kicker) h += '<p class="fv-kick">' + esc(s.kicker) + '</p>';
      h += '</div>';
    }
    return h + '</section>';
  }

  function concernHtml(q) {
    if (!q) return '';
    var h = '<section class="fv-sec"><h2 class="fv-h2">' + esc(q.title || '고민 답변') + '</h2>';
    if (q.concern) h += '<p class="fv-label">물어본 것 — ' + esc(q.concern) + '</p>';
    if (q.verdict && q.verdict.label) h += '<p class="fv-hook">판정 — ' + esc(q.verdict.label) + '</p>';
    var cc = q.conclusion || [];
    for (var i = 0; i < cc.length; i++) h += '<p class="fv-txt">' + esc(cc[i]) + '</p>';
    var r = q.reasons || {};
    if (r.for && r.for.length) h += '<div class="fv-card"><h4 class="fv-h4">' + esc(r.forLabel || '나올 쪽 이유') + '</h4><ul class="fv-list">' + r.for.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>';
    if (r.against && r.against.length) h += '<div class="fv-card"><h4 class="fv-h4">' + esc(r.againstLabel || '남을 쪽 이유') + '</h4><ul class="fv-list">' + r.against.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>';
    if (q.condition) h += '<p class="fv-txt"><b>갈리는 조건</b> — ' + esc(q.condition) + '</p>';
    if (q.timing && q.timing.line) h += '<p class="fv-txt">' + esc(q.timing.line) + '</p>';
    if (q.action) h += '<p class="fv-kick">' + esc(q.action) + '</p>';
    if (q.trap) h += '<p class="fv-note">조심 — ' + esc(q.trap) + '</p>';
    if (q.missingChecks && q.missingChecks.length) h += '<div class="fv-card"><h4 class="fv-h4">현실에서 확인할 것</h4><ul class="fv-list">' + q.missingChecks.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>';
    if (q.adjustmentNote) h += '<p class="fv-note">' + esc(q.adjustmentNote) + '</p>';
    if (q.careerBridge) h += '<p class="fv-note">' + esc(q.careerBridge) + '</p>';
    return h + '</section>';
  }

  function temperamentHtml(t) {
    if (!t) return '';
    var h = '<section class="fv-sec"><h2 class="fv-h2">' + esc(t.title || '기질 결') + '</h2>';
    if (t.notice) h += '<p class="fv-note">' + esc(t.notice) + '</p>';
    var ch = [];
    if (t.main) ch.push(t.main.name + ' · ' + t.main.label);
    if (t.aux) ch.push(t.aux.name + ' · ' + t.aux.label);
    if (ch.length) h += chips(ch);
    if (t.hook) h += '<p class="fv-rhook">' + esc(t.hook) + '</p>';
    var ls = t.lines || [];
    for (var i = 0; i < ls.length; i++) {
      var s = String(ls[i]);
      var at = s.indexOf(' — ');
      h += '<p class="fv-txt">' + (at > 0 ? '<b>' + esc(s.slice(0, at)) + '</b> — ' + esc(s.slice(at + 3)) : esc(s)) + '</p>';
    }
    if (t.kicker) h += '<p class="fv-kick">' + esc(t.kicker) + '</p>';
    return h + '</section>';
  }

  function salHtml(s) {
    if (!s || !s.items || !s.items.length) return '';
    var h = '<section class="fv-sec"><h2 class="fv-h2">' + esc(s.title || '세게 걸린 기운') + '</h2>';
    if (s.note) h += '<p class="fv-note">' + esc(s.note) + '</p>';
    for (var i = 0; i < s.items.length; i++) {
      var it = s.items[i];
      h += '<div class="fv-card">';
      if (it.section) h += '<p class="fv-label">' + esc(it.section) + '</p>';
      h += '<h4 class="fv-h4">' + esc(it.label) + '</h4>';
      if (it.hook) h += '<p class="fv-rhook">' + esc(it.hook) + '</p>';
      var ls = it.lines || [];
      for (var j = 0; j < ls.length; j++) h += '<p class="fv-txt">' + esc(ls[j]) + '</p>';
      h += '</div>';
    }
    if (s.commonKicker) h += '<p class="fv-kick">' + esc(s.commonKicker) + '</p>';
    return h + '</section>';
  }

  function loveOutlookHtml(l) {
    if (!l) return '';
    var h = '<section class="fv-sec"><h2 class="fv-h2">' + esc(l.title || '다가올 인연') + '</h2>';
    if (l.lead) h += '<p class="fv-txt">' + esc(l.lead) + '</p>';
    var sg = l.signals || [];
    if (sg.length) {
      h += '<div class="fv-card">';
      for (var i = 0; i < sg.length; i++) if (sg[i] && sg[i].text) h += '<p class="fv-txt">' + esc(sg[i].text) + '</p>';
      h += '</div>';
    }
    if (l.noSignal) h += '<p class="fv-txt">' + esc(l.noSignal) + '</p>';
    if (l.pattern && l.pattern.text) h += '<h3 class="fv-h3">감정 패턴</h3>' + paras(l.pattern.text, 'fv-txt');
    if (l.timing && l.timing.text) h += '<h3 class="fv-h3">인연이 들어오는 때</h3>' + paras(l.timing.text, 'fv-txt');
    if (l.meeting && l.meeting.text) h += '<h3 class="fv-h3">만남 자리</h3>' + paras(l.meeting.text, 'fv-txt');
    if (l.closing) h += '<p class="fv-kick">' + esc(l.closing) + '</p>';
    return h + '</section>';
  }

  // 제목 + (판정) + 본문 텍스트가 있는 덩어리 — loveStayOrPass · reunionGuide 용
  function blockTextHtml(b, fallbackTitle) {
    if (!b) return '';
    if (typeof b === 'string') return '<section class="fv-sec"><h2 class="fv-h2">' + esc(fallbackTitle) + '</h2>' + paras(b, 'fv-txt') + '</section>';
    var h = '<section class="fv-sec"><h2 class="fv-h2">' + esc(b.title || fallbackTitle) + '</h2>';
    if (b.verdict && b.verdict.label) h += '<p class="fv-hook">' + esc(b.verdict.label) + '</p>';
    if (b.text) h += paras(b.text, 'fv-txt');
    return h + '</section>';
  }

  function showResult(data) {
    var ask = $('ask');
    if (!ask || !data) return;
    mountReview('home'); // #ask 를 새로 그리기 전에 후기 작성칸을 치운다
    // 결과 화면으로 바꾸면 #ts 가 사라지므로 위젯도 정리한다 — '다시 보기'의 showForm() 이 새로 그린다.
    if (ts.widget !== null && window.turnstile && window.turnstile.remove) { try { window.turnstile.remove(ts.widget); } catch (e) {} }
    ts.widget = null; ts.token = ''; ts.err = false;
    ensurePvCss();
    var d = data;
    var h = '<div class="fv" role="region" aria-label="운·명 풀이">';
    h += '<p class="fv-k">운·명 · 풀이</p>';

    var op = d.opening || {};
    var opText = (op.lines && op.lines.length) ? op.lines.join(' ') : (op.hook || '');
    if (opText) h += '<p class="fv-hook">' + esc(opText) + '</p>';
    var cards = d.cards || {};
    if (cards.first_hook && cards.first_hook.text) h += '<p class="fv-lead">' + esc(cards.first_hook.text) + '</p>';

    var secs = (d.report && d.report.sections) || [];
    for (var i = 0; i < secs.length; i++) h += sectionHtml(secs[i]);

    h += closingHtml(d.closingDrama);
    h += newYearHtml(d.newYear2027);
    h += fengshuiHtml(d.fengshui);
    h += bodyHtml(d.bodyHeadToToe);
    h += careerHtml(d.career);
    h += relationHtml(d.relation);
    h += concernHtml(d.concernAnswer);
    h += temperamentHtml(d.temperamentPattern);
    h += salHtml(d.salHighlight);
    h += loveOutlookHtml(d.loveOutlook);
    h += blockTextHtml(d.loveStayOrPass, '스쳐 갈 인연인지, 이어 갈 인연인지');
    h += blockTextHtml(d.reunionGuide, '재회');

    if (cards.share_one_liner && cards.share_one_liner.text) {
      h += '<div class="fv-quote"><p class="fv-label">한 줄로 남기면</p><p class="fv-close-p">' + esc(cards.share_one_liner.text) + '</p></div>';
    }
    h += '<button type="button" class="next pv-again fv-again" id="fAgain">다른 생일로 다시 보기</button>';
    h += '<div id="askRevSlot"></div>'; // 완전체 결과 맨 끝 — 후기 작성칸이 여기로 옮겨 온다
    h += '</div>';
    ask.classList.add('pv-mode');
    ask.innerHTML = h;
    ask.scrollTop = 0;
    mountReview('result');
  }

  /* ---------- 도구 메뉴(구세대 도구 호출 없음 · 화면만) ---------- */
  function toolPanel(kind) {
    var T = $('tool');
    if (!T) return;
    T.hidden = false;
    var box = T.querySelector('.tool-msg');
    if (!box) {
      box = document.createElement('p');
      box.className = 'tool-msg';
      box.style.cssText = 'margin:0;padding:40px 24px;text-align:center;color:#ece8e2;font:17px/1.75 "Gowun Batang",serif';
      T.appendChild(box);
    }
    box.textContent = '「' + (kind || '도구') + '」은 준비 중이에요. 지금은 사주 풀이만 볼 수 있어.';
  }

  function init() {
    var wrap = $('wrap'), gate = $('gate'), bUn = $('bUn'), bMy = $('bMy');
    if (!wrap || !gate) return;

    syncFront();
    try { new MutationObserver(syncFront).observe(gate, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}

    if (bMy) bMy.addEventListener('click', function () { enter('my'); });
    if (bUn) bUn.addEventListener('click', function () { enter('un'); });

    var cat = $('cat');
    if (cat) cat.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('#catRev')) {
        var rb = $('umRevBoard');
        if (rb) rb.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      var b = e.target.closest ? e.target.closest('button[data-k]') : null;
      if (b) toolPanel(b.dataset.k);
    });
    var toolX = $('toolX');
    if (toolX) toolX.addEventListener('click', function () { $('tool').hidden = true; });

    var back = $('back');
    if (back) back.addEventListener('click', function () { toGate(); });
    var again = $('again');
    if (again) again.addEventListener('click', function () { toGate(); });

    // 검증·다음 단계에서 쓰는 자리
    window.UM = {
      apiBase: apiBase,
      health: function () { return apiCall('GET', '/api/health'); },
      preview: function (payload) { return apiCall('POST', PREVIEW_PATH, payload); },
      report: function (payload) { return apiCall('POST', REPORT_PATH, payload); },
      enter: enter,
      toGate: toGate,
      showForm: showForm,
      state: st
    };
    mountReview(document.body.classList.contains('um-front') ? 'front' : 'home');
    countVisit();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
