/* =====================================================================
   반 대항 축구대회 승부예측 — app.js (기능 코드)
   ⚠ 디자인은 index.html의 CSS만 바꾸면 됨. 이 파일은 건드리지 않기!
   ===================================================================== */

/* =========================================================
   1. 설정
   ========================================================= */
const CFG = {
  // Firebase 콘솔 > 프로젝트 설정 > 내 앱(웹)에서 복사해서 붙여넣기.
  // 비워 두면 "체험 모드"(이 기기에만 저장, 보안 없음)로 돌아감.
  firebase: {
    apiKey: 'AIzaSyA5_s4EpmLq6u2TKBaydAITgTbJkOtiul0',
    authDomain: 'sunduck-cup-2027.firebaseapp.com',
    projectId: 'sunduck-cup-2027',
    storageBucket: 'sunduck-cup-2027.firebasestorage.app',
    messagingSenderId: '86645597628',
    appId: '1:86645597628:web:47291e2809d63ece0737b9'
  },
  // 학교 구글 계정만 받으려면 도메인 적기 (예: 'sen.go.kr'). 비우면 모든 구글 계정 허용.
  // ⚠ 여기를 바꾸면 firestore.rules의 allowedDomain()도 똑같이 바꾸기
  allowedDomain: '',
  // App Check용 reCAPTCHA v3 사이트 키 (봇·스크립트 차단). 강력 추천.
  recaptchaKey: '',
  sdk: '10.12.2',

  grades: [1, 2, 3],
  classes: 11,
  openHours: 48,            // ⚠ firestore.rules 안의 숫자(48h)와 꼭 같게
  closeMin: 10,             // ⚠ firestore.rules 안의 숫자(10m)와 꼭 같게
  start: [2027, 3, 12],     // 첫 경기 날짜 (월은 0부터: 3 = 4월)
  slots: ['12:50', '16:40'],
  demoPin: '0000',          // 체험 모드 전용 (실제 모드에선 안 씀)
  pts: { win: 10, exact: 20 },
  roundNames: ['1라운드', '8강', '4강', '결승'],
  realPairs: [1, 3, 6]
};
const FB_MODE = !!(CFG.firebase.apiKey && CFG.firebase.projectId);

// 포메이션: [포지션, 가로%(왼→오), 세로%(우리 골대 0 → 상대 골대 100)]
const FORM = {
  '4-3-3': [['GK', 50, 7], ['LB', 14, 27], ['CB', 37, 22], ['CB', 63, 22], ['RB', 86, 27], ['CM', 28, 50], ['CM', 50, 45], ['CM', 72, 50], ['LW', 18, 77], ['ST', 50, 84], ['RW', 82, 77]],
  '4-4-2': [['GK', 50, 7], ['LB', 14, 27], ['CB', 37, 22], ['CB', 63, 22], ['RB', 86, 27], ['LM', 14, 52], ['CM', 38, 48], ['CM', 62, 48], ['RM', 86, 52], ['ST', 36, 80], ['ST', 64, 80]],
  '4-2-3-1': [['GK', 50, 7], ['LB', 14, 27], ['CB', 37, 22], ['CB', 63, 22], ['RB', 86, 27], ['DM', 38, 41], ['DM', 62, 41], ['LAM', 18, 64], ['CAM', 50, 62], ['RAM', 82, 64], ['ST', 50, 85]],
  '3-5-2': [['GK', 50, 7], ['CB', 25, 23], ['CB', 50, 20], ['CB', 75, 23], ['LWB', 10, 52], ['CM', 32, 48], ['DM', 50, 40], ['CM', 68, 48], ['RWB', 90, 52], ['ST', 36, 80], ['ST', 64, 80]],
  '8인 3-3-1': [['GK', 50, 7], ['DF', 22, 27], ['DF', 50, 23], ['DF', 78, 27], ['MF', 22, 54], ['MF', 50, 50], ['MF', 78, 54], ['FW', 50, 82]],
  '7인 2-3-1': [['GK', 50, 7], ['DF', 32, 27], ['DF', 68, 27], ['MF', 18, 55], ['MF', 50, 50], ['MF', 82, 55], ['FW', 50, 82]],
  '6인 2-2-1': [['GK', 50, 7], ['DF', 30, 28], ['DF', 70, 28], ['MF', 30, 56], ['MF', 70, 56], ['FW', 50, 82]],
  '5인 1-2-1': [['GK', 50, 7], ['DF', 50, 28], ['MF', 20, 54], ['MF', 80, 54], ['FW', 50, 82]]
};

/* =========================================================
   2. 도우미
   ========================================================= */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const DOW = '일월화수목금토';
const fmt = ms => { const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()}(${DOW[d.getDay()]}) ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const dur = ms => {
  ms = Math.max(0, ms);
  const s = Math.floor(ms / 1000), D = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return (D ? D + '일 ' : '') + pad(h) + ':' + pad(m) + ':' + pad(x);
};
const toInput = ms => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const full = t => { if (!t) return '미정'; const [g, c] = String(t).split('-'); return esc(`${g}학년 ${c}반`); };
const short = t => t ? esc(String(t).split('-')[1] + '반') : '미정';
const sidLabel = sid => { const s = String(sid); return esc(`${s[0]}학년 ${+s.slice(1, 3)}반`); };
const num = v => v === '' || v == null ? null : parseInt(v, 10);
const clone = o => JSON.parse(JSON.stringify(o));
const nowMs = () => Date.now() + DB.offset;

function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function shuffle(a, r) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/* =========================================================
   3. 대진표 (학년별 11팀, 16자리, 부전승 5개)
      팀 id "학년-반", 경기 id "학년-라운드-번호"
   ========================================================= */
const M = {}, GR = {};
for (const g of CFG.grades) {
  const teams = shuffle(Array.from({ length: CFG.classes }, (_, i) => `${g}-${i + 1}`), rng(g * 7919));
  const rounds = [[]];
  let k = 0;
  for (let p = 0; p < 8; p++) {
    const real = CFG.realPairs.includes(p);
    rounds[0].push({ id: `${g}-0-${p}`, g, r: 0, i: p, a: teams[k++], b: real ? teams[k++] : null, bye: !real });
  }
  for (let r = 1; r < 4; r++) rounds.push(Array.from({ length: 8 >> r }, (_, i) => ({ id: `${g}-${r}-${i}`, g, r, i, bye: false })));
  GR[g] = rounds;
  rounds.flat().forEach(m => M[m.id] = m);
}
const kid = (m, j) => M[`${m.g}-${m.r - 1}-${m.i * 2 + j}`];
const ORDER = [];
for (let r = 0; r < 4; r++) {
  const per = CFG.grades.map(g => GR[g][r].filter(m => !m.bye));
  const max = Math.max(...per.map(a => a.length));
  for (let i = 0; i < max; i++) per.forEach(a => a[i] && ORDER.push(a[i]));
}
const REAL = ORDER;
const BASE = {};
{
  const d = new Date(...CFG.start);
  let n = 0;
  while (n < ORDER.length) {
    const wd = d.getDay();
    if (wd !== 0 && wd !== 6) for (const s of CFG.slots) {
      if (n >= ORDER.length) break;
      const [h, mi] = s.split(':').map(Number);
      BASE[ORDER[n++].id] = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, mi).getTime();
    }
    d.setDate(d.getDate() + 1);
  }
}

/* =========================================================
   4. 상태 (화면은 항상 DB만 보고 그림)
   ========================================================= */
const DB = {
  ready: false, offset: 0,
  pub: { matches: {}, results: {}, counts: {} },  // 서버 공개 데이터 (관리자만 수정 가능)
  teams: {},                           // 반별 라인업
  user: null,                          // { sid, name }
  needClaim: false, email: '', gateErr: '',  // 구글 로그인 후 학번 등록 전 상태
  admin: false,
  mine: {}                             // 내 예측 { 경기id: {...} }
};
const RES = () => DB.pub.results;
const kick = m => DB.pub.matches[m.id]?.t ?? BASE[m.id];

function winnerOf(m, res = RES()) { if (m.bye) return m.a; return res[m.id] ? res[m.id].w : null; }
function teamsOf(m, res = RES()) { return m.r === 0 ? [m.a, m.b] : [winnerOf(kid(m, 0), res), winnerOf(kid(m, 1), res)]; }
// 앞 경기 결과가 바뀌면 안 맞는 뒤 경기 결과 삭제
function cascade(res) {
  const removed = [];
  for (const g of CFG.grades) for (const arr of GR[g]) for (const m of arr) {
    const r = res[m.id];
    if (!r) continue;
    const [a, b] = teamsOf(m, res);
    if (r.a !== a || r.b !== b) { delete res[m.id]; removed.push(m.id); }
  }
  return removed;
}
// 서버 보안 규칙이 확인하는 경기 정보 (시간·두 팀)
function buildMatches(res, old) {
  const out = {};
  for (const m of REAL) {
    const [a, b] = teamsOf(m, res);
    out[m.id] = { t: old[m.id]?.t ?? BASE[m.id], a: a || null, b: b || null };
  }
  return out;
}
function status(m) {
  if (RES()[m.id]) return { s: 'done' };
  const [a, b] = teamsOf(m);
  if (!a || !b) return { s: 'tbd' };
  const t = kick(m), now = nowMs();
  const open = t - CFG.openHours * 3600e3, close = t - CFG.closeMin * 60e3;
  if (now < open) return { s: 'soon', until: open };
  if (now < close) return { s: 'open', until: close };
  return { s: 'closed' };
}
function gain(p, res) {
  if (!p || !res || p.pick !== res.w) return 0;
  let g = CFG.pts.win;
  if (p.sa != null && p.sa === res.sa && p.sb === res.sb) g += CFG.pts.exact;
  return g;
}
function checkPred(p, a, b) {
  if (p.pick !== a && p.pick !== b) throw new Error('이길 반을 골라 주세요.');
  if ((p.sa == null) !== (p.sb == null)) throw new Error('스코어는 두 칸 다 적거나 둘 다 비워 주세요.');
  if (p.sa != null) {
    if ([p.sa, p.sb].some(v => !Number.isInteger(v) || v < 0 || v > 20)) throw new Error('스코어는 0~20 사이로 적어 주세요.');
    if ((p.sa > p.sb && p.pick !== a) || (p.sb > p.sa && p.pick !== b)) throw new Error('고른 팀과 스코어가 안 맞아요.');
  }
}
const rankSort = (x, y) => y.pts - x.pts || y.hit - x.hit;

/* =========================================================
   5-A. 체험 모드 저장소 (Firebase 설정이 없을 때만)
   ========================================================= */
const NOMATCH = '학생회 명단의 학번·이름과 맞지 않거나, 이미 다른 계정이 등록한 학번이에요. 남이 내 학번을 쓴 것 같으면 학생회에 알려 주세요.';
const Demo = {
  key: 'sdfc-demo-v3', d: null,
  async init() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(this.key)); } catch (e) {}
    this.d = Object.assign({ pub: { matches: {}, results: {} }, teams: {}, preds: {}, roster: {}, sids: {}, users: {}, acct: null, admin: false, offset: 0 }, d || {});
    if (!Object.keys(this.d.pub.matches).length) this.d.pub.matches = buildMatches(this.d.pub.results, {});
    Object.assign(DB, { pub: this.d.pub, teams: this.d.teams, offset: this.d.offset });
    this.resume();
  },
  resume() {
    const a = this.d.acct, u = a && this.d.users[a];
    DB.admin = this.d.admin;
    DB.email = a || '';
    DB.user = u && this.d.sids[u.sid] === a ? { sid: u.sid, name: u.name } : null;
    DB.needClaim = !!a && !DB.user && !DB.admin;
    DB.mine = DB.user ? (this.d.preds[DB.user.sid] ||= {}) : {};
  },
  save() {
    Object.assign(this.d, { pub: DB.pub, teams: DB.teams, offset: DB.offset });
    try { localStorage.setItem(this.key, JSON.stringify(this.d)); } catch (e) {}
  },
  async loginGoogle() { this.d.acct = 'demo' + Math.floor(Math.random() * 9000 + 1000) + '@체험계정'; this.d.admin = false; this.resume(); this.save(); },
  async claim(sid, name) {
    const r = this.d.roster;
    if ((Object.keys(r).length && r[sid] !== name) || this.d.sids[sid]) throw new Error(NOMATCH);
    this.d.sids[sid] = this.d.acct;
    this.d.users[this.d.acct] = { sid, name };
    this.resume(); this.save();
  },
  async logout() { this.d.acct = null; this.d.admin = false; this.resume(); this.save(); },
  async adminLogin(pw) { if (pw !== CFG.demoPin) throw new Error('비밀번호가 달라요.'); this.d.admin = true; this.d.acct = null; this.resume(); this.save(); },
  async savePred(mid, p) {
    const [a, b] = teamsOf(M[mid]);
    checkPred(p, a, b);
    if (status(M[mid]).s !== 'open') throw new Error('예측 기간이 아니에요.');
    if (DB.mine[mid]) throw new Error('이미 예측한 경기예요.');
    DB.mine[mid] = { mid, sid: DB.user.sid, pick: p.pick, sa: p.sa, sb: p.sb, got: 0, at: nowMs() };
    this.save();
  },
  async tally(mid) {
    const o = {};
    for (const sid in this.d.preds) { const p = this.d.preds[sid][mid]; if (p) o[p.pick] = (o[p.pick] || 0) + 1; }
    return o;
  },
  async ranking() {
    const names = {};
    Object.values(this.d.users).forEach(u => names[u.sid] = u.name);
    const rows = Object.keys(this.d.preds).map(sid => {
      let pts = 0, hit = 0;
      for (const mid in this.d.preds[sid]) { const g = gain(this.d.preds[sid][mid], RES()[mid]); pts += g; if (g) hit++; }
      return { sid, name: names[sid] || '', pts, hit };
    }).sort(rankSort);
    const i = DB.user ? rows.findIndex(r => r.sid === DB.user.sid) : -1;
    return { top: rows.slice(0, 30), me: i >= 0 ? { ...rows[i], rank: i + 1 } : null };
  },
  async savePublic(pub) { DB.pub = pub; this.save(); },
  async saveTeams(t) { DB.teams = t; this.save(); },
  async recompute() { return 0; },
  async addRoster(rows) { rows.forEach(r => this.d.roster[r.sid] = r.name); this.save(); },
  async rosterCount() { return { roster: Object.keys(this.d.roster).length, claimed: Object.keys(this.d.sids).length }; },
  async unlink(sid) {
    const a = this.d.sids[sid];
    if (!a) throw new Error('등록되지 않은 학번이에요.');
    delete this.d.sids[sid]; delete this.d.users[a]; delete this.d.preds[sid];
    this.resume(); this.save();
  },
  async log() {},
  async logs() { return []; },
  async resetAll() { try { localStorage.removeItem(this.key); } catch (e) {} location.reload(); }
};

/* =========================================================
   5-B. 실제 모드 저장소 (Firebase) — 모든 권한 검사는 서버 규칙이 함
   ========================================================= */
const Fire = {
  async init() {
    const base = `https://www.gstatic.com/firebasejs/${CFG.sdk}/`;
    const [A, Au, F] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]);
    Object.assign(this, { Au, F });
    const app = A.initializeApp(CFG.firebase);
    if (CFG.recaptchaKey) {
      const AC = await import(base + 'firebase-app-check.js');
      AC.initializeAppCheck(app, { provider: new AC.ReCaptchaV3Provider(CFG.recaptchaKey), isTokenAutoRefreshEnabled: true });
    }
    this.auth = Au.getAuth(app);
    this.db = F.getFirestore(app);
    await Au.setPersistence(this.auth, Au.browserLocalPersistence);
    try { await Au.getRedirectResult(this.auth); } catch (e) { DB.gateErr = '구글 로그인 실패 (' + e.code + ')'; }
    await new Promise(r => { const off = Au.onAuthStateChanged(this.auth, () => { off(); r(); }); });
    await this.resume();
  },
  ref(...p) { return this.F.doc(this.db, ...p); },
  col(c) { return this.F.collection(this.db, c); },
  async resume() {
    const u = this.auth.currentUser, F = this.F;
    Object.assign(DB, { admin: false, user: null, needClaim: false, email: u?.email || '' });
    if (!u) return;
    if (CFG.allowedDomain && !(u.email || '').toLowerCase().endsWith('@' + CFG.allowedDomain)) {
      await this.Au.signOut(this.auth);
      DB.email = '';
      DB.gateErr = `학교 구글 계정(@${CFG.allowedDomain})으로만 들어올 수 있어요.`;
      return;
    }
    const ad = await F.getDoc(this.ref('admins', u.uid)).catch(() => null);
    if (ad && ad.exists()) DB.admin = true;
    else {
      const s = await F.getDoc(this.ref('users', u.uid)).catch(() => null);
      if (s && s.exists()) {
        const m = s.data();
        const c = await F.getDoc(this.ref('sids', m.sid)).catch(() => null);
        if (c && c.exists() && c.data().uid === u.uid) DB.user = { sid: m.sid, name: m.name };
      }
      DB.needClaim = !DB.user;
    }
    if (DB.user || DB.admin) this.subscribe();
    if (DB.user) await this.loadMine();
  },
  subscribe() {
    if (this.unsubs) return;
    const F = this.F;
    const fromFs = d => {
      const matches = {};
      for (const k in d.matches || {}) { const x = d.matches[k]; matches[k] = { t: x.t?.toMillis ? x.t.toMillis() : x.t, a: x.a, b: x.b }; }
      return { matches, results: d.results || {} };
    };
    this.unsubs = [
      F.onSnapshot(this.ref('state', 'public'), s => { DB.pub = fromFs(s.exists() ? s.data() : {}); render(); }, e => banner('데이터를 못 불러왔어요 (' + e.code + ')')),
      F.onSnapshot(this.ref('state', 'teams'), s => { DB.teams = (s.exists() && s.data().teams) || {}; render(); }, () => {})
    ];
  },
  unsub() { (this.unsubs || []).forEach(f => f()); this.unsubs = null; },
  async loadMine() {
    const F = this.F;
    const q = await F.getDocs(F.query(this.col('preds'), F.where('sid', '==', DB.user.sid)));
    DB.mine = {};
    q.forEach(d => { const p = d.data(); DB.mine[p.mid] = p; });
  },
  async loginGoogle() {
    const Au = this.Au, p = new Au.GoogleAuthProvider();
    p.setCustomParameters(CFG.allowedDomain ? { prompt: 'select_account', hd: CFG.allowedDomain } : { prompt: 'select_account' });
    DB.gateErr = '';
    try { await Au.signInWithPopup(this.auth, p); }
    catch (e) {
      if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) return Au.signInWithRedirect(this.auth, p);
      if (e.code === 'auth/popup-closed-by-user') return;
      throw new Error('구글 로그인 실패 (' + e.code + ')');
    }
    await this.resume();
  },
  // 처음 한 번: 내 구글 계정 ↔ 학번 연결 (서버 규칙이 명단 대조 + 선착순 1명만 허용)
  async claim(sid, name) {
    const F = this.F, u = this.auth.currentUser, b = F.writeBatch(this.db);
    b.set(this.ref('users', u.uid), { sid, name, email: u.email });
    b.set(this.ref('sids', sid), { uid: u.uid });
    try { await b.commit(); }
    catch (e) { throw new Error(e.code === 'permission-denied' ? NOMATCH : '등록 실패 (' + e.code + ')'); }
    await this.resume();
  },
  async logout() {
    this.unsub();
    await this.Au.signOut(this.auth);
    Object.assign(DB, { user: null, admin: false, needClaim: false, email: '', mine: {}, pub: { matches: {}, results: {} }, teams: {} });
  },
  async adminLogin() { throw new Error('관리자도 구글 로그인으로 들어와요.'); },
  // 예측 1건 + 예측률 카운터 +1을 한 번에 저장 (서버 규칙이 둘이 같이 오는지 검사)
  async savePred(mid, p) {
    const F = this.F, [a, b] = teamsOf(M[mid]), sid = DB.user.sid;
    checkPred(p, a, b);
    if (DB.mine[mid]) throw new Error('이미 예측한 경기예요.');
    const data = { mid, sid, pick: p.pick, sa: p.sa, sb: p.sb, got: 0, at: F.serverTimestamp() };
    const batch = F.writeBatch(this.db);
    batch.set(this.ref('preds', `${mid}_${sid}`), data);
    batch.set(this.ref('tally', mid), { [p.pick]: F.increment(1) }, { merge: true });
    try { await batch.commit(); }
    catch (e) { throw new Error(e.code === 'permission-denied' ? '서버가 저장을 거부했어요. 예측 기간이 끝났거나 이미 예측한 경기일 수 있어요.' : '저장 실패 (' + e.code + ')'); }
    DB.mine[mid] = { ...data, at: Date.now() };
  },
  async tally(mid) { const s = await this.F.getDoc(this.ref('tally', mid)); return s.exists() ? s.data() : {}; },
  async ranking() {
    const F = this.F;
    const q = await F.getDocs(F.query(this.col('scores'), F.orderBy('pts', 'desc'), F.limit(60)));
    const top = q.docs.map(d => d.data()).sort(rankSort).slice(0, 30);
    let me = null;
    if (DB.user) {
      const s = await F.getDoc(this.ref('scores', DB.user.sid));
      if (s.exists() && s.data().pts != null) {
        const d = s.data();
        const above = (await F.getCountFromServer(F.query(this.col('scores'), F.where('pts', '>', d.pts)))).data().count;
        me = { ...d, rank: above + 1 };
      }
    }
    return { top, me };
  },
  async savePublic(pub) {
    const F = this.F, matches = {};
    for (const k in pub.matches) { const x = pub.matches[k]; matches[k] = { t: F.Timestamp.fromMillis(x.t), a: x.a, b: x.b }; }
    await F.setDoc(this.ref('state', 'public'), { matches, results: pub.results });
    DB.pub = pub;
  },
  async saveTeams(t) { await this.F.setDoc(this.ref('state', 'teams'), { teams: t }); DB.teams = t; },
  // 결과가 바뀐 경기의 예측 점수를 다시 매김 (관리자만 가능 — 서버 규칙으로 막혀 있음)
  async recompute(mids) {
    const F = this.F;
    let n = 0;
    for (const mid of mids) {
      const res = RES()[mid];
      const q = await F.getDocs(F.query(this.col('preds'), F.where('mid', '==', mid)));
      const ops = [];
      q.forEach(d => { const p = d.data(), g = gain(p, res), o = p.got || 0; if (g !== o) ops.push([d.ref, p.sid, g, o]); });
      for (let i = 0; i < ops.length; i += 200) {
        const b = F.writeBatch(this.db);
        ops.slice(i, i + 200).forEach(([ref, sid, g, o]) => {
          b.update(ref, { got: g });
          b.set(this.ref('scores', sid), { pts: F.increment(g - o), hit: F.increment((g > 0) - (o > 0)) }, { merge: true });
        });
        await b.commit();
      }
      n += ops.length;
    }
    return n;
  },
  async addRoster(rows) {
    const F = this.F;
    for (let i = 0; i < rows.length; i += 200) {
      const b = F.writeBatch(this.db);
      rows.slice(i, i + 200).forEach(r => {
        b.set(this.ref('roster', r.sid), { name: r.name });
        b.set(this.ref('scores', r.sid), { sid: r.sid, name: r.name }, { merge: true });
      });
      await b.commit();
    }
  },
  async rosterCount() {
    const F = this.F;
    const [a, b] = await Promise.all([F.getCountFromServer(this.col('roster')), F.getCountFromServer(this.col('sids'))]);
    return { roster: a.data().count, claimed: b.data().count };
  },
  // 학번 가로채기 등 문제 생겼을 때: 그 학번의 연결·예측을 지우고 다시 등록할 수 있게
  async unlink(sid) {
    const F = this.F;
    const s = await F.getDoc(this.ref('sids', sid));
    if (!s.exists()) throw new Error('등록되지 않은 학번이에요.');
    const uid = s.data().uid;
    const q = await F.getDocs(F.query(this.col('preds'), F.where('sid', '==', sid)));
    const b = F.writeBatch(this.db);
    q.forEach(d => { const p = d.data(); b.delete(d.ref); b.set(this.ref('tally', p.mid), { [p.pick]: F.increment(-1) }, { merge: true }); });
    b.delete(this.ref('sids', sid));
    b.delete(this.ref('users', uid));
    b.set(this.ref('scores', sid), { pts: 0, hit: 0 }, { merge: true });
    await b.commit();
  },
  async log(act, detail) {
    const F = this.F;
    await F.addDoc(this.col('logs'), { by: this.auth.currentUser.uid, at: F.serverTimestamp(), act, detail: String(detail).slice(0, 300) }).catch(() => {});
  },
  async logs() {
    const F = this.F;
    const q = await F.getDocs(F.query(this.col('logs'), F.orderBy('at', 'desc'), F.limit(50)));
    return q.docs.map(d => { const x = d.data(); return { act: x.act, detail: x.detail, at: x.at?.toMillis?.() || 0 }; });
  },
  async resetAll() { throw new Error('실제 모드에서는 Firebase 콘솔에서 직접 지워야 해요.'); }
};

const API = FB_MODE ? Fire : Demo;

/* =========================================================
   6. 화면 상태
   ========================================================= */
let tab = 'bracket', bg = 1;
let teamSel = { g: 1, c: 1 }, adminSec = 'match', rankData = null, rankAt = 0;
let ed = null, resetArmed = false, unlinkArmed = '';

function banner(t) { const b = $('#banner'); b.textContent = t || ''; b.classList.toggle('hidden', !t); }
function say(sel, t, ok) { const p = $(sel); if (p) { p.textContent = t || ''; p.className = 'msg ' + (ok ? 'ok' : 'err'); } }
async function busy(btn, fn) {
  if (btn) btn.disabled = true;
  try { return await fn(); } finally { if (btn) btn.disabled = false; }
}

/* =========================================================
   7. 그리기 — 입장 화면 / 앱
   ========================================================= */
function render() {
  const inApp = DB.ready && (DB.user || DB.admin);
  $('#gate').classList.toggle('hidden', inApp);
  $('#app').classList.toggle('hidden', !inApp);
  if (!inApp) return renderGate();
  $('#who').innerHTML = DB.admin
    ? `<b>관리자</b> <button data-act="logout">로그아웃</button>`
    : `<b>${esc(DB.user.sid)} ${esc(DB.user.name)}</b> <button data-act="logout">로그아웃</button>`;
  $('#tabAdmin').classList.toggle('hidden', !DB.admin);
  if (tab === 'admin' && !DB.admin) tab = 'bracket';
  $$('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  ['bracket', 'predict', 'team', 'rank', 'admin'].forEach(k => $('#v-' + k).classList.toggle('hidden', k !== tab));
  ({ bracket: renderBracket, predict: renderPredict, team: renderTeam, rank: renderRank, admin: renderAdmin })[tab]();
  sig = sigNow();
}
function renderGate() {
  const st = !DB.ready ? 'wait' : DB.needClaim ? 'claim' : 'login';
  $('#gateMsg').textContent = st === 'wait' ? '서버에 연결하는 중…'
    : st === 'claim' ? `${DB.email} 계정으로 로그인했어요. 처음 한 번만 학번과 이름을 등록해 주세요.`
    : CFG.allowedDomain ? `학교 구글 계정(@${CFG.allowedDomain})으로 로그인하세요.` : '구글 계정으로 로그인하세요.';
  $('#gLogin').classList.toggle('hidden', st !== 'login');
  $('#claimForm').classList.toggle('hidden', st !== 'claim');
  $('#demoAdmin').classList.toggle('hidden', FB_MODE || st !== 'login');
  $('#demoNote').textContent = FB_MODE ? '' : '체험 모드예요: 구글 버튼을 누르면 가짜 계정으로 들어가요. 데이터는 이 기기에만 저장돼요. (관리자 비밀번호 0000)';
  say('#loginErr', DB.gateErr || '');
}
function showTab(t) {
  if (!['bracket', 'predict', 'team', 'rank', 'admin'].includes(t)) t = 'bracket';
  tab = t;
  if (location.hash !== '#' + t) history.replaceState(null, '', '#' + t);
  render();
}

/* ---------- 토너먼트 ---------- */
function renderBracket() {
  $('#gsel').innerHTML = CFG.grades.map(g => `<button data-grade="${g}" class="${g === bg ? 'on' : ''}">${g}학년</button>`).join('');
  const W = 150, GX = 56, SH = 84, H = 8 * SH, Wt = 4 * (W + GX) + W;
  const X = r => r * (W + GX), Y = (r, i) => (i + 0.5) * SH * (1 << r);
  let boxes = '', lines = '';
  GR[bg].forEach((arr, r) => arr.forEach(m => {
    const x = X(r), y = Y(r, m.i), py = r === 3 ? H / 2 : Y(r + 1, m.i >> 1);
    lines += `<path d="M${x + W} ${y}H${x + W + GX / 2}V${py}H${X(r + 1)}"/>`;
    boxes += bracketBox(m, x, y);
  }));
  const champ = winnerOf(GR[bg][3][0]);
  boxes += `<div class="champ" style="left:${X(4)}px;top:${H / 2 - 28}px">🏆 ${champ ? short(champ) : '?'}</div>`;
  const names = [...CFG.roundNames, '우승'].map((n, r) => `<span style="left:${X(r)}px;width:${W}px">${n}</span>`).join('');
  $('#bracket').innerHTML = `<div class="rnames" style="width:${Wt}px">${names}</div><div class="bk" style="width:${Wt}px;height:${H}px"><svg width="${Wt}" height="${H}">${lines}</svg>${boxes}</div>`;
}
function bracketBox(m, x, y) {
  const res = RES()[m.id], [a, b] = teamsOf(m);
  const row = (t, s) => `<div class="br${res ? (res.w === t ? ' w' : ' l') : ''}"><span>${short(t)}</span><b>${res ? esc(s) : ''}</b></div>`;
  if (m.bye) return `<div class="bx bye" style="left:${x}px;top:${y - 24}px">${row(a)}<div class="bm">부전승</div></div>`;
  return `<div class="bx" data-go="${m.id}" style="left:${x}px;top:${y - 33}px">${row(a, res && res.sa)}${row(b, res && res.sb)}<div class="bm">${fmt(kick(m))}${res && res.sa === res.sb ? ' · 승부차기' : ''}</div></div>`;
}

/* ---------- 승부예측 (한 칸씩 열리는 진행형) ----------
   · 경기 시간 순으로 카드가 가로로 이어짐
   · 투표 기간이 아닌 첫 카드에서 길이 막힘 (그 뒤 카드는 안 보임)
   · 한 번 확정하면 수정 불가 → 바로 현재 예측률 공개
   · 아래 게이지는 내가 예측한 칸까지 채워짐 */
let pgrade = 0, lineMid = null, armed = null, autoScroll = true;
const drafts = {}, tallies = {}, tallyReq = new Set();
const draftOf = id => drafts[id] ||= {};

function myStats() {
  let pts = 0, hit = 0, done = 0;
  for (const id in DB.mine) { const res = RES()[id]; if (!res) continue; done++; const g = gain(DB.mine[id], res); if (g) hit++; pts += g; }
  return { pts, hit, done, total: Object.keys(DB.mine).length };
}
function trackList() {
  const all = REAL.filter(m => !pgrade || m.g === pgrade).sort((x, y) => kick(x) - kick(y));
  const list = [];
  for (const m of all) { list.push(m); const s = status(m).s; if (s === 'soon' || s === 'tbd') break; }
  return { list, total: all.length };
}
function renderPredict() {
  if (DB.user) {
    const s = myStats();
    $('#me').innerHTML = `<div class="row"><div><b>내 점수</b><div class="mut">적중 ${s.hit} / ${s.done}경기 · 참여 ${s.total}경기</div></div><div class="pts">${s.pts}점</div></div>
      <div class="mut">이긴 반 적중 +${CFG.pts.win}점 · 스코어까지 정확히 맞히면 +${CFG.pts.exact}점 추가 · 한 번 예측하면 수정할 수 없어요</div>`;
  } else $('#me').innerHTML = '<div class="mut">관리자는 예측 화면을 보기만 할 수 있어요.</div>';
  $('#filters').innerHTML = [0, ...CFG.grades].map(g => `<button data-pg="${g}" class="${pgrade === g ? 'on' : ''}">${g ? g + '학년' : '전체'}</button>`).join('');
  const { list, total } = trackList();
  let last = -1;
  list.forEach((m, i) => { if (DB.mine[m.id]) last = i; });
  const prevLeft = $('#track')?.scrollLeft;
  const more = total - list.length;
  $('#plist').innerHTML = `
    <div class="tnav"><button data-act="tprev" aria-label="이전 경기">◀</button>
      <span class="mut">${list.length} / ${total}경기 공개${more ? ` · 남은 ${more}경기는 잠겨 있어요` : ''}</span>
      <button data-act="tnext" aria-label="다음 경기">▶</button></div>
    <div class="track" id="track" tabindex="0">${list.map((m, i) => column(m, i, last)).join('')}</div>
    <div id="linePanel">${lineMid ? linePanel() : ''}</div>`;
  const tr = $('#track');
  if (autoScroll) {
    autoScroll = false;
    const target = list.find(m => status(m).s === 'open' && !DB.mine[m.id]) || list[list.length - 1];
    if (target) centerCol(target.id, false);
  } else if (prevLeft != null) tr.scrollLeft = prevLeft;
}
function centerCol(id, smooth) {
  const tr = $('#track'), c = $(`[data-col="${id}"]`);
  if (!tr || !c) return false;
  tr.scrollTo({ left: c.offsetLeft - (tr.clientWidth - c.clientWidth) / 2, behavior: smooth ? 'smooth' : 'auto' });
  return true;
}
function column(m, i, last) {
  const p = DB.mine[m.id], res = RES()[m.id];
  let node = '', nc = '';
  if (p) { if (res) { const g = gain(p, res); node = g ? '★' : '✕'; nc = g ? 'hit' : 'miss'; } else { node = '●'; nc = 'voted'; } }
  if (i === last) { node = '⚽'; nc += ' cur'; }
  return `<div class="col${i <= last ? ' fl' : ''}${i < last ? ' fr' : ''}" data-col="${m.id}">${pcard(m)}<div class="gauge"><span class="node ${nc}">${node}</span></div></div>`;
}
function stepper(id, k, v) {
  return `<span class="step"><button data-act="dec" data-id="${id}" data-k="${k}" aria-label="빼기">−</button><b>${esc(v ?? 0)}</b><button data-act="inc" data-id="${id}" data-k="${k}" aria-label="더하기">+</button></span>`;
}
function ratioHTML(m, a, b) {
  const tl = tallies[m.id];
  if (!tl || (!RES()[m.id] && Date.now() - tl.at > 60e3)) requestTally(m.id);
  if (!tl) return '<div class="ratio mut">예측률 불러오는 중…</div>';
  const na = tl.d[a] || 0, nb = tl.d[b] || 0, n = na + nb, pa = n ? Math.round(na / n * 100) : 50;
  return `<div class="ratio"><div class="rbar"><i style="width:${pa}%"></i></div><div class="rtxt"><span>${pa}%</span><span>${n}명 예측</span><span>${100 - pa}%</span></div></div>`;
}
function requestTally(mid) {
  if (tallyReq.has(mid)) return;
  tallyReq.add(mid);
  API.tally(mid).then(d => { tallies[mid] = { d, at: Date.now() }; rerenderCard(mid); })
    .catch(() => {}).finally(() => tallyReq.delete(mid));
}
function pcard(m) {
  const st = status(m), [a, b] = teamsOf(m), p = DB.mine[m.id], res = RES()[m.id];
  const dr = drafts[m.id] || {};
  const can = st.s === 'open' && !!DB.user && !p;
  const team = t => {
    const [g, c] = t ? t.split('-') : ['', ''];
    const sel = (p ? p.pick : dr.pick) === t && !!t;
    return `<button class="pt${sel ? ' sel' : ''}${res && res.w === t ? ' win' : ''}" data-act="pick" data-id="${m.id}" data-team="${esc(t || '')}" ${can && t ? '' : 'disabled'}>
      <small>${t ? esc(g) + '학년' : ''}</small><b>${t ? esc(c) + '반' : '미정'}</b></button>`;
  };
  const center = res ? `<div class="vs">${esc(res.sa)} : ${esc(res.sb)}${res.sa === res.sb ? '<small>승부차기</small>' : ''}</div>` : '<div class="vs">VS</div>';
  let body = '';
  if (can) {
    body = `<label class="scon"><input type="checkbox" data-scoreon="${m.id}" ${dr.scoreOn ? 'checked' : ''}> 스코어도 예측하기 (+${CFG.pts.exact}점)</label>
      ${dr.scoreOn ? `<div class="sc">${stepper(m.id, 'sa', dr.sa)}<span>:</span>${stepper(m.id, 'sb', dr.sb)}</div>` : ''}
      <button class="go${armed === m.id ? ' armed' : ''}" data-act="submit" data-id="${m.id}" ${dr.pick ? '' : 'disabled'}>${armed === m.id ? '한 번 더 누르면 확정 (수정 불가)' : dr.pick ? '예측하기' : '이길 반을 골라 주세요'}</button>`;
  } else if (p) {
    body = `<div class="mine">내 예측: <b>${short(p.pick)} 승</b>${p.sa != null ? ` (${esc(p.sa)} : ${esc(p.sb)})` : ''}</div>${ratioHTML(m, a, b)}`;
  } else if (st.s === 'closed') body = '<div class="mine mut">예측 마감 · 결과를 기다리는 중</div>';
  else if (st.s === 'open' && !DB.user) body = '<div class="mine mut">관리자는 예측할 수 없어요</div>';
  const cd = st.s === 'open' ? `<div class="cd" data-until="${st.until}" data-pre="마감까지 ">마감까지 ${dur(st.until - nowMs())}</div>` : '';
  let ov = '';
  if (st.s === 'soon' || st.s === 'tbd') ov = `<div class="ov lock"><b>해당 경기 투표 기간이 아닙니다</b>${st.s === 'soon'
    ? `<span class="cd" data-until="${st.until}" data-pre="오픈까지 ">오픈까지 ${dur(st.until - nowMs())}</span>` : '<span>앞 경기 결과가 나오면 열려요</span>'}</div>`;
  else if (res && p) {
    const g = gain(p, res);
    ov = g ? `<div class="ov ok"><b>예측 성공!</b><span>포인트 +${g}점${g > CFG.pts.win ? ' · 스코어 적중' : ''}</span></div>`
      : `<div class="ov no"><b>예측 실패</b><span>내 예측: ${short(p.pick)} 승</span></div>`;
  } else if (res && DB.user) ov = '<div class="ov end"><b>경기 종료</b><span>예측하지 않은 경기예요</span></div>';
  const lineBtn = a && b && !ov.includes('lock') ? `<button class="sm" data-act="line" data-id="${m.id}">라인업</button>` : '';
  return `<article class="pc st-${st.s}" data-id="${m.id}">
    <header><span>${m.g}학년 · ${CFG.roundNames[m.r]}</span><time>${fmt(kick(m))}</time></header>
    <div class="pvs">${team(a)}${center}${team(b)}</div>
    ${cd}${body}
    <div class="pfoot">${lineBtn}</div>
    <p class="msg" data-msg="${m.id}"></p>
    ${ov}
  </article>`;
}
function rerenderCard(id, msg, ok) {
  const el = $(`.pc[data-id="${id}"]`);
  if (el) el.outerHTML = pcard(M[id]);
  if (msg) say(`[data-msg="${id}"]`, msg, ok);
}
function linePanel() {
  const m = M[lineMid];
  if (!m) return '';
  const [a, b] = teamsOf(m);
  return `<div class="lp"><div class="ctrl lph"><b>${full(a)} vs ${full(b)} 라인업</b><button class="sm" data-act="lineClose">닫기</button></div>${pitchHTML(a, b)}</div>`;
}
async function submitPred(id, btn) {
  if (!DB.user || DB.mine[id]) return;
  const d = draftOf(id);
  if (status(M[id]).s !== 'open') { armed = null; return rerenderCard(id, '예측 기간이 아니에요.'); }
  const p = { pick: d.pick, sa: d.scoreOn ? (d.sa ?? 0) : null, sb: d.scoreOn ? (d.sb ?? 0) : null };
  try { const [a, b] = teamsOf(M[id]); checkPred(p, a, b); }
  catch (e) { armed = null; rerenderCard(id); return say(`[data-msg="${id}"]`, e.message); }
  if (armed !== id) { armed = id; return rerenderCard(id); }
  armed = null;
  try {
    await busy(btn, () => API.savePred(id, p));
    delete drafts[id];
    requestTally(id);
    renderPredict();
    say(`[data-msg="${id}"]`, '예측 완료!', true);
  } catch (e) { rerenderCard(id); say(`[data-msg="${id}"]`, e.message); }
}

/* ---------- 라인업 그림 ---------- */
function pitchHTML(home, away) {
  const two = !!away;
  let pl = '', info = '';
  const put = (tid, side) => {
    const t = DB.teams[tid], f = t && FORM[t.f];
    if (!f) { info += `<div class="li ${side}">${full(tid)} · 라인업 미등록</div>`; return; }
    info += `<div class="li ${side}">${full(tid)} · ${esc(t.f)}${t.subs ? ` · 교체: ${esc(t.subs)}` : ''}</div>`;
    f.forEach(([pos, x, y], i) => {
      const p = (t.p || [])[i] || {};
      let L = x, T;
      if (!two) T = 96 - y * 0.9;
      else if (side === 'h') T = 98 - y / 2;
      else { L = 100 - x; T = y / 2 + 2; }
      pl += `<div class="pl ${side}" style="left:${L}%;top:${T}%" title="${esc(pos)}"><b>${esc(p.no || '')}</b><span>${esc(p.name || pos)}</span></div>`;
    });
  };
  if (two) { put(away, 'a'); put(home, 'h'); } else put(home, 'h');
  return `<div class="pitch ${two ? 'full' : 'half'}"><i class="ln-mid"></i><i class="ln-circle"></i><i class="ln-box b"></i>${two ? '<i class="ln-box t"></i>' : ''}${pl}</div><div class="linfo">${info}</div>`;
}

/* ---------- 팀 라인업 탭 ---------- */
function renderTeam() {
  const tid = `${teamSel.g}-${teamSel.c}`;
  $('#tsel').innerHTML =
    `<div class="gsel">${CFG.grades.map(g => `<button data-tg="${g}" class="${g === teamSel.g ? 'on' : ''}">${g}학년</button>`).join('')}</div>` +
    `<div class="gsel">${Array.from({ length: CFG.classes }, (_, i) => i + 1).map(c => `<button data-tc="${c}" class="${c === teamSel.c ? 'on' : ''}">${c}반</button>`).join('')}</div>`;
  const games = REAL.filter(m => teamsOf(m).includes(tid)).sort((x, y) => kick(x) - kick(y)).map(m => {
    const [a, b] = teamsOf(m), res = RES()[m.id], opp = a === tid ? b : a;
    const r = res ? (res.w === tid ? '<span class="hit">승</span>' : '<span class="miss">패</span>') + ` ${esc(res.sa)}:${esc(res.sb)}` : fmt(kick(m));
    return `<li>${CFG.roundNames[m.r]} vs ${full(opp)} — ${r}</li>`;
  }).join('');
  const bye = GR[teamSel.g][0].some(m => m.bye && m.a === tid);
  $('#tview').innerHTML = `<h2>${full(tid)}</h2>${pitchHTML(tid)}
    <h3>경기</h3><ul class="games">${bye ? '<li>1라운드 부전승</li>' : ''}${games || '<li class="mut">아직 정해진 경기가 없어요</li>'}</ul>`;
}

/* ---------- 랭킹 ---------- */
async function renderRank(force) {
  const box = $('#rlist');
  if (!rankData || force === true || Date.now() - rankAt > 60e3) {
    box.innerHTML = '<p class="mut">불러오는 중…</p>';
    try { rankData = await API.ranking(); rankAt = Date.now(); }
    catch (e) { box.innerHTML = `<p class="msg err">랭킹을 못 불러왔어요 (${esc(e.code || e.message)})</p>`; return; }
  }
  const { top, me } = rankData;
  $('#rme').innerHTML = me ? `내 순위 <b>${me.rank}위</b> · ${esc(me.pts)}점 · 적중 ${esc(me.hit)}` : (DB.user ? '아직 순위가 없어요' : '');
  box.innerHTML = top.length ? `<ol class="rank">${top.map((r, i) =>
    `<li class="${DB.user && r.sid === DB.user.sid ? 'me' : ''}"><span class="no">${i + 1}</span><span>${sidLabel(r.sid)} ${esc(r.name)}</span><b>${esc(r.pts)}점</b><span class="mut">적중 ${esc(r.hit)}</span></li>`).join('')}</ol>`
    : '<p class="empty">아직 점수가 없어요.</p>';
}

/* =========================================================
   8. 관리자 화면 (화면만 관리자용 — 진짜 권한 검사는 서버 규칙)
   ========================================================= */
const ASECS = [['match', '경기·결과'], ['lineup', '라인업'], ['roster', '학생 명단'], ['logs', '기록']];
function renderAdmin() {
  $('#asel').innerHTML = ASECS.map(([k, n]) => `<button data-asec="${k}" class="${adminSec === k ? 'on' : ''}">${n}</button>`).join('');
  ({ match: adminMatch, lineup: adminLineup, roster: adminRoster, logs: adminLogs })[adminSec]();
}
function adminMatch() {
  const needInit = !REAL.every(m => DB.pub.matches[m.id]);
  const sim = FB_MODE ? '' : `<div class="adm"><h2>시간 시뮬레이션 (체험 모드 전용)</h2>
      <div>기준 시각: <b id="nowclock">${fmt(nowMs())}</b>${DB.offset ? ' (시뮬레이션 중)' : ''}</div>
      <div class="ctrl"><input type="datetime-local" id="simAt" value="${toInput(nowMs())}">
      <button data-act="simSet">이 시각으로</button><button data-act="simAdd" data-ms="3600000">+1시간</button>
      <button data-act="simAdd" data-ms="86400000">+1일</button><button data-act="simFirst">첫 경기 직전으로</button><button data-act="simReset">실제 시간</button></div></div>`;
  const rows = REAL.slice().sort((x, y) => kick(x) - kick(y)).map(m => {
    const [a, b] = teamsOf(m), res = RES()[m.id], ok = a && b;
    const pkSel = s => res && res.sa === res.sb && res.w === (s === 'a' ? a : b) ? 'selected' : '';
    return `<div class="arow" data-id="${m.id}">
      <div><b>${m.g}학년 ${CFG.roundNames[m.r]}</b> · ${full(a)} vs ${full(b)} <span class="mut">[${status(m).s}]</span></div>
      <div class="ctrl">킥오프 <input type="datetime-local" data-k="kick" data-id="${m.id}" value="${toInput(kick(m))}"></div>
      <div class="ctrl">결과
        <input type="number" min="0" max="30" data-k="rsa" value="${res ? esc(res.sa) : ''}" ${ok ? '' : 'disabled'}> :
        <input type="number" min="0" max="30" data-k="rsb" value="${res ? esc(res.sb) : ''}" ${ok ? '' : 'disabled'}>
        <select data-k="pk" ${ok ? '' : 'disabled'}><option value="">동점이면 승부차기 승자</option>
          <option value="a" ${pkSel('a')}>${full(a)}</option><option value="b" ${pkSel('b')}>${full(b)}</option></select>
        <button class="on" data-act="resSave" data-id="${m.id}" ${ok ? '' : 'disabled'}>저장</button>
        ${res ? `<button data-act="resDel" data-id="${m.id}">결과 삭제</button>` : ''}
      </div><p class="msg" data-amsg="${m.id}"></p></div>`;
  }).join('');
  $('#abody').innerHTML = `
    ${needInit ? `<div class="adm warn"><h2>⚠ 서버 초기 설정 필요</h2><p>대진·일정을 서버에 올려야 학생들이 예측할 수 있어요.</p><button class="on" data-act="initPub">대진·일정 서버에 올리기</button><p class="msg" id="initMsg"></p></div>` : ''}
    ${sim}
    <div class="adm"><h2>경기 관리</h2><p class="mut">결과를 넣으면 이긴 반이 자동으로 다음 라운드에 올라가고, 해당 경기 예측 점수가 계산돼요.</p>${rows}</div>
    ${FB_MODE ? '' : `<div class="adm"><button data-act="reset" class="danger">${resetArmed ? '한 번 더 누르면 전부 지워져요' : '체험 데이터 초기화'}</button></div>`}`;
}
async function adminSaveResult(id, btn) {
  const m = M[id], row = $(`.arow[data-id="${id}"]`), [a, b] = teamsOf(m);
  const sa = num($('[data-k=rsa]', row).value), sb = num($('[data-k=rsb]', row).value), pk = $('[data-k=pk]', row).value;
  const msg = (t, ok) => say(`[data-amsg="${id}"]`, t, ok);
  if (![sa, sb].every(v => Number.isInteger(v) && v >= 0 && v <= 30)) return msg('점수를 0~30 사이로 둘 다 적어 주세요.');
  if (sa === sb && !pk) return msg('동점이면 승부차기 승자를 골라 주세요.');
  const w = sa > sb ? a : sb > sa ? b : (pk === 'a' ? a : b);
  const pub = clone(DB.pub);
  pub.results[id] = { a, b, sa, sb, w };
  const removed = cascade(pub.results);
  pub.matches = buildMatches(pub.results, pub.matches);
  try {
    const n = await busy(btn, async () => {
      await API.savePublic(pub);
      const k = await API.recompute([id, ...removed]);
      await API.log('result', `${id} ${a} ${sa}:${sb} ${b}${removed.length ? ' / 삭제 ' + removed.join(',') : ''}`);
      return k.n;
    });
    render();
    msg(`저장됐어요. 점수 반영 ${n}건${removed.length ? ` · 뒤 경기 결과 ${removed.length}개 삭제됨` : ''}`, true);
  } catch (e) { msg('실패: ' + (e.code || e.message)); }
}
async function adminDelResult(id, btn) {
  const pub = clone(DB.pub);
  delete pub.results[id];
  const removed = cascade(pub.results);
  pub.matches = buildMatches(pub.results, pub.matches);
  try {
    await busy(btn, async () => { await API.savePublic(pub); await API.recompute([id, ...removed]); await API.log('result-del', id); });
    render();
  } catch (e) { say(`[data-amsg="${id}"]`, '실패: ' + (e.code || e.message)); }
}

function adminLineup() {
  const tid = `${teamSel.g}-${teamSel.c}`;
  if (!ed || ed.tid !== tid) { const t = DB.teams[tid] || {}; ed = { tid, f: t.f || '4-3-3', p: clone(t.p || []), subs: t.subs || '' }; }
  const f = FORM[ed.f];
  $('#abody').innerHTML = `<div class="adm"><h2>라인업 입력</h2>
    <div class="gsel">${CFG.grades.map(g => `<button data-tg="${g}" class="${g === teamSel.g ? 'on' : ''}">${g}학년</button>`).join('')}</div>
    <div class="gsel">${Array.from({ length: CFG.classes }, (_, i) => i + 1).map(c => `<button data-tc="${c}" class="${c === teamSel.c ? 'on' : ''}">${c}반${DB.teams[`${teamSel.g}-${c}`] ? ' ✓' : ''}</button>`).join('')}</div>
    <div class="ctrl">포메이션 <select id="edF">${Object.keys(FORM).map(k => `<option ${k === ed.f ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select></div>
    <div class="slots">${f.map(([pos], i) => `<div class="ctrl"><span class="pos">${esc(pos)}</span>
      <input data-ed="no" data-i="${i}" maxlength="3" placeholder="번호" value="${esc(ed.p[i]?.no || '')}" class="no">
      <input data-ed="name" data-i="${i}" maxlength="10" placeholder="이름" value="${esc(ed.p[i]?.name || '')}"></div>`).join('')}</div>
    <div class="ctrl">교체 명단 <input data-ed="subs" maxlength="80" placeholder="예: 김OO, 이OO" value="${esc(ed.subs)}" class="wide"></div>
    <div class="ctrl"><button class="on" data-act="edSave">저장</button><button data-act="edDel">이 반 라인업 삭제</button></div>
    <p class="msg" id="edMsg"></p></div>
    <div class="adm"><h2>미리보기</h2><div id="edPrev">${previewEd()}</div></div>`;
}
function previewEd() { const keep = DB.teams[ed.tid]; DB.teams[ed.tid] = { f: ed.f, p: ed.p, subs: ed.subs }; const h = pitchHTML(ed.tid); if (keep) DB.teams[ed.tid] = keep; else delete DB.teams[ed.tid]; return h; }
async function edSave(btn, del) {
  const t = clone(DB.teams);
  if (del) delete t[ed.tid];
  else t[ed.tid] = { f: ed.f, p: FORM[ed.f].map((_, i) => ({ no: String(ed.p[i]?.no || '').slice(0, 3), name: String(ed.p[i]?.name || '').slice(0, 10) })), subs: ed.subs.slice(0, 80) };
  try {
    await busy(btn, async () => { await API.saveTeams(t); await API.log(del ? 'lineup-del' : 'lineup', ed.tid); });
    ed = null; adminLineup(); say('#edMsg', del ? '삭제됐어요.' : '저장됐어요.', true);
  } catch (e) { say('#edMsg', '실패: ' + (e.code || e.message)); }
}

function adminRoster() {
  $('#abody').innerHTML = `<div class="adm"><h2>학생 명단 올리기</h2>
    <p class="mut">학생은 구글 로그인 후 처음 한 번 학번·이름을 입력하는데, <b>여기 올린 명단과 똑같아야</b> 등록돼요. 한 학번은 구글 계정 하나만 등록할 수 있어요 (선착순). 한 줄에 "학번 이름", 여러 번 나눠 올려도 돼요.</p>
    <textarea id="roster" rows="8" placeholder="10821 양태렬&#10;10820 안진호"></textarea>
    <div class="ctrl"><button class="on" data-act="rosterUp">명단 올리기</button></div>
    <p class="msg" id="rosterMsg"></p><p class="mut" id="rosterCnt">불러오는 중…</p></div>
    <div class="adm"><h2>학번 연결 해제</h2>
    <p class="mut">누가 남의 학번으로 먼저 등록했거나 잘못 등록했을 때 써요. 그 학번의 등록과 예측·점수가 지워지고, 진짜 주인이 다시 등록할 수 있어요.</p>
    <div class="ctrl"><input id="unSid" inputmode="numeric" maxlength="5" placeholder="학번" value="${esc(unlinkArmed)}">
    <button data-act="unlink" class="danger">${unlinkArmed ? '한 번 더 누르면 해제돼요' : '연결 해제'}</button></div>
    <p class="msg" id="unMsg"></p></div>`;
  API.rosterCount().then(c => { const el = $('#rosterCnt'); if (el) el.textContent = `명단 ${c.roster}명 · 등록 완료 ${c.claimed}명`; }).catch(() => {});
}
async function rosterUp(btn) {
  const lines = $('#roster').value.split('\n').map(x => x.trim()).filter(Boolean);
  const rows = [], bad = [];
  for (const l of lines) { const m = l.match(/^(\d{5})\s+(\S.{0,9})$/); if (m) rows.push({ sid: m[1], name: m[2].trim() }); else bad.push(l); }
  if (bad.length) return say('#rosterMsg', `형식이 틀린 줄이 있어요: ${bad.slice(0, 3).join(' / ')}`);
  if (!rows.length) return say('#rosterMsg', '명단을 넣어 주세요.');
  try {
    await busy(btn, async () => { await API.addRoster(rows); await API.log('roster', `${rows.length}명`); });
    adminRoster();
    say('#rosterMsg', `${rows.length}명 올렸어요.`, true);
  } catch (e) { say('#rosterMsg', '실패: ' + (e.code || e.message)); }
}
async function unlink(btn) {
  const sid = $('#unSid').value.trim();
  if (!/^\d{5}$/.test(sid)) return say('#unMsg', '학번 5자리를 적어 주세요.');
  if (unlinkArmed !== sid) { unlinkArmed = sid; return adminRoster(); }
  unlinkArmed = '';
  try {
    await busy(btn, async () => { await API.unlink(sid); await API.log('unlink', sid); });
    adminRoster();
    say('#unMsg', `${sid} 연결을 해제했어요.`, true);
  } catch (e) { adminRoster(); say('#unMsg', '실패: ' + (e.code || e.message)); }
}
async function adminLogs() {
  $('#abody').innerHTML = `<div class="adm"><h2>관리자 기록</h2><p class="mut">결과·라인업·코드 변경은 모두 기록되고, 서버 규칙상 누구도(관리자 포함) 수정·삭제할 수 없어요.</p><div id="logList">불러오는 중…</div></div>`;
  try {
    const L = await API.logs();
    $('#logList').innerHTML = L.length ? `<ul class="logs">${L.map(x => `<li><span class="mut">${x.at ? fmt(x.at) : ''}</span> <b>${esc(x.act)}</b> ${esc(x.detail)}</li>`).join('')}</ul>` : '<p class="mut">기록이 없어요.</p>';
  } catch (e) { $('#logList').textContent = '실패: ' + (e.code || e.message); }
}

/* =========================================================
   9. 이벤트
   ========================================================= */
document.addEventListener('click', async e => {
  const t = e.target.closest('button, [data-go]');
  if (!t) return;
  const ds = t.dataset, id = ds.id;
  if (ds.tab) return showTab(ds.tab);
  if (ds.grade) { bg = +ds.grade; return renderBracket(); }
  if (ds.pg != null) { pgrade = +ds.pg; autoScroll = true; return renderPredict(); }
  if (ds.tg) { teamSel.g = +ds.tg; return tab === 'admin' ? adminLineup() : renderTeam(); }
  if (ds.tc) { teamSel.c = +ds.tc; return tab === 'admin' ? adminLineup() : renderTeam(); }
  if (ds.asec) { adminSec = ds.asec; return renderAdmin(); }
  if (ds.go) {
    pgrade = 0; autoScroll = false; showTab('predict');
    if (centerCol(ds.go, false)) { const c = $(`.pc[data-id="${ds.go}"]`); c.classList.add('flash'); setTimeout(() => c.classList.remove('flash'), 1500); }
    else { autoScroll = true; renderPredict(); banner('아직 열리지 않은 경기예요.'); setTimeout(() => banner(''), 2500); }
    return;
  }
  switch (ds.act) {
    case 'pick': draftOf(id).pick = ds.team; armed = null; return rerenderCard(id);
    case 'submit': return submitPred(id, t);
    case 'inc': case 'dec': {
      const d = draftOf(id);
      d[ds.k] = Math.max(0, Math.min(20, (d[ds.k] ?? 0) + (ds.act === 'inc' ? 1 : -1)));
      armed = null; return rerenderCard(id);
    }
    case 'line': lineMid = id; $('#linePanel').innerHTML = linePanel(); return $('#linePanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
    case 'lineClose': lineMid = null; $('#linePanel').innerHTML = ''; return;
    case 'tprev': case 'tnext': { const tr = $('#track'); const w = tr.firstElementChild?.clientWidth || 300; return tr.scrollBy({ left: ds.act === 'tnext' ? w : -w, behavior: 'smooth' }); }
    case 'logout': await busy(t, () => API.logout()); DB.gateErr = ''; tab = 'bracket'; lineMid = null; armed = null; autoScroll = true; Object.keys(drafts).forEach(k => delete drafts[k]); return render();
    case 'refreshRank': return renderRank(true);
    case 'resSave': return adminSaveResult(id, t);
    case 'resDel': return adminDelResult(id, t);
    case 'initPub':
      try {
        await busy(t, async () => { await API.savePublic({ matches: buildMatches(RES(), DB.pub.matches), results: RES(), counts: DB.pub.counts || {} }); await API.log('init', '대진·일정 업로드'); });
        render();
      } catch (er) { say('#initMsg', '실패: ' + (er.code || er.message)); }
      return;
    case 'edSave': return edSave(t, false);
    case 'edDel': return edSave(t, true);
    case 'rosterUp': return rosterUp(t);
    case 'unlink': return unlink(t);
    // 체험 모드 전용
    case 'simSet': { const v = $('#simAt').value; if (v) DB.offset = new Date(v).getTime() - Date.now(); break; }
    case 'simAdd': DB.offset += +ds.ms; break;
    case 'simFirst': DB.offset = Math.min(...REAL.map(kick)) - 30 * 60e3 - Date.now(); break;
    case 'simReset': DB.offset = 0; break;
    case 'reset':
      if (!resetArmed) { resetArmed = true; return adminMatch(); }
      return API.resetAll();
    default: return;
  }
  if (!FB_MODE) Demo.save();
  render();
});

document.addEventListener('input', e => {
  const t = e.target, ds = t.dataset;
  if (ds.ed && ed) {
    if (ds.ed === 'subs') ed.subs = t.value;
    else (ed.p[+ds.i] ||= {})[ds.ed] = t.value;
    $('#edPrev').innerHTML = previewEd();
  }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'edF' && ed) { ed.f = t.value; return adminLineup(); }
  if (t.dataset.scoreon) { const d = draftOf(t.dataset.scoreon); d.scoreOn = t.checked; if (t.checked) { d.sa ??= 0; d.sb ??= 0; } armed = null; return rerenderCard(t.dataset.scoreon); }
  if (t.dataset.k === 'kick' && t.value) {
    const pub = clone(DB.pub), id = t.dataset.id;
    pub.matches = buildMatches(pub.results, pub.matches);
    pub.matches[id].t = new Date(t.value).getTime();
    try { await API.savePublic(pub); await API.log('kickoff', `${id} → ${t.value}`); render(); }
    catch (er) { say(`[data-amsg="${id}"]`, '실패: ' + (er.code || er.message)); }
  }
});

$('#gBtn').addEventListener('click', async e => {
  try { await busy(e.currentTarget, () => API.loginGoogle()); } catch (er) { DB.gateErr = er.message; }
  render();
});
$('#claimForm').addEventListener('submit', async e => {
  e.preventDefault();
  const sid = $('#sid').value.trim(), name = $('#sname').value.trim();
  if (!/^\d{5}$/.test(sid)) return say('#loginErr', '학번은 숫자 5자리로 적어 주세요.');
  if (!name || name.length > 10) return say('#loginErr', '이름을 정확히 적어 주세요.');
  try { await busy($('#claimForm button'), () => API.claim(sid, name)); DB.gateErr = ''; render(); }
  catch (er) { say('#loginErr', er.message); }
});
$('#toAdmin').addEventListener('click', () => $('#adminForm').classList.toggle('hidden'));
$('#adminForm').addEventListener('submit', async e => {
  e.preventDefault();
  try {
    await busy($('#adminForm button'), () => API.adminLogin($('#adminPw').value));
    $('#adminPw').value = '';
    say('#adminErr', '');
    tab = 'admin';
    render();
  } catch (er) { say('#adminErr', er.message); }
});
window.addEventListener('hashchange', () => showTab(location.hash.slice(1)));
document.addEventListener('keydown', e => {
  if (e.target.id !== 'track' || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  e.preventDefault();
  const w = e.target.firstElementChild?.clientWidth || 300;
  e.target.scrollBy({ left: e.key === 'ArrowRight' ? w : -w, behavior: 'smooth' });
});

/* =========================================================
   10. 1초마다 카운트다운, 상태가 바뀌면 다시 그리기
   ========================================================= */
let sig = '';
const sigNow = () => REAL.map(m => status(m).s).join();
setInterval(() => {
  if (!DB.ready) return;
  const now = nowMs();
  $$('[data-until]').forEach(el => el.textContent = el.dataset.pre + dur(+el.dataset.until - now));
  const nc = $('#nowclock');
  if (nc) nc.textContent = fmt(now);
  if (sigNow() !== sig) {
    const f = document.activeElement;
    if (!(f && ['INPUT', 'SELECT', 'TEXTAREA'].includes(f.tagName))) render();
  }
}, 1000);

/* 시작 */
(async () => {
  render();
  const timer = setTimeout(() => banner('서버 연결이 오래 걸리고 있어요. 인터넷 연결을 확인해 주세요.'), 15000);
  try {
    await API.init();
    DB.ready = true;
    banner(FB_MODE ? '' : '체험 모드예요 — 데이터가 이 기기에만 저장되고 보안이 적용되지 않아요.');
  } catch (e) {
    banner('서버에 연결하지 못했어요: ' + (e.code || e.message));
  }
  clearTimeout(timer);
  tab = location.hash.slice(1) || 'bracket';
  showTab(tab);
})();
