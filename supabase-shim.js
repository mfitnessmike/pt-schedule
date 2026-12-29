/*
 * PT 일일 스케줄 — Supabase 연결부
 *
 * 앱 코드(index.html)는 Claude 아티팩트의 claude.use('db') / claude.use('user')를 부릅니다.
 * 이 파일은 그 두 가지를 Supabase로 똑같이 흉내 내서, 앱 코드를 거의 고치지 않고 돌아가게 합니다.
 *
 *   db.doc('a/b').set(data) / .delete() / .onSnapshot(cb, err)
 *   db.collection('c').onSnapshot(cb, err)
 *   db.collection('c').where(field, op, value).onSnapshot(cb, err)
 *   user.can('data.write') / user.canEdit() / user.id()
 *
 * 모든 문서는 Supabase의 public.docs 테이블(collection, id, data jsonb)에 저장됩니다.
 */
(function () {
  'use strict';

  var CFG = window.PT_CONFIG || {};
  var configured = CFG.url && CFG.anonKey && CFG.url.indexOf('YOUR-') === -1 && CFG.anonKey.indexOf('YOUR-') === -1;
  var sb = configured && window.supabase ? window.supabase.createClient(CFG.url, CFG.anonKey) : null;

  var session = null;
  var profile = null;

  // ---------- 작은 UI (로그인 · 승인 대기 · 계정 관리) ----------
  var CSS = '\
#ptAuth{position:fixed;inset:0;z-index:1000;display:grid;place-items:center;background:var(--bg,#fff);padding:20px}\
#ptAuth .box{width:min(380px,100%);display:grid;gap:12px;font:16px/1.5 "IBM Plex Sans KR",system-ui,sans-serif;color:var(--ink,#15171b)}\
#ptAuth h2{margin:0;font-size:24px}#ptAuth p{margin:0;color:var(--mut,#666d79);font-size:14px}\
#ptAuth input{min-height:46px;border:1px solid var(--line,#d9dce1);border-radius:10px;padding:8px 12px;font:inherit;background:var(--bg,#fff);color:inherit}\
#ptAuth button{min-height:46px;border-radius:10px;border:1px solid var(--ink,#15171b);background:var(--bg,#fff);color:var(--ink,#15171b);font:inherit;font-weight:500;cursor:pointer}\
#ptAuth button.pri{background:var(--ink,#15171b);color:var(--bg,#fff)}\
#ptAuth .msg{min-height:1.4em;font-size:14px;color:#f05a3c}\
#ptAuth .row{display:flex;gap:8px}#ptAuth .row button{flex:1}\
#ptBar{position:absolute;top:max(10px,env(safe-area-inset-top));right:10px;z-index:60}\
#ptMenuBtn{width:42px;height:42px;border-radius:12px;border:1px solid var(--line,#d9dce1);background:var(--bg,#fff);color:var(--ink,#15171b);font-size:20px;cursor:pointer;position:relative;touch-action:manipulation}\
#ptDot{position:absolute;top:-5px;right:-5px;min-width:18px;height:18px;line-height:18px;border-radius:999px;background:#f05a3c;color:#fff;font-size:11px;padding:0 4px}\
#ptMenu{position:absolute;right:0;top:48px;min-width:210px;background:var(--bg,#fff);border:1px solid var(--line,#d9dce1);border-radius:14px;box-shadow:0 12px 32px rgba(0,0,0,.18);padding:6px;display:grid;font:15px "IBM Plex Sans KR",system-ui,sans-serif}\
#ptMenu[hidden]{display:none}\
#ptMenu .who{padding:8px 12px 10px;color:var(--mut,#666d79);font-size:13px;border-bottom:1px solid var(--line,#d9dce1);margin-bottom:4px;word-break:break-all}\
#ptMenu button{min-height:46px;border:0;background:none;color:var(--ink,#15171b);text-align:left;padding:0 12px;border-radius:10px;font:inherit;cursor:pointer}\
#ptMenu button:active,#ptMenu button:hover{background:var(--soft,#f3f4f6)}\
#ptMenu button b{display:inline-block;min-width:18px;margin-left:6px;border-radius:999px;background:#f05a3c;color:#fff;font-size:12px;text-align:center}\
#ptAcc{position:fixed;inset:0;z-index:900;background:rgba(0,0,0,.35);display:grid;place-items:center;padding:16px}\
#ptAcc .box{background:var(--bg,#fff);color:var(--ink,#15171b);border-radius:16px;padding:20px;width:min(520px,100%);max-height:80vh;overflow:auto;font:15px/1.5 "IBM Plex Sans KR",system-ui,sans-serif}\
#ptAcc h3{margin:0 0 4px}#ptAcc p{margin:0 0 12px;color:var(--mut,#666d79);font-size:13px}\
#ptAcc li{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--line,#d9dce1)}\
#ptAcc li .em{display:grid;min-width:0;word-break:break-all}#ptAcc li .em small{color:var(--mut,#666d79);font-size:12px}#ptAcc li .act{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}\
#ptAcc button.rej{border-color:#f05a3c;color:#c2410c}#ptAcc .on{color:#1a7f37;font-weight:600}\
#ptAcc .ptTabs{display:flex;gap:6px;margin:4px 0 10px}#ptAcc .ptTabs button[aria-pressed=true]{background:var(--ink,#15171b);color:var(--bg,#fff);border-color:var(--ink,#15171b)}\
#ptAcc table{width:100%;border-collapse:collapse;font-size:13px}#ptAcc td,#ptAcc th{padding:6px 4px;border-bottom:1px solid var(--line,#d9dce1);text-align:left;vertical-align:top}#ptAcc th{color:var(--mut,#666d79);font-weight:500}\
#ptAcc ul{list-style:none;margin:0;padding:0}#ptAcc select,#ptAcc button{min-height:36px;border-radius:8px;border:1px solid var(--line,#d9dce1);background:var(--bg,#fff);color:inherit;font:inherit;padding:0 10px;cursor:pointer}\
';

  function el(html) { var d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function whenBody(fn) { if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); }
  whenBody(function () { var s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); });

  // ---------- 활동 기록 (로그인 이력 · 마지막 활동) ----------
  function device() {
    var u = navigator.userAgent || '';
    var os = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? (/Mobile/.test(u) ? 'Android 폰' : 'Android 태블릿') : /Windows/.test(u) ? 'Windows PC' : /Macintosh/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : '기타';
    var br = /SamsungBrowser/.test(u) ? '삼성 인터넷' : /KAKAOTALK/i.test(u) ? '카카오톡' : /NAVER/.test(u) ? '네이버' : /Edg\//.test(u) ? 'Edge' : /CriOS|Chrome\//.test(u) ? 'Chrome' : /Firefox|FxiOS/.test(u) ? 'Firefox' : /Safari/.test(u) ? 'Safari' : '';
    return os + (br ? ' · ' + br : '');
  }
  var lastTouch = 0;
  function touch(kind) {
    if (!sb || !session) return Promise.resolve();
    if (kind === 'active' && Date.now() - lastTouch < 120000) return Promise.resolve();
    lastTouch = Date.now();
    try { var dv = device(); } catch (_) { dv = ''; }
    try { return Promise.resolve(sb.rpc('touch_seen', { kind: kind, device: dv })).then(function () {}, function () {}); } catch (_) { return Promise.resolve(); }
    return sb.rpc('touch_seen', { kind: kind, device: device() }).then(function () {}, function () {});
  }
  var watching = false;
  function watchActivity() {
    if (watching) return; watching = true;
    ['pointerdown', 'keydown'].forEach(function (t) { document.addEventListener(t, function () { touch('active'); }, { passive: true, capture: true }); });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') touch('open'); });
  }
  function ago(t) {
    if (!t) return '기록 없음';
    var d = (Date.now() - new Date(t).getTime()) / 1000;
    if (d < 120) return '방금';
    if (d < 3600) return Math.floor(d / 60) + '분 전';
    if (d < 86400) return Math.floor(d / 3600) + '시간 전';
    if (d < 86400 * 7) return Math.floor(d / 86400) + '일 전';
    return when(t);
  }
  function when(t) { var x = new Date(t); function z(n) { return (n < 10 ? '0' : '') + n; } return (x.getMonth() + 1) + '/' + x.getDate() + ' ' + z(x.getHours()) + ':' + z(x.getMinutes()); }

  function showScreen(html, bind) {
    whenBody(function () {
      var old = document.getElementById('ptAuth'); if (old) old.remove();
      var n = el('<div id="ptAuth"><div class="box">' + html + '</div></div>');
      document.body.appendChild(n); if (bind) bind(n);
    });
  }
  function hideScreen() { var n = document.getElementById('ptAuth'); if (n) n.remove(); }

  function loginScreen(resolve) {
    showScreen(
      '<h2>PT 일일 스케줄</h2><p>센터에서 쓰는 이메일로 로그인해 주세요.</p>' +
      '<input id="ptE" type="email" placeholder="이메일" autocomplete="email">' +
      '<input id="ptP" type="password" placeholder="비밀번호 (6자 이상)" autocomplete="current-password">' +
      '<div class="msg" id="ptM"></div>' +
      '<button class="pri" id="ptIn">로그인</button>' +
      '<button id="ptUp">처음이에요 · 가입하기</button>' +
      '<button id="ptReset" style="border:0;min-height:32px;font-size:14px">비밀번호를 잊었어요</button>',
      function (n) {
        var E = n.querySelector('#ptE'), P = n.querySelector('#ptP'), M = n.querySelector('#ptM');
        function busy(b) { n.querySelectorAll('button').forEach(function (x) { x.disabled = b; }); }
        n.querySelector('#ptIn').onclick = async function () {
          busy(true); M.textContent = '';
          var r = await sb.auth.signInWithPassword({ email: E.value.trim(), password: P.value });
          busy(false);
          if (r.error) { M.textContent = /confirm/i.test(r.error.message) ? '가입 확인 메일의 링크를 먼저 눌러 주세요.' : '이메일이나 비밀번호가 맞지 않아요.'; return; }
          session = r.data.session; await touch('login'); afterLogin(resolve);
        };
        n.querySelector('#ptUp').onclick = async function () {
          if (P.value.length < 6) { M.textContent = '비밀번호는 6자 이상으로 정해 주세요.'; return; }
          busy(true); M.textContent = '';
          var r = await sb.auth.signUp({ email: E.value.trim(), password: P.value, options: { emailRedirectTo: location.origin + location.pathname } });
          busy(false);
          if (r.error) { M.textContent = '가입하지 못했어요: ' + r.error.message; return; }
          if (r.data.session) { session = r.data.session; afterLogin(resolve); return; }
          M.style.color = 'inherit'; M.textContent = '확인 메일을 보냈어요. 메일의 링크를 누른 뒤 여기서 로그인해 주세요.';
        };
        n.querySelector('#ptReset').onclick = async function () {
          if (!E.value.trim()) { M.textContent = '이메일을 먼저 적어 주세요.'; return; }
          await sb.auth.resetPasswordForEmail(E.value.trim(), { redirectTo: location.origin + location.pathname });
          M.style.color = 'inherit'; M.textContent = '비밀번호 재설정 메일을 보냈어요.';
        };
        P.addEventListener('keydown', function (e) { if (e.key === 'Enter') n.querySelector('#ptIn').click(); });
        E.focus();
      });
  }

  function newPasswordScreen(resolve) {
    showScreen('<h2>새 비밀번호</h2><input id="ptP" type="password" placeholder="새 비밀번호 (6자 이상)"><div class="msg" id="ptM"></div><button class="pri" id="ptOk">저장</button>', function (n) {
      n.querySelector('#ptOk').onclick = async function () {
        var p = n.querySelector('#ptP').value; if (p.length < 6) { n.querySelector('#ptM').textContent = '6자 이상으로 정해 주세요.'; return; }
        var r = await sb.auth.updateUser({ password: p });
        if (r.error) { n.querySelector('#ptM').textContent = r.error.message; return; }
        afterLogin(resolve);
      };
    });
  }

  async function loadProfile() {
    var uid = session && session.user && session.user.id; if (!uid) return null;
    var r = await sb.from('profiles').select('id,email,role').eq('id', uid).maybeSingle();
    return r.data || null;
  }

  async function afterLogin(resolve) {
    setTimeout(function () { try { touch('open'); } catch (_) {} }, 0);
    profile = await loadProfile();
    if (!profile || profile.role === 'pending') {
      showScreen('<h2>승인 기다리는 중</h2><p>' + esc(session.user.email) + ' 계정으로 가입됐어요. 원장님이 승인하면 바로 쓸 수 있어요.</p><button class="pri" id="ptRe">승인됐는지 다시 확인</button><button id="ptOut">로그아웃</button>', function (n) {
        n.querySelector('#ptRe').onclick = function () { afterLogin(resolve); };
        n.querySelector('#ptOut').onclick = logout;
      });
      return;
    }
    hideScreen(); topBar(); watchActivity(); resolve();
  }

  async function logout() {
    try { localStorage.removeItem('pt-me'); } catch (_) {}
    await sb.auth.signOut(); location.reload();
  }

  function topBar() {
    whenBody(async function () {
      var old = document.getElementById('ptBar'); if (old) old.remove();
      var bar = el('<div id="ptBar"><button type="button" id="ptMenuBtn" aria-label="메뉴" aria-expanded="false">☰<b id="ptDot" hidden></b></button><div id="ptMenu" hidden></div></div>');
      document.body.appendChild(bar);
      var btn = bar.querySelector('#ptMenuBtn'), menu = bar.querySelector('#ptMenu'), pending = 0;
      if (profile.role === 'admin') {
        var r = await sb.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'pending');
        pending = r.count || 0; if (pending) { var d = bar.querySelector('#ptDot'); d.hidden = false; d.textContent = pending; }
      }
      function build() {
        var as = document.getElementById('t-as');
        menu.innerHTML = '<div class="who">' + esc(session.user.email) + '<br><small>' + ({ admin: '원장', trainer: '트레이너', desk: '센터 공용' }[profile.role] || '') + '</small></div>' +
          (as && !as.hidden ? '<button type="button" data-m="as">' + esc(as.textContent) + '</button>' : '') +
          (profile.role === 'admin' ? '<button type="button" data-m="acc">계정 관리' + (pending ? ' <b>' + pending + '</b>' : '') + '</button>' : '') +
          '<button type="button" data-m="out">로그아웃</button>';
      }
      function close() { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
      btn.onclick = function (e) { e.stopPropagation(); if (menu.hidden) { build(); menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); } else close(); };
      menu.onclick = function (e) {
        var m = e.target.closest('[data-m]'); if (!m) return; close();
        if (m.dataset.m === 'as') document.getElementById('t-as').click();
        if (m.dataset.m === 'acc') accounts();
        if (m.dataset.m === 'out') logout();
      };
      document.addEventListener('click', function (e) { if (!bar.contains(e.target)) close(); });
    });
  }

  async function accounts(tab) {
    var r = await sb.from('profiles').select('id,email,role,created_at,last_seen,last_login').order('created_at');
    var extra = !r.error;
    if (r.error) r = await sb.from('profiles').select('id,email,role,created_at').order('created_at');
    var list = r.data || [];
    // 계정 ↔ 트레이너 이름 연결 (claims 우선, 없으면 pay)
    var linked = {};
    try {
      var g = await sb.from('docs').select('data').eq('collection', 'gym').eq('id', 'config').maybeSingle();
      var names = {}; ((g.data && g.data.data && g.data.data.trainers) || []).forEach(function (t) { if (t && t.id) names[t.id] = t.name; });
      var lk = await sb.from('docs').select('collection,id,data').in('collection', ['claims', 'pay']);
      (lk.data || []).forEach(function (row) {
        var tid = row.data && row.data.tid; if (!tid || !names[tid]) return;
        if (row.collection === 'claims' || !linked[row.id]) linked[row.id] = names[tid];
      });
    } catch (_) {}
    var lab = { admin: '원장 (모든 권한)', trainer: '트레이너', desk: '센터 공용', pending: '승인 대기' };
    tab = tab || 'acc';
    var old = document.getElementById('ptAcc'); if (old) old.remove();
    var head = '<h3>계정 관리</h3><div class="ptTabs"><button type="button" data-tab="acc" aria-pressed="' + (tab === 'acc') + '">계정 · 마지막 활동</button><button type="button" data-tab="log" aria-pressed="' + (tab === 'log') + '">로그인 이력</button></div>';
    var body = '';
    if (tab === 'acc') {
      list.sort(function (a, b) { return (a.role === 'pending' ? 0 : 1) - (b.role === 'pending' ? 0 : 1) || String(b.last_seen || '').localeCompare(String(a.last_seen || '')); });
      body = '<p>이메일 아래 "연결:"은 그 계정이 고른 트레이너 이름이에요. 잘못 연결됐으면 정산 탭 아래 센터 설정에서 "연결 해제"를 누르세요. 새로 가입한 사람은 "승인 대기"예요. 트레이너로 바꾸면 바로 쓸 수 있어요. 모르는 가입은 <b>승인 거절</b>을 누르면 가입 기록(이메일)까지 지워져요. 그만둔 사람은 "승인 대기"로 되돌리면 접근이 막혀요.</p>' +
        (extra ? '' : '<p style="color:#c2410c">마지막 활동·로그인 이력·승인 거절을 쓰려면 supabase/update-accounts.sql 을 한 번 실행해 주세요.</p>') + '<ul>' +
        list.map(function (p) {
          var me = p.id === session.user.id, fresh = p.last_seen && Date.now() - new Date(p.last_seen).getTime() < 600000;
          var info = extra ? '<small>' + (fresh ? '<span class="on">● 접속 중</span>' : '마지막 활동 ' + ago(p.last_seen)) + (p.last_login ? ' · 로그인 ' + when(p.last_login) : '') + (p.role === 'pending' && p.created_at ? ' · 가입 ' + when(p.created_at) : '') + '</small>' : '';
          return '<li><span class="em">' + esc(p.email) + (me ? ' <small>(나)</small>' : '') + '<small>' + (linked[p.id] ? '<b style="color:var(--ink,#15171b)">연결: ' + esc(linked[p.id]) + '</b>' : (p.role === 'trainer' ? '이름 미연결' : '')) + '</small>' + info + '</span><span class="act">' +
            (me ? '<span>' + lab[p.role] + '</span>' :
              '<select data-id="' + esc(p.id) + '" aria-label="' + esc(p.email) + ' 권한">' + ['pending', 'trainer', 'desk', 'admin'].map(function (k) { return '<option value="' + k + '"' + (k === p.role ? ' selected' : '') + '>' + lab[k] + '</option>'; }).join('') + '</select>' +
              (p.role === 'pending' && extra ? '<button type="button" class="rej" data-rej="' + esc(p.id) + '" data-em="' + esc(p.email) + '">승인 거절</button>' : '')) + '</span></li>';
        }).join('') + '</ul>';
    } else {
      var q = await sb.from('login_log').select('email,kind,device,at').order('at', { ascending: false }).limit(200);
      var logs = q.data || [], who = accounts.who || '';
      var ems = []; logs.forEach(function (l) { if (l.email && ems.indexOf(l.email) < 0) ems.push(l.email); });
      if (who) logs = logs.filter(function (l) { return l.email === who; });
      body = q.error ? '<p style="color:#c2410c">로그인 이력을 쓰려면 supabase/update-accounts.sql 을 한 번 실행해 주세요.</p>' :
        '<p>최근 200건이에요. 비밀번호로 로그인한 때와, 저장된 로그인으로 30분 넘게 쉬었다가 다시 들어온 때가 남아요. 1년 지난 기록은 자동으로 지워져요.</p>' +
        '<label style="display:flex;gap:6px;align-items:center;margin-bottom:8px;font-size:13px">계정 <select id="ptLogWho"><option value="">전체</option>' + ems.map(function (e) { return '<option' + (e === who ? ' selected' : '') + '>' + esc(e) + '</option>'; }).join('') + '</select></label>' +
        (logs.length ? '<table><thead><tr><th>시각</th><th>계정</th><th>방법</th><th>기기</th></tr></thead><tbody>' + logs.map(function (l) {
          return '<tr><td style="white-space:nowrap">' + when(l.at) + '</td><td style="word-break:break-all">' + esc(l.email || '(지운 계정)') + '</td><td style="white-space:nowrap">' + (l.kind === 'login' ? '로그인' : '접속') + '</td><td>' + esc(l.device || '') + '</td></tr>';
        }).join('') + '</tbody></table>' : '<p>아직 기록이 없어요.</p>');
    }
    var n = el('<div id="ptAcc"><div class="box">' + head + body + '<div style="text-align:right;margin-top:12px"><button type="button" id="ptAccX">닫기</button></div></div></div>');
    document.body.appendChild(n);
    n.querySelector('#ptAccX').onclick = function () { n.remove(); topBar(); };
    n.addEventListener('click', function (e) { if (e.target === n) { n.remove(); topBar(); } });
    n.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { accounts(b.dataset.tab); }; });
    var w = n.querySelector('#ptLogWho'); if (w) w.onchange = function () { accounts.who = w.value; accounts('log'); };
    n.querySelectorAll('select[data-id]').forEach(function (s) {
      s.onchange = async function () {
        var u = await sb.from('profiles').update({ role: s.value }).eq('id', s.dataset.id);
        if (u.error) { alertBox('바꾸지 못했어요: ' + u.error.message); return; }
        accounts('acc');
      };
    });
    n.querySelectorAll('[data-rej]').forEach(function (b) {
      b.onclick = async function () {
        if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '정말 지울까요? 한 번 더'; setTimeout(function () { if (b.isConnected) { b.dataset.sure = ''; b.textContent = '승인 거절'; } }, 4000); return; }
        b.disabled = true;
        var x = await sb.rpc('admin_reject_user', { target: b.dataset.rej });
        if (x.error) { b.disabled = false; alertBox('지우지 못했어요: ' + x.error.message); return; }
        alertBox(b.dataset.em + ' 가입을 거절하고 지웠어요');
        accounts('acc');
      };
    });
  }
  function alertBox(t) { var n = el('<div style="position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:1001;background:#15171b;color:#fff;padding:10px 16px;border-radius:999px;font-size:14px"></div>'); n.textContent = t; document.body.appendChild(n); setTimeout(function () { n.remove(); }, 3500); }

  // ---------- 로그인 준비 ----------
  var ready = new Promise(function (resolve) {
    if (!sb) {
      showScreen('<h2>설정이 필요해요</h2><p>config.js 파일에 Supabase 프로젝트 주소(url)와 anon 키(anonKey)를 넣어 주세요. 자세한 방법은 README를 보세요.</p>');
      return;
    }
    var recovering = /type=recovery/.test(location.hash);
    sb.auth.onAuthStateChange(function (ev, s) {
      session = s;
      if (ev === 'PASSWORD_RECOVERY') newPasswordScreen(resolve);
    });
    sb.auth.getSession().then(function (r) {
      session = r.data.session;
      if (recovering) return;
      if (session) afterLogin(resolve); else loginScreen(resolve);
    });
  });

  // ---------- 데이터: Firestore 비슷한 인터페이스 ----------
  var cache = {};      // collection -> { id: data }
  var loading = {};    // collection -> Promise
  var subs = {};       // collection -> Set(listener)
  var channel = null;
  var chanGen = 0, reconnectTimer = null, reconnectAttempt = 0, needsCatchup = false;
  var seqCounter = 0;   // 로컬 쓰기마다 1씩 증가 (옛 조회 응답이 새 쓰기를 덮지 않게)
  var pending = {};     // collection -> { id: true }  진행 중인 쓰기
  var lastWrite = {};   // collection -> { id: { seq, at, updatedAt } }
  var activeFetches = {}; // collection -> [{ dirty:Set, started }] 진행 중인 조회
  var refetching = null, refetchQueued = false;

  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function docSnap(id, data) { return { id: id, exists: data != null, data: function () { return clone(data); }, metadata: { fromCache: false } }; }

  function errCode(e) {
    var m = (e && (e.message || '')) + ' ' + (e && e.code || '');
    if ((e && e.code) === 'unauthenticated') return 'unauthenticated';
    if (/row-level security|42501|permission/i.test(m)) return 'invalid_argument';
    if (/quota|too large|413/i.test(m)) return 'quota_exceeded';
    return 'unavailable';
  }
  function retryable(e) {
    var m = String((e && e.message) || e || '');
    if (/row-level security|42501|permission|quota|too large|413|invalid|violat|duplicate|23505|22P02/i.test(m)) return false;
    return /failed to fetch|network|timeout|timed out|abort|load failed|unavailable|fetch|econn|socket|offline|5\d\d/i.test(m) || !(e && e.code);
  }
  async function withRetry(fn) {
    var waits = [400, 1200];
    for (var i = 0; ; i++) {
      try { return await fn(); }
      catch (e) { if (i >= waits.length || !retryable(e)) throw e; await sleep(waits[i]); }
    }
  }

  function beginFetch(c) {
    var tr = { dirty: new Set(), started: seqCounter };
    var p = pending[c] || {};
    Object.keys(p).forEach(function (id) { tr.dirty.add(id); });   // 조회 시작 때 이미 쓰기 중이던 문서
    (activeFetches[c] = activeFetches[c] || []).push(tr);
    return tr;
  }
  function endFetch(c, tr) {
    var a = activeFetches[c]; if (!a) return;
    var i = a.indexOf(tr); if (i >= 0) a.splice(i, 1);
    if (!a.length) delete activeFetches[c];
  }
  function markDirty(c, id) {
    (activeFetches[c] || []).forEach(function (tr) { tr.dirty.add(id); });
  }
  function isProtected(c, id, tr) {
    return tr.dirty.has(id) || !!(pending[c] && pending[c][id]) || !!(lastWrite[c] && lastWrite[c][id] && lastWrite[c][id].seq > tr.started);
  }
  function pruneWrites(now) {
    Object.keys(lastWrite).forEach(function (c) {
      var m = lastWrite[c];
      Object.keys(m).forEach(function (id) { if (now - m[id].at > 60000) delete m[id]; });
      if (!Object.keys(m).length) delete lastWrite[c];
    });
  }
  function mergeInto(c, fetched, tr) {
    var cur = cache[c] || {}, next = {};
    Object.keys(fetched).forEach(function (id) {
      if (isProtected(c, id, tr)) { if (cur[id] !== undefined) next[id] = cur[id]; }
      else next[id] = fetched[id];
    });
    Object.keys(cur).forEach(function (id) {
      if (!(id in next) && isProtected(c, id, tr)) next[id] = cur[id];
    });
    cache[c] = next;
  }

  async function fetchCollection(c) {
    var out = {}, from = 0, step = 1000;
    for (;;) {
      var r = await sb.from('docs').select('id,data').eq('collection', c).range(from, from + step - 1);
      if (r.error) throw r.error;
      r.data.forEach(function (row) { out[row.id] = row.data; });
      if (r.data.length < step) break;
      from += step;
    }
    return out;
  }
  async function fetchTracked(c) {
    var tr = beginFetch(c);
    try { return { data: await fetchCollection(c), tracker: tr }; }
    catch (e) { endFetch(c, tr); throw e; }
  }
  function applyFetch(c, res) {
    try { mergeInto(c, res.data, res.tracker); } finally { endFetch(c, res.tracker); }
  }

  async function loadCollection(c, waits) {
    waits = waits || [500, 1500];
    for (var i = 0; ; i++) {
      try {
        var res = await fetchTracked(c);
        applyFetch(c, res);
        return cache[c];
      } catch (e) {
        if (i >= waits.length) throw e;
        await sleep(waits[i]);
      }
    }
  }

  function ensure(c) {
    if (!(c in cache)) cache[c] = {};
    if (!loading[c]) {
      loading[c] = loadCollection(c);
      loading[c].catch(function () { delete loading[c]; });
    }
    return loading[c];
  }

  function notify(c) { (subs[c] || new Set()).forEach(function (l) { try { l(); } catch (e) { console.error(e); } }); }

  async function refetchCollection(c) {
    var res;
    try { res = await fetchTracked(c); } catch (_) { return false; }
    applyFetch(c, res);
    pruneWrites(Date.now());
    notify(c);
    return true;
  }

  function startRealtime() {
    if (channel || !sb) return;
    var gen = ++chanGen;
    var ch = sb.channel('pt-docs');
    channel = ch;
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, function (p) {
      var row = p.eventType === 'DELETE' ? p.old : p.new;
      if (!row || !row.collection) return;
      var c = row.collection; if (!(c in cache)) return;
      var id = row.id;
      if (pending[c] && pending[c][id]) return;                           // 내 쓰기가 진행 중이면 옛 이벤트 무시
      var lw = lastWrite[c] && lastWrite[c][id];
      if (lw && row.updated_at && lw.updatedAt && String(row.updated_at) < String(lw.updatedAt)) return; // 내 쓰기보다 오래된 이벤트
      if (p.eventType === 'DELETE') delete cache[c][id]; else cache[c][id] = row.data;
      notify(c);
    }).subscribe(function (status) {
      if (gen !== chanGen) return;
      if (status === 'SUBSCRIBED') {
        reconnectAttempt = 0;
        if (needsCatchup) { needsCatchup = false; refetchAll(); }
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        scheduleReconnect();
      }
    });
  }
  function scheduleReconnect() {
    if (reconnectTimer) return;
    needsCatchup = true;
    var wait = Math.min(30000, 2000 * Math.pow(2, Math.min(reconnectAttempt, 4)));
    reconnectAttempt++;
    var old = channel;
    channel = null; chanGen++;
    if (old) { try { sb.removeChannel(old); } catch (_) {} }
    reconnectTimer = setTimeout(function () {
      reconnectTimer = null;
      startRealtime();
    }, wait);
  }

  // 화면을 다시 열거나 인터넷이 다시 연결되면 최신 내용으로 맞춥니다. (동시 호출은 한 번으로 합칩니다)
  function refetchAll() {
    if (refetching) { refetchQueued = true; return refetching; }
    refetching = (async function () {
      try {
        do {
          refetchQueued = false;
          var cs = Object.keys(cache);
          for (var i = 0; i < cs.length; i++) await refetchCollection(cs[i]);
        } while (refetchQueued);
      } finally { refetching = null; }
    })();
    return refetching;
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && session) refetchAll(); });
  window.addEventListener('online', function () { if (session) refetchAll(); });

  function match(data, f) {
    if (!f) return true;
    var v = data && data[f.field], w = f.value;
    switch (f.op) {
      case '==': return v === w; case '!=': return v !== w;
      case '>': return v > w; case '>=': return v >= w;
      case '<': return v < w; case '<=': return v <= w;
      default: return true;
    }
  }

  function listen(c, build, cb, err) {
    var alive = true;
    var fire = function () { if (alive) cb(build(cache[c] || {})); };
    (subs[c] = subs[c] || new Set()).add(fire);
    ensure(c).then(function () { startRealtime(); fire(); }, function (e) {
      if (err) err({ code: errCode(e), message: e.message });
      // 일시적 연결 오류라면 5초 뒤 조용히 한 번 더 불러옵니다.
      setTimeout(function () {
        if (!alive || !(subs[c] && subs[c].size)) return;
        ensure(c).then(function () { startRealtime(); notify(c); }, function () {});
      }, 5000);
    });
    return function () { alive = false; subs[c].delete(fire); };
  }

  function collection(c, filter) {
    return {
      where: function (field, op, value) { return collection(c, { field: field, op: op, value: value }); },
      onSnapshot: function (cb, err) {
        return listen(c, function (m) {
          return { docs: Object.keys(m).filter(function (id) { return match(m[id], filter); }).map(function (id) { return docSnap(id, m[id]); }) };
        }, cb, err);
      }
    };
  }

  async function ensureSession() {
    if (session && session.user && session.user.id) return session;
    try { var r = await sb.auth.getSession(); session = (r && r.data && r.data.session) || null; } catch (_) {}
    if (!session || !session.user || !session.user.id) {
      var e = new Error('로그인이 풀렸어요. 페이지를 새로고침한 뒤 다시 로그인해 주세요.');
      e.code = 'unauthenticated';
      throw e;
    }
    return session;
  }
  function markPending(c, id) {
    (pending[c] = pending[c] || {})[id] = true;
    markDirty(c, id);
  }
  function touchWrite(c, id, updatedAt) {
    seqCounter++;
    (lastWrite[c] = lastWrite[c] || {})[id] = { seq: seqCounter, at: Date.now(), updatedAt: updatedAt || '' };
  }
  function unmarkPending(c, id) {
    if (pending[c]) { delete pending[c][id]; if (!Object.keys(pending[c]).length) delete pending[c]; }
  }

  function doc(path) {
    var i = path.indexOf('/'), c = path.slice(0, i), id = path.slice(i + 1);
    return {
      onSnapshot: function (cb, err) {
        return listen(c, function (m) { return docSnap(id, m[id] == null ? null : m[id]); }, cb, err);
      },
      set: async function (data) {
        var s = await ensureSession();
        var snap = clone(data), updatedAt = new Date().toISOString();
        var had = !!(cache[c] && Object.prototype.hasOwnProperty.call(cache[c], id));
        var prev = had ? cache[c][id] : undefined;
        markPending(c, id); touchWrite(c, id, updatedAt);
        if (!(c in cache)) cache[c] = {};
        cache[c][id] = snap; notify(c);   // 진행 중 조회·옛 이벤트가 덮어쓰지 않게 미리 반영
        try {
          await withRetry(async function () {
            var r = await sb.from('docs').upsert({ collection: c, id: id, data: data, updated_at: updatedAt, updated_by: s.user.id }, { onConflict: 'collection,id' });
            if (r.error) throw r.error;
          });
        } catch (e) {
          if (had) cache[c][id] = prev; else delete cache[c][id];   // 실패하면 화면 상태를 되돌립니다
          notify(c);
          throw { code: errCode(e), message: (e && e.message) || String(e) };
        } finally { unmarkPending(c, id); }
      },
      delete: async function () {
        await ensureSession();
        var had = !!(cache[c] && Object.prototype.hasOwnProperty.call(cache[c], id));
        var prev = had ? cache[c][id] : undefined;
        markPending(c, id); touchWrite(c, id, '');
        if (cache[c]) delete cache[c][id];
        notify(c);
        try {
          await withRetry(async function () {
            var r = await sb.from('docs').delete().eq('collection', c).eq('id', id);
            if (r.error) throw r.error;
          });
        } catch (e) {
          if (had) { if (!(c in cache)) cache[c] = {}; cache[c][id] = prev; }
          notify(c);
          throw { code: errCode(e), message: (e && e.message) || String(e) };
        } finally { unmarkPending(c, id); }
      }
    };
  }

  var dbApi = { doc: doc, collection: function (c) { return collection(c, null); }, resync: function (c) { return refetchCollection(c); } };

  var userApi = {
    id: async function () { return session.user.id; },
    can: async function (perm) { return perm === 'data.write' ? (profile.role === 'admin' || profile.role === 'trainer' || profile.role === 'desk') : true; },
    role: async function () { return profile.role; },
    canEdit: async function () { return profile.role === 'admin'; }
  };

  window.claude = {
    use: async function (name) {
      await ready;
      if (name === 'db') return dbApi;
      if (name === 'user') return userApi;
      return null;
    }
  };
})();
