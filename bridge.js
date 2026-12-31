/* V21 화면 ↔ V2 엔진(/api/report/v21) 연결 다리 — 2026-12-30
 *
 * - 화면(대문·장면·입력·연출·후기·공유)은 V21 그대로 두고, 풀이 문구만 비공개 Worker 에서 받는다.
 * - 호출: POST same-origin /api/report/v21  (요청 모양은 /api/report/full 과 같고 응답에 v21 블록이 더 붙는다)
 *     v21.story = [[class, text], ...]  → V21 tale() 블록 (h / hook / p / cap)
 *     v21.mon   = { "1": [제목, 본문, 덧줄], ... } → V21 12개월 엽전 설명
 *     v21.tools = { chongun, constitution, fengshui, face } → 도구 패널 블록(텍스트 fallback 전용 — iframe 실패 시에만)
 * - 도구(총운·체질·풍수·관상)는 원래 V21 그림·지도 iframe(toolSrc srcdoc)을 먼저 띄우고, V21 원 프로토콜
 *     postMessage {umGo: 버튼이름, umMe: {name,birth,cal,sex,time}} 로 연동한다.
 * - 엔진·원고·규칙표는 이 파일에 없다. 문장은 전부 서버가 만든 것만 그린다.
 */
(function (global) {
  'use strict';

  var API_PATH = '/api/report/v21';
  var STAGING_API = 'https://onverion-api-staging.onverion-biz.workers.dev';
  var PROD_ORIGIN = 'https://onverion.com';
  var TS_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  var TS_KEY_PROD = '0x4AAAAAAHHK7CvPayC9itq8';
  var TS_KEY_TEST = '1x00000000000000000000AA';

  // V21 입력 → 서버 상태 값
  var LOVE_STATUS = { solo: 'solo', some: 'some', pair: 'dating', ex: 'reunion', wed: 'married' };
  var JOB_STATUS = { biz: 'business', work: 'employed', free: 'business', invest: 'unknown', ready: 'seeking' };
  // re/구분 → loveStatus (재회는 reunion, 궁합은 관계 단계)
  var BOND_LOVE = {
    re: { love: 'reunion', ex: 'reunion', apart: 'reunion', hidden: 'reunion' },
    gu: { some: 'some', love: 'dating', soon: 'dating', wed: 'married' }
  };
  var TOOL_KIND = { '총운': 'chongun', '타입': 'constitution', '체질': 'constitution', '풍수': 'fengshui', '관상': 'face' };

  var phase = 'idle'; // idle | loading | ready | error
  var resp = null;
  var err = null;
  var pending = null;
  var key = '';
  var lastInput = null; // V2 요청에 쓴 기본 입력 — 도구 iframe(umMe)에 넘길 값

  function apiBase() {
    var q = '';
    try { q = new URLSearchParams(location.search).get('api') || ''; } catch (e) {}
    if (q) {
      var c = q.replace(/\/+$/, '');
      if (c === STAGING_API || c === PROD_ORIGIN) return c;
    }
    if (location.protocol === 'file:') return STAGING_API;
    // 2026-12-31 공개 체험판(GitHub Pages https://onverionbiz.github.io/onmyeong-free/) — 이 페이지는 Worker 가 서빙하지 않는다.
    //   Worker 가 페이지를 서빙하는 곳(onverion.com · *.workers.dev)만 같은 오리진 '/api/...' 를 쓰고, 그 밖은 스테이징 API 로 보낸다.
    if (!/(^|\.)onverion\.com$/i.test(location.hostname) && !/(^|\.)workers\.dev$/i.test(location.hostname)) return STAGING_API;
    return ''; // Worker 가 페이지를 서빙하므로 같은 오리진
  }

  /* ---------- Turnstile (explicit · 스테이징 테스트 키 / 운영 prod 키) ---------- */
  var ts = { script: null, widget: null, token: '', waiters: [], err: false, box: null };

  function tsKey() {
    return /(^|\.)onverion\.com$/i.test(location.hostname) ? TS_KEY_PROD : TS_KEY_TEST;
  }

  function loadTurnstile() {
    if (global.turnstile && global.turnstile.render) return Promise.resolve(global.turnstile);
    if (ts.script) return ts.script;
    ts.script = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = TS_SRC; s.async = true; s.defer = true;
      s.onload = function () {
        if (global.turnstile && global.turnstile.render) resolve(global.turnstile);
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

  function ensureTS() {
    if (ts.widget !== null) return;
    loadTurnstile().then(function (T) {
      if (ts.widget !== null) return;
      try {
        if (!ts.box) {
          ts.box = document.createElement('div');
          ts.box.id = 'umTs';
          ts.box.style.cssText = 'position:fixed;left:-9999px;top:0;width:300px;height:65px;opacity:0;pointer-events:none';
          ts.box.setAttribute('aria-hidden', 'true');
          (document.body || document.documentElement).appendChild(ts.box);
        }
        ts.widget = T.render(ts.box, {
          sitekey: tsKey(),
          action: 'report',
          language: 'ko',
          appearance: 'interaction-only',
          callback: function (t) { ts.token = t; ts.err = false; flushTS(); },
          'expired-callback': function () { ts.token = ''; },
          'error-callback': function () { ts.err = true; ts.token = ''; flushTS(); },
          'timeout-callback': function () { ts.err = true; ts.token = ''; flushTS(); }
        });
      } catch (e) { ts.err = true; flushTS(); }
    }).catch(function () { ts.err = true; flushTS(); });
  }

  function freshToken(timeoutMs) {
    ensureTS();
    if (ts.token) { var t = ts.token; ts.token = ''; return Promise.resolve(t); }
    if (ts.widget !== null && global.turnstile && global.turnstile.reset) {
      try { global.turnstile.reset(ts.widget); } catch (e) {}
    }
    return new Promise(function (resolve) {
      var done = false;
      var timer = setTimeout(function () { if (!done) { done = true; resolve(''); } }, timeoutMs || 8000);
      ts.waiters.push(function (t) { if (!done) { done = true; clearTimeout(timer); resolve(t || ''); } });
    });
  }

  /* ---------- 요청 ---------- */
  function buildPayload(a) {
    a = a || {};
    var birth = {
      year: +String(a.birth || '0').slice(0, 4),
      month: +String(a.birth || '0').slice(4, 6),
      day: +String(a.birth || '0').slice(6, 8),
      calendar: a.cal === 'lunar' ? 'lunar' : 'solar',
      gender: a.sex === 'M' ? 'M' : 'F'
    };
    if (Array.isArray(a.time)) { birth.hour = a.time[0]; birth.minute = a.time[1]; }

    var partner = null;
    if ((a.topic === 're' || a.topic === 'gu') && a.pbirth) {
      partner = {
        year: +String(a.pbirth).slice(0, 4),
        month: +String(a.pbirth).slice(4, 6),
        day: +String(a.pbirth).slice(6, 8),
        calendar: a.pcal === 'lunar' ? 'lunar' : 'solar',
        gender: a.sex === 'M' ? 'F' : 'M'
      };
      if (Array.isArray(a.ptime)) { partner.hour = a.ptime[0]; partner.minute = a.ptime[1]; }
    }

    // 연애 상태와 직업 상태는 서로 덮어쓰지 않는다 — 있는 값을 각각 그대로 보낸다.
    var loveStatus = 'unknown';
    if (a.love && LOVE_STATUS[a.love]) loveStatus = LOVE_STATUS[a.love];
    else if (a.topic === 're' || a.topic === 'gu') loveStatus = (BOND_LOVE[a.topic] && a.bond && BOND_LOVE[a.topic][a.bond]) || 'unknown';
    var jobStatus = a.job && JOB_STATUS[a.job] ? JOB_STATUS[a.job] : 'unknown';

    return {
      mode: 'full',
      birth: birth,
      partner: partner,
      context: { loveStatus: loveStatus, jobStatus: jobStatus },
      concern: String(a.worry || '').trim(),
      accessTime: null,
      entitlement: null,
      turnstileToken: ''
    };
  }

  function call(payload) {
    return fetch(apiBase() + API_PATH, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store',
      credentials: 'same-origin'
    }).then(function (res) {
      return res.text().then(function (txt) {
        var j = null;
        try { j = txt ? JSON.parse(txt) : null; } catch (e) {}
        var e = j && j.error ? j.error : null;
        return {
          status: res.status,
          ok: !!(res.ok && j && j.ok === true),
          code: e && e.code ? String(e.code) : '',
          message: e && e.message ? String(e.message) : '',
          data: j && j.ok === true ? j.data : null
        };
      });
    }).catch(function () {
      return { status: 0, ok: false, code: 'NETWORK', message: '', data: null };
    });
  }

  function keyOf(a) {
    return [a && a.birth, a && a.time, a && a.sex, a && a.topic, a && a.love, a && a.bond, a && a.job, a && a.pbirth, a && a.ptime, a && a.worry].join('|');
  }

  function keyInput(a) {
    if (!a || !a.birth) return null;
    return {
      name: a.name || '',
      birth: String(a.birth),
      cal: a.cal === 'lunar' ? 'lunar' : 'solar',
      sex: a.sex === 'M' ? 'M' : 'F',
      time: Array.isArray(a.time) ? a.time : null
    };
  }

  function start(a) {
    var k = keyOf(a);
    var inp = keyInput(a);
    if (inp) lastInput = inp; // 도구 iframe에 넘길 기본 입력(생년월일·시각·성별·이름)
    if (phase === 'loading' || (phase === 'ready' && key === k)) return pending;
    key = k;
    phase = 'loading';
    err = null;
    var payload = buildPayload(a);
    pending = freshToken(8000).then(function (tok) {
      payload.turnstileToken = tok || '';
      return call(payload);
    }).then(function (r) {
      if (r.ok && r.data && r.data.v21) {
        resp = r.data;
        phase = 'ready';
        return true;
      }
      err = r;
      phase = 'error';
      return false;
    });
    return pending;
  }

  function ready(a) {
    if (phase === 'ready') return Promise.resolve(true);
    if (phase === 'loading') return pending;
    if (phase === 'error') return Promise.resolve(false);
    return start(a);
  }

  function retry(a) {
    phase = 'idle'; pending = null; ts.token = '';
    return start(a);
  }

  function errorText() {
    if (!err) return '풀이를 불러오지 못했어. 잠시 뒤에 다시 해봐.';
    if (err.status === 0) return '서버에 연결하지 못했어. 잠시 뒤에 다시 해봐.';
    switch (err.code) {
      case 'TURNSTILE_FAILED': return '사람 확인에 실패했어. 다시 한 번 해봐.';
      case 'RATE_LIMITED': return err.message || '지금은 잠시 기다렸다가 다시 해봐.';
      case 'NOT_OPEN': return '아직 풀이 문을 열지 않았어.';
      case 'INVALID_INPUT': return err.message || '입력한 생일을 다시 확인해 봐.';
      case 'SERVICE_UNAVAILABLE': return '지금은 이용이 잠깐 멈췄어. 잠시 뒤에 다시 해봐.';
      default: return err.message || '풀이를 만들지 못했어. 잠시 뒤에 다시 해봐.';
    }
  }

  function v21() { return (resp && resp.v21) || null; }
    function story() { var v = v21(); return v && Array.isArray(v.story) ? v.story : []; }
  /* 2026-12-30 통변 3단 브리지 시드 — 명식 해시(PAST→PRESENT→FUTURE 브리지 문장 분기용) */
  function seed() { var v = v21(); return v && typeof v.seed === 'string' ? v.seed : ''; }
  function readFree() { var v = v21(); return { story: story(), mon: (v && v.mon) || {} }; }

  /* ---------- 도구 패널 (총운 · 체질 · 풍수 · 관상) ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function blocksHtml(blocks) {
    var out = '<div class="umx">';
    for (var i = 0; i < blocks.length; i++) {
      var k = blocks[i][0], t = String(blocks[i][1] == null ? '' : blocks[i][1]);
      var lines = t.split(/\n/);
      for (var j = 0; j < lines.length; j++) {
        var line = lines[j];
        if (!line.trim()) continue;
        var e = esc(line);
        if (k === 'h') out += '<h2 class="umx-h">' + e + '</h2>';
        else if (k === 'hook') out += '<p class="umx-hook">' + e + '</p>';
        else if (k === 'cap') out += '<p class="umx-cap"><mark>' + e + '</mark></p>';
        else if (k === 'lab') out += '<p class="umx-lab">' + e + '</p>';
        else out += '<p>' + e + '</p>';
      }
    }
    return out + '</div>';
  }

  function toolHtml(kind) {
    var v = v21();
    if (!v || !v.tools) {
      return '<div class="umx"><h2 class="umx-h">' + esc(kind === 'face' ? '관상' : kind === 'fengshui' ? '풍수' : kind === 'constitution' ? '체질' : '총운') + '</h2>' +
        '<p>생일을 넣고 네 풀이를 본 다음에 여기도 열려.</p></div>';
    }
    var blocks = v.tools[kind];
    if (!Array.isArray(blocks) || !blocks.length) {
      return '<div class="umx"><p>아직 준비 중이야.</p></div>';
    }
    return blocksHtml(blocks);
  }

  /* ---------- 도구 패널 (총운 · 체질 · 풍수 · 관상) — 원래 V21 그림·지도 iframe 복원 (2026-12-30) ----------
   *   - 원본 V21 의 <script type="application/json" id="toolSrc">(방 배치도·이사 방향 지도·체질/손금/관상 그림·도표 HTML)을
   *     그대로 srcdoc iframe 으로 띄운다. 원 프로토콜: iframe 이 {umReady:1} 을 보내면 {umGo:k, umMe} 를 보내고,
   *     iframe 이 폼을 받아 {umMe} 를 돌려주면 window.umMe 에 기억한다(원래 V21 과 같다).
   *   - toolSrc 가 없거나 JSON 이 깨졌거나 10초 안에 준비 신호가 없을 때만 #toolBody 텍스트 패널 fallback.
   */
  var toolFrame = null, toolOk = false, toolWant = '', toolTimer = null;

  function toolSrcHtml() {
    var el = document.getElementById('toolSrc');
    if (!el) return '';
    try {
      var html = JSON.parse(el.textContent || el.innerText || '');
      return typeof html === 'string' ? html : '';
    } catch (e) { return ''; }
  }

  function toolMe() {
    if (global.umMe && global.umMe.birth) return global.umMe;
    if (lastInput && lastInput.birth) return lastInput;
    return global.umMe || undefined;
  }

  function toolSay(k) {
    if (toolFrame && toolFrame.contentWindow) {
      try { toolFrame.contentWindow.postMessage({ umGo: k, umMe: toolMe() }, '*'); } catch (e) {}
    }
  }

  /* 텍스트 패널 fallback — 그림 iframe 이 실패할 때만 #toolBody 에 그린다 */
  function toolFallback(k) {
    var kind = TOOL_KIND[k] || k;
    var box = document.getElementById('tool');
    var body = document.getElementById('toolBody');
    if (!box || !body) return;
    body.innerHTML = toolHtml(kind);
    body.hidden = false;
    box.classList.add('fallback');
    box.hidden = false;
    body.scrollTop = 0;
  }

  function openTool(k) {
    var box = document.getElementById('tool');
    if (!box) return;
    toolWant = k;
    box.hidden = false;
    if (toolFrame) { if (toolOk) toolSay(k); return; }
    var html = toolSrcHtml();
    if (!html) { toolFallback(k); return; }
    try {
      toolFrame = document.createElement('iframe');
      toolFrame.title = '총운, 풍수, 체질 타입, 손금, 관상';
      toolFrame.allow = 'autoplay';
      toolFrame.srcdoc = html;
      toolFrame.addEventListener('error', function () { if (!toolOk) toolFallback(toolWant); });
      var x = document.getElementById('toolX');
      box.insertBefore(toolFrame, x && x.nextSibling ? x.nextSibling : box.firstChild);
      var body = document.getElementById('toolBody');
      if (body) body.hidden = true;
      box.classList.remove('fallback');
      if (toolTimer) clearTimeout(toolTimer);
      toolTimer = setTimeout(function () { if (!toolOk) toolFallback(toolWant); }, 10000);
    } catch (e) { toolFallback(k); }
  }

  if (global.addEventListener) global.addEventListener('message', function (e) {
    if (!toolFrame || e.source !== toolFrame.contentWindow || !e.data) return;
    if (e.data.umMe) global.umMe = e.data.umMe;
    if (e.data.umReady) {
      toolOk = true;
      if (toolTimer) { clearTimeout(toolTimer); toolTimer = null; }
      var box = document.getElementById('tool');
      if (box && !box.hidden) { box.classList.remove('fallback'); toolSay(toolWant); }
    }
  });

  function bindTools() {
    var cat = document.getElementById('cat');
    if (cat) {
      cat.addEventListener('click', function (e) {
        var b = e.target && e.target.closest ? e.target.closest('button[data-k]') : null;
        if (b) openTool(b.getAttribute('data-k'));
      });
    }
    var x = document.getElementById('toolX');
    if (x) x.addEventListener('click', function () {
      var box = document.getElementById('tool');
      if (box) box.hidden = true;
      if (toolOk) toolSay(null);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindTools);
  else bindTools();

  global.UMV2 = {
    state: function () { return phase; },
    isReady: function () { return phase === 'ready'; },
    start: start,
    ready: ready,
    retry: retry,
    errorText: errorText,
    story: story,
    seed: seed,
    readFree: readFree,
    raw: function () { return resp; },
    buildPayload: buildPayload,
    openTool: openTool,
    blocksHtml: blocksHtml,
    _esc: esc
  };
  global.umTool = openTool;
})(typeof window !== 'undefined' ? window : globalThis);
