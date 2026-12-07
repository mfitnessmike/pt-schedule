// Supabase 연결 어댑터: 앱이 쓰던 claude.use('db') / claude.use('user')를 Supabase로 바꿔 줘요.
(function () {
  const P = window.PT_CONFIG; const C = window.APP_CONFIG || (P ? { SUPABASE_URL: P.url, SUPABASE_ANON_KEY: P.anonKey } : {});
  const css = `
  #auth{position:fixed;inset:0;z-index:100;background:var(--bg,#fff);display:flex;align-items:center;justify-content:center;padding:20px}
  #auth .box{width:100%;max-width:360px;display:grid;gap:12px}
  #auth h1{font-size:22px;margin:0 0 4px}
  #auth input{width:100%;min-height:46px;border:1px solid #d5d8dd;border-radius:10px;padding:0 12px;font-size:16px;background:transparent;color:inherit}
  #auth button{min-height:46px;border-radius:10px;border:1px solid #111;font-size:15px;font-weight:600;cursor:pointer;background:transparent;color:inherit}
  #auth button.pri{background:#111;color:#fff}
  #auth .msg{font-size:14px;color:#c0392b;min-height:1em;margin:0}
  #auth .mut{font-size:13px;color:#7a7f87;margin:0}
  #auth .sw{background:none;border:none;min-height:auto;font-weight:500;text-decoration:underline;color:#7a7f87;width:auto;justify-self:center;white-space:nowrap;padding:6px}
  #acct{position:fixed;right:10px;top:8px;z-index:60;display:flex;gap:6px;align-items:center;font-size:12px;color:#7a7f87}
  @media (max-width:700px){#acct{position:static;justify-content:flex-end;padding:8px 12px 0}}
  #acct button{font-size:12px;border:1px solid #d5d8dd;background:var(--bg,#fff);color:inherit;border-radius:8px;padding:4px 8px;cursor:pointer}
  #adlg{border:none;border-radius:16px;padding:20px;max-width:520px;width:94vw}
  #adlg table{width:100%;border-collapse:collapse;font-size:14px}#adlg td,#adlg th{padding:8px 4px;border-bottom:1px solid #e5e7eb;text-align:left}
  #adlg button{border:1px solid #d5d8dd;border-radius:8px;padding:5px 9px;cursor:pointer;background:transparent;color:inherit}
  #adlg button.pri{background:#111;color:#fff;border-color:#111}
  @media (prefers-color-scheme:dark){#auth button.pri,#adlg button.pri{background:#fff;color:#111}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  let resolveReady; const ready = new Promise(r => (resolveReady = r));
  window.claude = { use: async (n) => { await ready; if (n === 'db') return db; if (n === 'user') return user; throw new Error('unknown capability'); } };

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function authBox(html) {
    let el = document.getElementById('auth');
    if (!el) { el = document.createElement('div'); el.id = 'auth'; document.body.appendChild(el); }
    el.innerHTML = `<div class="box">${html}</div>`; el.hidden = false; return el;
  }
  const hideAuth = () => { const el = document.getElementById('auth'); if (el) el.hidden = true; };

  if (!window.supabase || !C.SUPABASE_URL || /여기에/.test(C.SUPABASE_URL)) {
    const go = () => authBox(`<h1>설정이 아직 안 됐어요</h1><p class="mut">config.js에 Supabase 주소와 anon 키를 넣어 주세요.${window.supabase ? '' : ' (Supabase 라이브러리를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.)'}</p>`);
    if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
    return;
  }
  const sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY);
  window.__sb = sb;
  let session = null, profile = null;

  // ---------- db (Firestore 비슷한 모양으로) ----------
  const colOf = p => p.split('/')[0], idOf = p => p.split('/').slice(1).join('/');
  const cache = {}, loaded = {}, subs = [];
  let channel = null;
  const mapOf = col => cache[col] || (cache[col] = new Map());
  const META = { fromCache: false, hasPendingWrites: false };
  const snapDoc = r => ({ id: idOf(r.path), exists: true, data: () => r.data, metadata: META });
  function fire(s) {
    const m = mapOf(s.col);
    if (s.path) { const r = m.get(s.path); s.cb(r ? snapDoc(r) : { id: idOf(s.path), exists: false, data: () => undefined, metadata: META }); return; }
    let rows = [...m.values()];
    if (s.where) {
      const [f, o, v] = s.where;
      rows = rows.filter(r => { const x = r.data && r.data[f]; return o === '>=' ? x >= v : o === '<=' ? x <= v : o === 'in' ? v.includes(x) : x === v; });
    }
    s.cb({ docs: rows.map(snapDoc), metadata: META, empty: !rows.length, size: rows.length });
  }
  const emit = col => subs.filter(s => s.col === col).forEach(s => { try { fire(s); } catch (e) { console.error(e); } });
  function load(col) {
    if (!loaded[col]) loaded[col] = (async () => {
      const m = mapOf(col); let from = 0;
      for (;;) {
        const { data, error } = await sb.from('docs').select('id,data').eq('collection', col).range(from, from + 999);
        if (error) { loaded[col] = null; throw error; }
        data.forEach(r => { const p = col + '/' + r.id; m.set(p, { path: p, data: r.data }); }); if (data.length < 1000) break; from += 1000;
      }
    })();
    return loaded[col];
  }
  function ensureChannel() {
    if (channel) return;
    channel = sb.channel('docs-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, pl => {
        const r = pl.eventType === 'DELETE' ? pl.old : pl.new; if (!r || !r.collection || r.id == null) return;
        const col = r.collection, p = col + '/' + r.id, m = mapOf(col);
        if (pl.eventType === 'DELETE') m.delete(p); else m.set(p, { path: p, data: r.data });
        emit(col);
      })
      .subscribe(status => {
        // 연결이 끊겼다 다시 붙으면 빠진 변경이 없도록 다시 불러와요.
        if (status === 'SUBSCRIBED' && channel._was) Object.keys(loaded).forEach(col => { loaded[col] = null; load(col).then(() => emit(col)).catch(() => {}); });
        if (status === 'SUBSCRIBED') channel._was = true;
      });
  }
  function listen(s, err) {
    subs.push(s); ensureChannel();
    load(s.col).then(() => fire(s)).catch(e => { console.error('load failed', s.col, e && e.message); err && err(e); });
    return () => { const i = subs.indexOf(s); if (i >= 0) subs.splice(i, 1); };
  }
  function mapErr(e) {
    const x = new Error(e.message || '저장 실패');
    x.code = (e.code === '42501' || /row-level security|permission/i.test(e.message || '')) ? 'invalid_argument' : (e.code || 'unknown');
    return x;
  }
  const db = {
    collection(col) {
      return {
        where: (f, o, v) => ({ onSnapshot: (cb, err) => listen({ col, where: [f, o, v], cb }, err) }),
        onSnapshot: (cb, err) => listen({ col, cb }, err)
      };
    },
    doc(path) {
      const col = colOf(path);
      return {
        onSnapshot: (cb, err) => listen({ col, path, cb }, err),
        async set(data) {
          const { error } = await sb.from('docs').upsert({ collection: col, id: idOf(path), data, updated_by: session.user.id, updated_at: new Date().toISOString() }, { onConflict: 'collection,id' });
          if (error) throw mapErr(error);
          mapOf(col).set(path, { path, data }); emit(col);
        },
        async delete() {
          const { error } = await sb.from('docs').delete().eq('collection', col).eq('id', idOf(path));
          if (error) throw mapErr(error);
          mapOf(col).delete(path); emit(col);
        }
      };
    }
  };
  const user = {
    id: async () => session.user.id,
    canEdit: async () => !!(profile && profile.approved && profile.role === 'admin'),
    can: async () => !!(profile && profile.approved)
  };

  // ---------- 로그인 화면 ----------
  function showLogin(mode, msg) {
    const signup = mode === 'signup';
    const el = authBox(`<h1>${signup ? '계정 만들기' : '로그인'}</h1>
      <p class="mut">${signup ? '가입하면 원장님이 승인한 뒤부터 쓸 수 있어요.' : 'PT 일일 스케줄'}</p>
      <form id="af" style="display:grid;gap:10px">
        ${signup ? '<input id="an" placeholder="이름 (예: 김용건)" autocomplete="name" required>' : ''}
        <input id="ae" type="email" placeholder="이메일" autocomplete="email" required>
        <input id="ap" type="password" placeholder="비밀번호 (6자 이상)" minlength="6" autocomplete="${signup ? 'new-password' : 'current-password'}" required>
        <button class="pri" type="submit">${signup ? '가입하기' : '로그인'}</button>
      </form>
      <p class="msg" id="am">${esc(msg || '')}</p>
      <button class="sw" id="asw" type="button">${signup ? '이미 계정이 있어요 → 로그인' : '처음이에요 → 계정 만들기'}</button>`);
    el.querySelector('#asw').onclick = () => showLogin(signup ? 'login' : 'signup');
    el.querySelector('#af').onsubmit = async e => {
      e.preventDefault();
      const email = el.querySelector('#ae').value.trim(), pw = el.querySelector('#ap').value, am = el.querySelector('#am');
      const btn = el.querySelector('button[type=submit]'); btn.disabled = true; am.textContent = '';
      try {
        if (signup) {
          const name = el.querySelector('#an').value.trim();
          const { data, error } = await sb.auth.signUp({ email, password: pw, options: { data: { name } } });
          if (error) throw error;
          if (!data.session) { showLogin('login', '가입 확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요.'); return; }
        } else {
          const { error } = await sb.auth.signInWithPassword({ email, password: pw });
          if (error) throw error;
        }
      } catch (err) {
        const m = String(err.message || err);
        am.textContent = /Invalid login/i.test(m) ? '이메일 또는 비밀번호가 맞지 않아요.' : /already registered/i.test(m) ? '이미 가입된 이메일이에요. 로그인해 주세요.' : /Email not confirmed/i.test(m) ? '가입 확인 메일의 링크를 먼저 눌러 주세요.' : m;
      } finally { btn.disabled = false; }
    };
  }
  function showPending() {
    const el = authBox(`<h1>승인을 기다리고 있어요</h1><p class="mut">${esc(profile?.name || session.user.email)} 계정이 만들어졌어요. 원장님이 승인하면 바로 쓸 수 있어요.</p>
      <button class="pri" id="ar" type="button">승인됐는지 다시 확인</button><button id="ao" type="button">로그아웃</button>`);
    el.querySelector('#ar').onclick = () => start(true);
    el.querySelector('#ao').onclick = () => sb.auth.signOut().then(() => location.reload());
  }
  function acctBar() {
    let bar = document.getElementById('acct');
    if (!bar) { bar = document.createElement('div'); bar.id = 'acct'; document.body.prepend(bar); }
    const admin = profile.role === 'admin';
    bar.innerHTML = `<span>${esc(profile.name || session.user.email)}${admin ? ' · 원장' : ''}</span>${admin ? '<button id="aac" type="button">계정 승인</button>' : ''}<button id="aout" type="button">로그아웃</button>`;
    bar.querySelector('#aout').onclick = () => sb.auth.signOut().then(() => location.reload());
    if (admin) bar.querySelector('#aac').onclick = openAccounts;
  }
  async function openAccounts() {
    let d = document.getElementById('adlg');
    if (!d) { d = document.createElement('dialog'); d.id = 'adlg'; document.body.appendChild(d); }
    const render = async () => {
      const { data, error } = await sb.from('profiles').select('*').order('created_at');
      if (error) { d.innerHTML = `<p>${esc(error.message)}</p><button onclick="this.closest('dialog').close()">닫기</button>`; return; }
      d.innerHTML = `<h3 style="margin:0 0 6px">계정 승인</h3><p style="margin:0 0 10px;font-size:13px;color:#7a7f87">가입한 사람이 여기 나와요. 승인해야 스케줄을 보고 쓸 수 있어요.</p>
        <table><thead><tr><th>이름</th><th>이메일</th><th>상태</th><th></th></tr></thead><tbody>${data.map(p => `<tr><td>${esc(p.name || '-')}</td><td style="word-break:break-all">${esc(p.email)}</td><td>${p.role === 'admin' ? '원장' : p.approved ? '승인됨' : '<b>대기</b>'}</td><td style="white-space:nowrap">${p.id === session.user.id ? '' : p.approved ? `<button data-x="${p.id}">승인 취소</button>` : `<button class="pri" data-ok="${p.id}">승인</button>`}</td></tr>`).join('')}</tbody></table>
        <div style="text-align:right;margin-top:12px"><button id="acl">닫기</button></div>`;
      d.querySelector('#acl').onclick = () => d.close();
      d.querySelectorAll('[data-ok],[data-x]').forEach(b => b.onclick = async () => {
        const id = b.dataset.ok || b.dataset.x; b.disabled = true;
        const { error } = await sb.from('profiles').update({ role: b.dataset.ok ? 'trainer' : 'pending' }).eq('id', id); if (error) alert(error.message); render();
      });
    };
    d.innerHTML = '<p>불러오는 중…</p>'; if (!d.open) d.showModal(); render();
  }
  let started = false;
  async function start(recheck) {
    const { data } = await sb.auth.getSession(); session = data.session;
    if (!session) { showLogin('login'); return; }
    const { data: p, error } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
    if (error || !p) { authBox(`<h1>계정 정보를 불러오지 못했어요</h1><p class="mut">${esc(error ? error.message : 'setup.sql을 실행했는지 확인해 주세요.')}</p><button id="ao" type="button">로그아웃</button>`).querySelector('#ao').onclick = () => sb.auth.signOut().then(() => location.reload()); return; }
    profile = p;
    if (!p.approved) { showPending(); return; }
    hideAuth(); acctBar();
    if (!started) { started = true; resolveReady(); } else if (recheck) location.reload();
  }
  sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN' && !started) start(); if (ev === 'SIGNED_OUT') location.reload(); });
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', () => start());
})();
