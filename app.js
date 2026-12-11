/* ESP review web app — vanilla JS SPA, no build step.
   Features: 12-topic class (flashcards + exercises), Grammar class,
   Final Test EIT, mixed Final-Test-form mock exams, attempt history,
   Gemini AI grading + chatbot, 60-minute exam timer, fullscreen. */
const app = document.getElementById('app');
const crumbs = document.getElementById('crumbs');

let DATA = { vocab: null, gloss: null, exercises: null, exam: null, pool: null, grammar: null, images: null };

/* Lazy loading: each JSON is fetched once, on first use, and cached in DATA. */
const DATA_URLS = {
  vocab: 'data/vocab.json', gloss: 'data/vi-gloss.json',
  exercises: 'data/topic-exercises.json', exam: 'data/exam.json',
  pool: 'data/mock-pool.json', grammar: 'data/grammar.json',
  images: 'data/vocab-images.json',
};
const DATA_PROMISES = {};
function ensureData(...keys) {
  const missing = keys.filter(k => !DATA[k]);
  if (!missing.length) return Promise.resolve(true);
  const jobs = missing.map(k => {
    if (!DATA_PROMISES[k]) {
      DATA_PROMISES[k] = fetchJSON(DATA_URLS[k]).then(d => { DATA[k] = d; return d; });
    }
    return DATA_PROMISES[k];
  });
  return Promise.all(jobs).then(() => true);
}
let routeSeq = 0; // guards against stale renders when navigating fast
function loadingHtml(msg) {
  return `<div class="loading"><div class="spinner"></div><p>${esc(msg || 'Đang tải dữ liệu…')}</p></div>`;
}

/* Friendly data-load failure message. Most "cannot load data" reports mean
   the page was opened the wrong way: either index.html was double-clicked
   (file:// — the browser blocks fetch from local files) or the local
   server was started in the wrong folder (data/*.json 404s). Tell the user
   exactly how to open the app instead of a bare error line. */
function dataLoadErrorHtml(what) {
  const isFile = location.protocol === 'file:';
  return `<div class="card" style="max-width:640px;margin:24px auto;text-align:left">
    <h3>Không tải được ${esc(what)}.</h3>
    <p>${isFile
      ? 'Bạn đang mở file <b>index.html</b> trực tiếp nên trình duyệt chặn tải dữ liệu. Web này cần chạy qua máy chủ local.'
      : 'Máy chủ local không tìm thấy file dữ liệu — có thể bạn đã bật server nhầm thư mục.'}</p>
    <p><b>Cách mở đúng:</b></p>
    <ol style="line-height:1.9">
      <li>Mở Terminal (Mac) hoặc Command Prompt (Windows) <b>trong thư mục esp-review</b> — thư mục chứa file index.html.</li>
      <li>Chạy lệnh: <code>python3 -m http.server 8000</code><br><span style="opacity:.75">(Windows không có python3 thì dùng <code>python -m http.server 8000</code>)</span></li>
      <li>Mở trình duyệt vào: <code>http://localhost:8000</code> — đừng mở file index.html trực tiếp.</li>
    </ol>
    <p style="opacity:.75">Nếu đã làm đúng các bước trên mà vẫn lỗi, kiểm tra lại Terminal có báo lỗi gì không rồi gửi ảnh chụp cho người quản trị repo.</p>
  </div>`;
}

const LEARNED_KEY = 'esp-learned';   // { "Topic01::term": true }
const EXAM_KEY = 'esp-exam';         // final test state
const MOCK_KEY = 'esp-mock';         // { exam, answers, marks, ai, checked, startedAt }
const HISTORY_KEY = 'esp-history';   // [attempts]
const THEME_KEY = 'esp-theme';       // 'light' | 'dark'
const GEMINI_KEY = 'esp-gemini-key'; // Gemini API key, browser only
const GRAMMAR_KEY = 'esp-grammar';   // { [topicId]: { answers, mcq, marks, ai } }
const TIMEOUT_NOTICE_KEY = 'esp-timeout-notice'; // exam type auto-submitted on timeout

const EXAM_LIMIT_MS = 60 * 60 * 1000; // 60-minute limit for both exam types

const FINAL_PFX = { explain: 'q1', reading: 'q2', blank: 'q3b', enabling: 'q3e', qa: 'q4' };
const MOCK_PFX = { explain: 'm1', reading: 'm2', blank: 'm3b', enabling: 'm3e', qa: 'm4' };

let chatThread = []; // [{role:'user'|'ai', text}] — in-memory only
let deck = null;     // flashcard deck state for the current topic

/* In-memory cache for localStorage JSON state. Every read/write of exam,
   learned-word, grammar and history state goes through loadJSON/saveJSON,
   so one parse per key per session is enough — before this cache a single
   home render re-parsed the grammar state ~50 times (once per topic per
   stats call) and the exam state on every score refresh. */
const JSON_CACHE = {};
function loadJSON(key) {
  if (key in JSON_CACHE) return JSON_CACHE[key];
  try { const v = JSON.parse(localStorage.getItem(key)) || {}; JSON_CACHE[key] = v; return v; }
  catch { return {}; }
}
function saveJSON(key, obj) { JSON_CACHE[key] = obj; localStorage.setItem(key, JSON.stringify(obj)); }

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function fmtNum(n) {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function fmtDate(iso) {
  try {
    return new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch { return iso; }
}

async function fetchJSON(path) {
  try {
    const r = await fetch(path);
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}

/* ---------------- Theme ---------------- */
function getTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
function applyTheme() {
  const t = getTheme();
  document.documentElement.setAttribute('data-theme', t);
  const btn = document.getElementById('theme-toggle');
  if (btn) btn.textContent = t === 'dark' ? '☀️ Sáng' : '🌙 Tối';
}
function toggleTheme() {
  const next = getTheme() === 'dark' ? 'light' : 'dark';
  localStorage.setItem(THEME_KEY, next);
  applyTheme();
}

async function init() {
  applyTheme();
  const toggle = document.getElementById('theme-toggle');
  if (toggle) toggle.addEventListener('click', toggleTheme);
  document.addEventListener('fullscreenchange', () => {
    const btn = document.getElementById('fs-toggle');
    if (btn) btn.textContent = document.fullscreenElement ? '⛶ Thoát toàn màn hình' : '⛶ Toàn màn hình';
  });
  setInterval(tickTimers, 1000);
  if (typeof MutationObserver !== 'undefined' && app) {
    new MutationObserver(() => observeReveals(app)).observe(app, { childList: true, subtree: true });
  }
  if (location.protocol === 'file:') {
    const warn = document.createElement('div');
    warn.className = 'card';
    warn.style.cssText = 'max-width:640px;margin:16px auto;text-align:left';
    warn.innerHTML = '<b>Bạn đang mở file trực tiếp.</b> Web này cần chạy qua máy chủ local mới tải được dữ liệu: mở Terminal trong thư mục esp-review, chạy <code>python3 -m http.server 8000</code>, rồi vào <code>http://localhost:8000</code>.';
    app.parentNode.insertBefore(warn, app);
  }
  route();
  window.addEventListener('hashchange', route);
}

function setCrumbs(parts) {
  crumbs.innerHTML = parts.map((p, i) =>
    i < parts.length - 1
      ? `<a href="#${p.hash}">${esc(p.label)}</a> &rsaquo; `
      : `<span>${esc(p.label)}</span>`).join('');
}

async function route() {
  const mySeq = ++routeSeq;
  const hash = location.hash.replace(/^#/, '');
  const [page, arg] = hash.split('/');
  /* Blocking data: only what the first paint of that view needs.
     Everything else loads in the background after first paint and is
     cached for when the view needs it — the old code awaited every file
     a view could ever use before painting anything (home blocked on
     ~156KB, exam on ~250KB). Views that get background data re-render
     only when it is safe (home has no inputs); the exam page never
     re-renders on background load, so typing/focus is never lost. */
  const blocking = {
    '': [], // home renders from cache/localStorage; data fills in behind
    'class': ['vocab'],
    'topic': ['vocab', 'gloss', 'images'],
    'exam': ['exam'],
    'grammar': ['exercises', 'grammar'],
  };
  const background = {
    '': ['vocab', 'grammar', 'exercises', 'exam'],
    'topic': ['exercises'],
    'exam': ['pool', 'vocab', 'gloss'],
    'grammar': [],
    'class': [],
  };
  const keys = blocking[page] || [];
  if (keys.some(k => !DATA[k])) app.innerHTML = loadingHtml();
  await ensureData(...keys);
  if (mySeq !== routeSeq) return; // user navigated away while loading
  if (page === 'class') renderClass();
  else if (page === 'topic' && arg) renderLesson(parseInt(arg, 10));
  else if (page === 'exam') renderExam();
  else if (page === 'grammar' && arg) renderGrammarTopic(parseInt(arg, 10));
  else if (page === 'grammar') renderGrammarHome();
  else if (page === 'history' && arg) renderHistoryDetail(arg);
  else if (page === 'history') renderHistory();
  else renderHome();
  const bg = background[page] || [];
  if (bg.some(k => !DATA[k])) {
    ensureData(...bg).then(() => {
      if (mySeq !== routeSeq) return;
      if (page === '') renderHome();
      else if (page === 'topic') {
        const tabEx = document.getElementById('tab-ex');
        if (tabEx && tabEx.classList.contains('active')) renderExerciseTab();
      }
      // exam/class/grammar: background data is cached for later use only.
    });
  }
}

/* ---------------- Scroll reveal (home page) ----------------
   Elements with .reveal fade + slide up as they enter the viewport.
   A MutationObserver on #app picks up dynamically rendered content
   (the dashboard re-renders after data loads). If the browser has no
   IntersectionObserver (or the QA harness stub), everything is shown
   immediately instead of staying hidden. */
let revealObserver = null;
function observeReveals(root) {
  const scope = root || document;
  if (!scope.querySelectorAll) return;
  // Plain '.reveal' selector + JS filtering (works in real browsers and in
  // minimal DOM stubs that don't support :not() selectors).
  const els = Array.from(scope.querySelectorAll('.reveal'))
    .filter(el => !el.classList.contains('revealed') && el.getAttribute('data-reveal-observed') === null);
  if (!els.length) return;
  if (typeof IntersectionObserver === 'undefined') {
    els.forEach(el => el.classList.add('revealed'));
    return;
  }
  if (!revealObserver) {
    revealObserver = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (en.isIntersecting) { en.target.classList.add('revealed'); revealObserver.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  }
  els.forEach(el => { el.setAttribute('data-reveal-observed', '1'); revealObserver.observe(el); });
}

/* ---------------- Home dashboard: stats + strengths/weaknesses ----------------
   Everything is computed client-side from localStorage (attempt history,
   learned words, grammar progress). No backend, no new dependencies. */
const DASH_AREAS = {
  explain: { label: 'Từ vựng — Q1', link: '#exam', tip: 'Ôn lại flashcard các topic rồi làm lại Q1 trong đề thi.' },
  reading: { label: 'Đọc hiểu — Q2', link: '#exam', tip: 'Đọc lại các bài đọc trong giáo trình rồi làm Q2.' },
  blank: { label: 'Điền từ ngữ pháp — Q3.1', link: '#grammar', tip: 'Ôn lại thì và dạng động từ ở Lớp Ngữ pháp.' },
  enabling: { label: 'Mô tả chức năng — Q3.2', link: '#grammar/4', tip: 'Ôn lại enable / allow / let / make ở Topic 4.' },
  qa: { label: 'Đặt câu hỏi & trả lời — Q4', link: '#exam', tip: 'Luyện đặt câu hỏi với từ để hỏi (what, when, where, who, how).' },
  grammar: { label: 'Ngữ pháp từng topic', link: '#grammar', tip: 'Mở Lớp Ngữ pháp, làm lại các chuyên đề có tỉ lệ đúng thấp.' },
};
function dayKey(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
/* Accuracy of the Grammar class, from its saved state: MCQ answers are
   compared with the key; open answers use the self-mark or AI verdict.
   True/False grammar rows are not saved, so they are not counted here. */
function grammarAccuracy() {
  if (!DATA.grammar || !DATA.exercises) return { scored: 0, score: 0 };
  const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  let scored = 0, score = 0;
  DATA.grammar.topics.forEach(t => {
    const exs = grammarExercisesFor(t.id);
    const st = grammarTopicState(t.id);
    exs.forEach((ex, i) => {
      if (ex.options && ex.options.length) {
        const chosen = st.mcq[i];
        if (chosen === undefined || !ex.answer) return;
        scored++;
        if (norm(chosen) === norm(ex.answer)) score++;
      } else {
        const ans = (st.answers[i] || '').trim();
        if (!ans) return;
        if (st.marks[i]) { scored++; if (st.marks[i] === 'right') score++; }
        else if (st.ai[i]) {
          scored++;
          score += st.ai[i].verdict === 'correct' ? 1 : (st.ai[i].verdict === 'partial' ? 0.5 : 0);
        }
      }
    });
  });
  return { scored, score };
}
function dashboardData() {
  const hist = loadJSON(HISTORY_KEY);
  const attempts = (Array.isArray(hist) ? hist : []).slice()
    .sort((a, b) => new Date(a.date) - new Date(b.date));
  const learned = loadJSON(LEARNED_KEY);
  const totalTerms = DATA.vocab ? DATA.vocab.topics.reduce((n, t) => n + t.terms.length, 0) : 0;
  const learnedCountTotal = Object.keys(learned).length;
  const perTopic = DATA.vocab ? DATA.vocab.topics.map(t => {
    const done = learnedCount(t);
    return { id: t.id, title: t.title, total: t.terms.length, done,
      pct: t.terms.length ? Math.round(done / t.terms.length * 100) : 0 };
  }) : [];
  // Exam scores
  const scoredAttempts = attempts.filter(a => a.total > 0);
  const pcts = scoredAttempts.map(a => a.earned / a.total * 100);
  const avgPct = pcts.length ? pcts.reduce((s, x) => s + x, 0) / pcts.length : null;
  const bestPct = pcts.length ? Math.max(...pcts) : null;
  const nFinal = attempts.filter(a => a.type === 'final').length;
  const nMock = attempts.filter(a => a.type === 'mock').length;
  // Activity: attempts per day over the last 7 days (oldest -> newest)
  const byDay = {};
  attempts.forEach(a => { const k = dayKey(new Date(a.date)); byDay[k] = (byDay[k] || 0) + 1; });
  const activity = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    activity.push({
      label: i === 0 ? 'Hôm nay' : d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }),
      count: byDay[dayKey(d)] || 0,
    });
  }
  // Streak: consecutive days with >= 1 attempt, counting back from today
  // (or yesterday if nothing was done today yet).
  let streak = 0;
  const cursor = new Date();
  if (!byDay[dayKey(cursor)]) cursor.setDate(cursor.getDate() - 1);
  while (byDay[dayKey(cursor)]) { streak++; cursor.setDate(cursor.getDate() - 1); }
  // Score trend: last 8 attempts, chronological
  const trend = attempts.slice(-8).map(a => ({
    label: new Date(a.date).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }),
    pct: a.total > 0 ? Math.round(a.earned / a.total * 100) : 0,
    title: a.type === 'mock' ? 'Đề luyện tổng hợp' : 'Final Test EIT',
  }));
  // Per-type accuracy from history details (right = 1, partial = 0.5, wrong = 0;
  // unanswered questions are excluded from the denominator)
  const typeAgg = {};
  attempts.forEach(a => (a.details || []).forEach(d => {
    if (!DASH_AREAS[d.kind] || d.result === null || d.result === undefined) return;
    const agg = typeAgg[d.kind] || (typeAgg[d.kind] = { scored: 0, score: 0 });
    agg.scored++;
    agg.score += d.result === 'right' ? 1 : (d.result === 'partial' ? 0.5 : 0);
  }));
  const areas = Object.keys(typeAgg).map(k => ({
    key: k, label: DASH_AREAS[k].label, link: DASH_AREAS[k].link, tip: DASH_AREAS[k].tip,
    scored: typeAgg[k].scored, pct: Math.round(typeAgg[k].score / typeAgg[k].scored * 100),
  }));
  const g = grammarAccuracy();
  if (g.scored > 0) areas.push({ key: 'grammar', label: DASH_AREAS.grammar.label,
    link: '#grammar', tip: DASH_AREAS.grammar.tip, scored: g.scored,
    pct: Math.round(g.score / g.scored * 100) });
  // Strengths = top 3 by accuracy; weaknesses = bottom 3, never overlapping strengths.
  const sorted = areas.slice().sort((a, b) => b.pct - a.pct || b.scored - a.scored);
  const strong = sorted.slice(0, 3);
  const weak = sorted.slice().reverse().filter(a => !strong.includes(a)).slice(0, 3);
  const gStats = grammarStats();
  return { attempts, learnedCountTotal, totalTerms, perTopic, avgPct, bestPct, nFinal, nMock,
    activity, streak, trend, areas, strong, weak,
    grammarDone: gStats.done, grammarTotal: gStats.total,
    lastAttempt: attempts.length ? attempts[attempts.length - 1] : null };
}
function swListHtml(list, kind) {
  if (!list.length) return '<p class="hint">Chưa đủ dữ liệu.</p>';
  return list.map(a => `
    <div class="sw-row">
      <div class="sw-head">
        <span class="sw-label">${esc(a.label)}</span>
        <span class="sw-pct ${a.pct >= 70 ? 'ok' : (a.pct >= 40 ? 'mid' : 'low')}">${a.pct}% · ${a.scored} câu</span>
      </div>
      <div class="progress slim"><div style="width:${a.pct}%"></div></div>
      ${kind === 'weak' ? `<p class="sw-tip">💡 ${esc(a.tip)}</p>
      <button class="btn small" onclick="location.hash='${a.link}'">Ôn lại →</button>` : ''}
    </div>`).join('');
}
function dashboardHtml() {
  const d = dashboardData();
  const pct = x => (x === null || x === undefined) ? '—' : Math.round(x) + '%';
  const maxAct = Math.max(1, ...d.activity.map(a => a.count));
  const activityBars = d.activity.map(a => `
    <div class="bar-col">
      <div class="bar-val">${a.count || ''}</div>
      <div class="bar" style="height:${a.count ? Math.max(6, Math.round(a.count / maxAct * 96)) : 4}px"></div>
      <div class="bar-label">${esc(a.label)}</div>
    </div>`).join('');
  const trendBars = d.trend.length ? d.trend.map(t => `
    <div class="bar-col" title="${esc(t.title)} — ${t.pct}%">
      <div class="bar-val">${t.pct}%</div>
      <div class="bar" style="height:${Math.max(4, t.pct)}px"></div>
      <div class="bar-label">${esc(t.label)}</div>
    </div>`).join('') : '';
  const topicRows = d.perTopic.map(t => `
    <div class="topic-row" onclick="location.hash='#topic/${t.id}'">
      <span class="tr-label">Topic ${t.id}. ${esc(t.title)}</span>
      <span class="progress"><div style="width:${t.pct}%"></div></span>
      <span class="tr-num">${t.done}/${t.total} · ${t.pct}%</span>
    </div>`).join('');
  const analysisEmpty = d.areas.length === 0;
  return `
  <section class="dash">
    <h2>📊 Bảng điều khiển</h2>
    <p class="lead">Tổng quan tiến độ ôn tập của bạn — tính từ dữ liệu lưu trên trình duyệt.</p>
    <div class="dash-stats">
      <div class="dash-stat reveal" style="transition-delay:0ms">
        <span class="ds-label">Từ đã thuộc</span>
        <b class="ds-num">${d.learnedCountTotal}/${d.totalTerms}</b>
        <span class="ds-sub">${d.totalTerms ? Math.round(d.learnedCountTotal / d.totalTerms * 100) : 0}% từ vựng · Ngữ pháp ${d.grammarDone}/${d.grammarTotal} bài</span>
      </div>
      <div class="dash-stat reveal" style="transition-delay:60ms">
        <span class="ds-label">Đề đã làm</span>
        <b class="ds-num">${d.attempts.length}</b>
        <span class="ds-sub">${d.nFinal} Final Test · ${d.nMock} đề trộn</span>
      </div>
      <div class="dash-stat reveal" style="transition-delay:120ms">
        <span class="ds-label">Điểm trung bình</span>
        <b class="ds-num">${pct(d.avgPct)}</b>
        <span class="ds-sub">${d.attempts.length ? `từ ${d.attempts.length} lần nộp` : 'chưa có lần nộp nào'}</span>
      </div>
      <div class="dash-stat reveal" style="transition-delay:180ms">
        <span class="ds-label">Điểm cao nhất</span>
        <b class="ds-num">${pct(d.bestPct)}</b>
        <span class="ds-sub">${d.lastAttempt ? 'gần nhất: ' + fmtDate(d.lastAttempt.date) : 'chưa có lần nộp nào'}</span>
      </div>
    </div>
    <div class="dash-grid">
      <div class="dash-card reveal" style="transition-delay:0ms">
        <h3>Hoạt động 7 ngày qua</h3>
        <div class="bars">${activityBars}</div>
        <div class="streak-line">${d.streak > 0
          ? `🔥 Streak: ${d.streak} ngày liên tiếp làm đề — giữ vững nhé!`
          : 'Chưa có streak — làm một đề hôm nay để bắt đầu!'}</div>
      </div>
      <div class="dash-card reveal" style="transition-delay:80ms">
        <h3>Xu hướng điểm số</h3>
        ${d.trend.length
          ? `<div class="bars">${trendBars}</div><p class="hint">8 lần nộp gần nhất (cũ → mới).</p>`
          : '<p class="empty">Chưa có lần nộp nào — làm xong một đề, điểm của bạn sẽ hiện ở đây.</p>'}
      </div>
    </div>
    <div class="dash-card reveal">
      <h3>Tiến độ từ vựng theo topic</h3>
      <p class="hint">Bấm vào một topic để mở flashcard của topic đó.</p>
      ${topicRows || '<p class="empty">Chưa tải được dữ liệu từ vựng.</p>'}
    </div>
    <div class="dash-grid">
      <div class="dash-card reveal" style="transition-delay:0ms">
        <h3>💪 Điểm mạnh</h3>
        ${analysisEmpty
          ? '<p class="empty">Chưa có dữ liệu — làm một đề để xem phân tích.</p>'
          : swListHtml(d.strong, 'strong')}
      </div>
      <div class="dash-card reveal" style="transition-delay:80ms">
        <h3>🎯 Điểm yếu — cần ôn lại</h3>
        ${analysisEmpty
          ? `<p class="empty">Chưa có dữ liệu — làm một đề để xem phân tích.</p>
             <button class="btn primary" onclick="location.hash='#exam'">Làm một đề thử →</button>`
          : swListHtml(d.weak, 'weak')}
      </div>
    </div>
  </section>`;
}

/* ---------------- Home ---------------- */
function renderHome() {
  setCrumbs([{ label: 'Trang chủ', hash: '' }]);
  const totalTerms = DATA.vocab ? DATA.vocab.topics.reduce((n, t) => n + t.terms.length, 0) : 0;
  const learned = Object.keys(loadJSON(LEARNED_KEY)).length;
  const attempts = loadJSON(HISTORY_KEY);
  const nAttempts = Array.isArray(attempts) ? attempts.length : 0;
  const gs = grammarStats(); // compute once (was 3x per render)
  app.innerHTML = `
    ${dashboardHtml()}
    <h2 class="reveal" style="margin-top:28px">Chọn lớp học</h2>
    <p class="lead reveal">Ôn tập Tiếng Anh chuyên ngành theo giáo trình — học từ vựng bằng flashcard, làm bài tập từng topic, rồi làm đề thi thử.</p>
    <div class="grid home-grid">
      <div class="card reveal" style="transition-delay:0ms" onclick="location.hash='#class'">
        <div class="big">📚</div>
        <h3>Lớp học — 12 Topic</h3>
        <p>Mỗi topic là một bài học: học từ vựng bằng flashcard (nghĩa tiếng Việt, giải nghĩa tiếng Anh, ví dụ), sau đó làm bài tập trong giáo trình.</p>
        <div class="meta">${DATA.vocab ? `12 topic · ${totalTerms} từ vựng` : 'Đang tải dữ liệu…'} · Đã thuộc ${learned} từ</div>
      </div>
      <div class="card reveal" style="transition-delay:70ms" onclick="location.hash='#exam'">
        <div class="big">📝</div>
        <h3>Lớp ôn thi — Final Test EIT</h3>
        <p>Làm thẳng trên web theo đúng form đề Final Test: từ vựng, đọc hiểu, ngữ pháp, speaking &amp; writing. Có đáp án, tự chấm và chấm bằng AI.</p>
        <div class="meta">${DATA.exam ? `${DATA.exam.title} · ${DATA.exam.total_points} điểm` : 'Đang tải dữ liệu…'} · Có thêm đề luyện tổng hợp</div>
      </div>
      <div class="card reveal" style="transition-delay:140ms" onclick="location.hash='#grammar'">
        <div class="big">✍️</div>
        <h3>Lớp Ngữ pháp</h3>
        <p>Ngữ pháp từng topic trong giáo trình: giải thích ngắn gọn + ví dụ, rồi làm bài tập ngữ pháp — chấm bằng AI theo nghĩa.</p>
        <div class="meta">${gs.total ? `12 chuyên đề · ${gs.total} bài tập · Đã làm ${gs.done}` : 'Đang tải dữ liệu…'}</div>
      </div>
      <div class="card reveal" style="transition-delay:210ms" onclick="location.hash='#history'">
        <div class="big">🕘</div>
        <h3>Lịch sử làm bài</h3>
        <p>Xem lại các lần đã nộp bài: điểm số, từng câu hỏi và câu trả lời của bạn kèm đáp án mẫu.</p>
        <div class="meta">${nAttempts ? `${nAttempts} lần đã nộp` : 'Chưa có lần nộp nào'}</div>
      </div>
    </div>`;
  observeReveals(app);
}

/* ---------------- Class: topic grid ---------------- */
function learnedCount(topic) {
  const learned = loadJSON(LEARNED_KEY);
  return topic.terms.filter(t => learned[topic.key + '::' + t.term]).length;
}

function renderClass() {
  setCrumbs([{ label: 'Trang chủ', hash: '' }, { label: 'Lớp học — 12 Topic', hash: 'class' }]);
  if (!DATA.vocab) { app.innerHTML = dataLoadErrorHtml('dữ liệu từ vựng'); return; }
  const cards = DATA.vocab.topics.map(t => {
    const done = learnedCount(t);
    const pct = t.terms.length ? Math.round(done / t.terms.length * 100) : 0;
    return `<div class="card" onclick="location.hash='#topic/${t.id}'">
      <h3>Topic ${t.id}. ${esc(t.title)}</h3>
      <p>${t.terms.length} từ vựng · Bài tập trong giáo trình</p>
      <div class="progress"><div style="width:${pct}%"></div></div>
      <div class="meta">Đã thuộc ${done}/${t.terms.length} từ (${pct}%)</div>
    </div>`;
  }).join('');
  app.innerHTML = `
    <h2>Lớp học — 12 Topic</h2>
    <p class="lead">Bấm vào một topic để học từ vựng bằng flashcard rồi làm bài tập.</p>
    <div class="grid">${cards}</div>`;
}

/* ---------------- Lesson ---------------- */
let lessonFilter = 'all'; // 'all' | 'unlearned'

function renderLesson(id) {
  const topic = DATA.vocab && DATA.vocab.topics.find(t => t.id === id);
  setCrumbs([
    { label: 'Trang chủ', hash: '' },
    { label: 'Lớp học — 12 Topic', hash: 'class' },
    { label: topic ? `Topic ${topic.id}. ${topic.title}` : `Topic ${id}`, hash: `topic/${id}` },
  ]);
  if (!topic) { app.innerHTML = '<p class="empty">Không tìm thấy topic này.</p>'; return; }
  const done = learnedCount(topic);
  deck = null;
  app.innerHTML = `
    <h2>Topic ${topic.id}. ${esc(topic.title)}</h2>
    <div class="progress"><div style="width:${topic.terms.length ? Math.round(done / topic.terms.length * 100) : 0}%"></div></div>
    <div class="progress-label">Đã thuộc ${done}/${topic.terms.length} từ</div>
    <div class="tabs">
      <button class="tab active" id="tab-vocab" onclick="showLessonTab('vocab')">Từ vựng</button>
      <button class="tab" id="tab-ex" onclick="showLessonTab('ex')">Bài tập</button>
    </div>
    <div id="lesson-body"></div>`;
  showLessonTab('vocab');
}

function showLessonTab(which) {
  document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
  const tab = document.getElementById(which === 'vocab' ? 'tab-vocab' : 'tab-ex');
  if (tab) tab.classList.add('active');
  if (which === 'vocab') { renderVocabTab(); return; }
  // Exercises load in the background after the vocab tab paints; if the
  // user opens this tab early, show a spinner and render when ready.
  if (!DATA.exercises) {
    const body = document.getElementById('lesson-body');
    if (body) body.innerHTML = loadingHtml();
    ensureData('exercises').then(() => {
      const tabEx = document.getElementById('tab-ex');
      if (tabEx && tabEx.classList.contains('active')) renderExerciseTab();
    });
    return;
  }
  renderExerciseTab();
}

function glossFor(topicKey, term) {
  return DATA.gloss && DATA.gloss[topicKey] ? (DATA.gloss[topicKey][term] || '') : '';
}

/* Illustration image for a term (Wikimedia Commons, public). Empty when none. */
function imageFor(term) {
  return DATA.images ? (DATA.images[term] || '') : '';
}

/* ---- Flashcards (Quizlet-style): one card at a time, click to flip ---- */
function buildDeck(topic) {
  const learned = loadJSON(LEARNED_KEY);
  const idxs = topic.terms.map((t, i) => i).filter(i =>
    lessonFilter === 'all' || !learned[topic.key + '::' + topic.terms[i].term]);
  deck = { topicId: topic.id, order: idxs, idx: 0, flipped: false, shuffled: false };
}

function renderVocabTab() {
  const body = document.getElementById('lesson-body');
  const id = parseInt(location.hash.split('/')[1], 10);
  const topic = DATA.vocab.topics.find(t => t.id === id);
  if (!deck || deck.topicId !== id) buildDeck(topic);
  const learned = loadJSON(LEARNED_KEY);
  const unlearnedCount = topic.terms.length - learnedCount(topic);
  if (!deck.order.length) {
    body.innerHTML = `
      <div class="toolbar">
        <button class="btn ${lessonFilter === 'all' ? 'active' : ''}" onclick="setFilter('all')">Tất cả (${topic.terms.length})</button>
        <button class="btn ${lessonFilter === 'unlearned' ? 'active' : ''}" onclick="setFilter('unlearned')">Chưa thuộc (${unlearnedCount})</button>
      </div>
      <p class="empty">Bạn đã thuộc hết từ của topic này. 🎉</p>`;
    return;
  }
  const term = topic.terms[deck.order[deck.idx]];
  const key = topic.key + '::' + term.term;
  const isLearned = !!learned[key];
  const vi = glossFor(topic.key, term.term);
  const img = imageFor(term.term);
  /* One-shot entrance animation after a card switch (consumed once). */
  const switchCls = deck.switchDir === 'next' ? ' switch-in-right'
    : deck.switchDir === 'prev' ? ' switch-in-left'
    : deck.switchDir === 'shuffle' ? ' switch-in-fade' : '';
  deck.switchDir = null;
  body.innerHTML = `
    <div class="toolbar">
      <button class="btn ${lessonFilter === 'all' ? 'active' : ''}" onclick="setFilter('all')">Tất cả (${topic.terms.length})</button>
      <button class="btn ${lessonFilter === 'unlearned' ? 'active' : ''}" onclick="setFilter('unlearned')">Chưa thuộc (${unlearnedCount})</button>
      <span class="spacer"></span>
      <span class="hint">Bấm vào thẻ để lật.</span>
    </div>
    <div class="deck">
      <div class="flashcard${deck.flipped ? ' flipped' : ''}${isLearned ? ' learned' : ''}${switchCls}" onclick="flipCard()">
       <div class="flashcard-inner">
        <div class="face front">
          ${img ? `<img class="fc-img" src="${esc(img)}" alt="Minh họa: ${esc(term.term)}" loading="lazy" onerror="this.remove()">` : ''}
          <div class="fc-kicker">Topic ${topic.id} · ${esc(topic.title)}</div>
          <div class="fc-term">${esc(term.term)}</div>
          ${isLearned ? '<div class="badge-learned">Đã thuộc ✓</div>' : ''}
          <div class="fc-hint">Bấm để xem nghĩa</div>
        </div>
        <div class="face back">
          <div class="fc-kicker">${esc(term.term)}</div>
          ${vi ? `<div class="fc-vi">${esc(vi)}</div>` : ''}
          <div class="fc-en">${esc(term.en)}</div>
          ${term.example ? `<div class="fc-ex"><b>Example:</b> ${esc(term.example)}</div>` : ''}
        </div>
       </div>
      </div>
      <div class="deck-controls">
        <button class="btn" onclick="deckPrev()">← Trước</button>
        <span class="deck-progress">${deck.idx + 1} / ${deck.order.length}</span>
        <button class="btn" onclick="deckNext()">Sau →</button>
        <button class="btn" onclick="deckShuffle()">🔀 Xáo trộn</button>
        <button class="btn ${isLearned ? '' : 'primary'}" onclick="deckMarkLearned()">${isLearned ? 'Chưa thuộc' : 'Đã thuộc ✓'}</button>
      </div>
      <div class="hint" style="text-align:center">Đã thuộc ${learnedCount(topic)}/${topic.terms.length} từ trong topic này</div>
    </div>`;
}

function setFilter(f) {
  lessonFilter = f;
  deck = null;
  renderVocabTab();
}

function flipCard() {
  if (!deck) return;
  deck.flipped = !deck.flipped;
  const card = document.querySelector('.flashcard');
  if (card) card.classList.toggle('flipped', deck.flipped);
}
/* Card switch: animate the outgoing card out, swap content, animate the
   new card in. Runs on the outer .flashcard stage so it never fights the
   3D flip, which lives on .flashcard-inner. */
function switchDeck(dir, mutate) {
  if (!deck || !deck.order.length) return;
  if (deck.switching) return;
  const card = document.querySelector('.flashcard');
  /* Snap a flipped card back to its front face instantly so the flip-back
     (0.55s) does not play underneath the 0.16s slide-out. */
  if (card && card.classList.contains('flipped')) {
    const inner = card.querySelector('.flashcard-inner');
    if (inner) inner.style.transition = 'none';
    card.classList.remove('flipped');
    void card.offsetWidth; /* force reflow so the snap applies */
    if (inner) inner.style.transition = '';
  }
  deck.flipped = false;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!card || reduced) { mutate(); renderVocabTab(); return; }
  deck.switching = true;
  deck.switchDir = dir;
  card.classList.add(dir === 'next' ? 'switch-out-left'
    : dir === 'prev' ? 'switch-out-right' : 'switch-out-fade');
  setTimeout(() => {
    mutate();
    deck.switching = false;
    renderVocabTab();
  }, 170);
}
function deckPrev() {
  switchDeck('prev', () => {
    deck.idx = (deck.idx - 1 + deck.order.length) % deck.order.length;
  });
}
function deckNext() {
  switchDeck('next', () => {
    deck.idx = (deck.idx + 1) % deck.order.length;
  });
}
function deckShuffle() {
  switchDeck('shuffle', () => {
    const cur = deck.order[deck.idx];
    deck.order = shuffle(deck.order);
    deck.idx = deck.order.indexOf(cur);
    deck.shuffled = true;
  });
}
function deckMarkLearned() {
  if (!deck || !deck.order.length) return;
  const id = parseInt(location.hash.split('/')[1], 10);
  const topic = DATA.vocab.topics.find(t => t.id === id);
  const term = topic.terms[deck.order[deck.idx]];
  const learned = loadJSON(LEARNED_KEY);
  const key = topic.key + '::' + term.term;
  if (learned[key]) delete learned[key]; else learned[key] = true;
  saveJSON(LEARNED_KEY, learned);
  if (lessonFilter === 'unlearned' && learned[key]) {
    deck.order.splice(deck.idx, 1);
    if (deck.idx >= deck.order.length) deck.idx = 0;
    deck.flipped = false;
  }
  renderVocabTab();
  renderLessonProgress(id);
}
function renderLessonProgress(id) {
  const topic = DATA.vocab.topics.find(t => t.id === id);
  if (!topic) return;
  const done = learnedCount(topic);
  const bar = document.querySelector('.progress > div');
  if (bar) bar.style.width = (topic.terms.length ? Math.round(done / topic.terms.length * 100) : 0) + '%';
  const label = document.querySelector('.progress-label');
  if (label) label.textContent = `Đã thuộc ${done}/${topic.terms.length} từ`;
}

/* ---- Exercises tab (textbook exercises, all 12 topics) ---- */
let exLookup = {}; // `${topicId}-${idx}` -> exercise object (no data in onclick attrs)

function parseTFSet(ex) {
  // Grouped True/False set: "Mark True or False: a) ... b) ..." with answer "a-False, b-True, ..."
  if (!ex.options || ex.options.length !== 2 || ex.options[0] !== 'True' || ex.options[1] !== 'False') return null;
  if (!ex.answer || typeof ex.answer !== 'string') return null;
  const ansParts = [...ex.answer.matchAll(/([a-e]|\d+)[\.\-\)]\s*(True|False)/gi)]
    .map(m => ({ label: m[1].toLowerCase(), value: m[2] }));
  if (ansParts.length < 2) return null;
  const q = ex.question || '';
  const introMatch = q.match(/^(.*?mark true or false:?)\s*/i);
  const intro = introMatch ? introMatch[1] : 'Mark True or False:';
  const rest = introMatch ? q.slice(introMatch[0].length) : q;
  const marks = [...rest.matchAll(/(?:^|\s)([a-e]|\d+)[\.\)]\s+/g)];
  if (marks.length !== ansParts.length) return null;
  const items = marks.map((m, idx) => {
    const start = m.index + m[0].length;
    const end = idx + 1 < marks.length ? marks[idx + 1].index : rest.length;
    return { label: m[1].toLowerCase(), text: rest.slice(start, end).trim().replace(/\s+/g, ' ') };
  });
  if (!items.every((it, idx) => it.label === ansParts[idx].label)) return null;
  return { intro, items: items.map((it, idx) => ({ ...it, value: ansParts[idx].value })) };
}

function renderExerciseTab() {
  const body = document.getElementById('lesson-body');
  const id = parseInt(location.hash.split('/')[1], 10);
  const entry = DATA.exercises ? DATA.exercises[String(id)] : null;
  if (!entry || !entry.exercises || !entry.exercises.length) {
    body.innerHTML = '<p class="empty">Chưa có bài tập cho topic này trong giáo trình trích xuất được.</p>';
    return;
  }
  body.innerHTML = entry.exercises.map((ex, i) => {
    const key = `${id}-${i}`;
    exLookup[key] = ex;
    if (ex.options && ex.options.length) {
      const tf = parseTFSet(ex);
      if (tf) {
        return `<div class="exercise">
          <div class="tag">${esc(ex.type || 'exercise')}</div>
          <div class="q">${i + 1}. ${esc(tf.intro)}</div>
          ${tf.items.map((it, j) => `
            <div class="tf-row" data-tf="${key}-${j}">
              <span class="tf-label">${esc(it.label)}.</span>
              <span class="tf-text">${esc(it.text)}</span>
              <span class="tf-btns">
                <button class="btn small" onclick="answerTF(this, '${key}', ${j}, 'True')">True</button>
                <button class="btn small" onclick="answerTF(this, '${key}', ${j}, 'False')">False</button>
              </span>
              <span class="feedback"></span>
            </div>`).join('')}
          <div class="feedback tf-summary"></div>
        </div>`;
      }
      const opts = ex.options.map(o =>
        `<button class="option" onclick="answerMCQ(this, '${key}')">${esc(o)}</button>`).join('');
      return `<div class="exercise">
        <div class="tag">${esc(ex.type || 'exercise')}</div>
        <div class="q">${i + 1}. ${esc(ex.question)}</div>
        <div class="options">${opts}</div>
        <div class="feedback"></div>
      </div>`;
    }
    return `<div class="exercise">
      <div class="tag">${esc(ex.type || 'exercise')}</div>
      <div class="q">${i + 1}. ${esc(ex.question)}</div>
      ${ex.answer ? `<button class="btn small" onclick="this.nextElementSibling.classList.toggle('show')">Xem đáp án</button>
      <div class="answer-box">${esc(ex.answer)}</div>` : '<span class="hint">Câu hỏi mở — tự trả lời theo bài đọc.</span>'}
    </div>`;
  }).join('');
}

function answerTF(btn, key, j, chosen) {
  const ex = exLookup[key];
  const tf = ex ? parseTFSet(ex) : null;
  if (!tf) return;
  const row = btn.closest('.tf-row');
  const correct = tf.items[j].value;
  const ok = chosen.toLowerCase() === correct.toLowerCase();
  row.querySelectorAll('.tf-btns .btn').forEach(b => { b.disabled = true; });
  btn.classList.add(ok ? 'correct' : 'wrong');
  const fb = row.querySelector('.feedback');
  fb.textContent = ok ? 'Đúng ✓' : 'Sai — đáp án: ' + correct;
  fb.className = 'feedback ' + (ok ? 'ok' : 'no');
  const box = btn.closest('.exercise');
  const rows = box.querySelectorAll('.tf-row');
  let done = 0, right = 0;
  rows.forEach(r => {
    const f = r.querySelector('.feedback');
    if (f && f.textContent) { done++; if (f.classList.contains('ok')) right++; }
  });
  const sum = box.querySelector('.tf-summary');
  if (sum) sum.textContent = done ? `Đã làm ${done}/${rows.length} câu — đúng ${right}.` : '';
}

function answerMCQ(btn, key) {
  const ex = exLookup[key];
  if (!ex) return;
  const box = btn.closest('.exercise');
  const opts = box.querySelectorAll('.option');
  const fb = box.querySelector('.feedback');
  const norm = s => String(s).trim().toLowerCase().replace(/\s+/g, ' ');
  const correct = ex.answer ? norm(ex.answer) : '';
  const chosen = norm(btn.textContent);
  opts.forEach(o => { o.disabled = true; });
  if (!correct) {
    btn.classList.add('correct');
    fb.textContent = 'Đã ghi nhận lựa chọn của bạn.';
    fb.className = 'feedback ok';
    return;
  }
  const isRight = chosen === correct;
  opts.forEach(o => { if (norm(o.textContent) === correct) o.classList.add('correct'); });
  if (isRight) { btn.classList.add('correct'); fb.textContent = 'Đúng rồi ✓'; fb.className = 'feedback ok'; }
  else { btn.classList.add('wrong'); fb.textContent = 'Chưa đúng. Đáp án đúng: ' + ex.answer; fb.className = 'feedback no'; }
}

/* ---------------- Grammar class ---------------- */
function grammarTopicState(topicId) {
  const all = loadJSON(GRAMMAR_KEY);
  const st = all[String(topicId)] || {};
  st.answers = st.answers || {};
  st.mcq = st.mcq || {};
  st.marks = st.marks || {};
  st.ai = st.ai || {};
  return st;
}
function saveGrammarTopicState(topicId, st) {
  const all = loadJSON(GRAMMAR_KEY);
  all[String(topicId)] = st;
  saveJSON(GRAMMAR_KEY, all);
}
function grammarExercisesFor(topicId) {
  const entry = DATA.exercises ? DATA.exercises[String(topicId)] : null;
  if (!entry) return [];
  return (entry.exercises || []).filter(e => e.type === 'grammar');
}
function grammarStats() {
  if (!DATA.grammar || !DATA.exercises) return { total: 0, done: 0 };
  let total = 0, done = 0;
  DATA.grammar.topics.forEach(t => {
    const exs = grammarExercisesFor(t.id);
    total += exs.length;
    const st = grammarTopicState(t.id);
    exs.forEach((ex, i) => {
      if (st.mcq[i] !== undefined || (st.answers[i] && String(st.answers[i]).trim())) done++;
    });
  });
  return { total, done };
}
function grammarTopicDone(topicId) {
  const exs = grammarExercisesFor(topicId);
  const st = grammarTopicState(topicId);
  let done = 0;
  exs.forEach((ex, i) => {
    if (st.mcq[i] !== undefined || (st.answers[i] && String(st.answers[i]).trim())) done++;
  });
  return { done, total: exs.length };
}

function renderGrammarHome() {
  setCrumbs([{ label: 'Trang chủ', hash: '' }, { label: 'Lớp Ngữ pháp', hash: 'grammar' }]);
  if (!DATA.grammar) { app.innerHTML = dataLoadErrorHtml('dữ liệu ngữ pháp'); return; }
  const cards = DATA.grammar.topics.map(t => {
    const p = grammarTopicDone(t.id);
    const pct = p.total ? Math.round(p.done / p.total * 100) : 0;
    return `<div class="card" onclick="location.hash='#grammar/${t.id}'">
      <h3>Topic ${t.id}. ${esc(t.title)}</h3>
      <p><b>${esc(t.point)}</b></p>
      <p>${p.total} bài tập ngữ pháp trong giáo trình</p>
      <div class="progress"><div style="width:${pct}%"></div></div>
      <div class="meta">Đã làm ${p.done}/${p.total} bài (${pct}%)</div>
    </div>`;
  }).join('');
  app.innerHTML = `
    <h2>Lớp Ngữ pháp</h2>
    <p class="lead">Mỗi topic có một chuyên đề ngữ pháp trong giáo trình: giải thích ngắn gọn + ví dụ, rồi làm bài tập — chấm bằng AI theo nghĩa (hoặc tự chấm nếu chưa có key).</p>
    <div class="grid">${cards}</div>`;
}

function grammarMarkControls(topicId, idx, st) {
  const m = st.marks[idx];
  return `<div class="mark-row">
    <span>Tự chấm:</span>
    <button class="btn small ${m === 'right' ? 'primary' : ''}" onclick="setGrammarMark(${topicId}, ${idx}, 'right')">Đúng ✓</button>
    <button class="btn small ${m === 'wrong' ? 'primary' : ''}" onclick="setGrammarMark(${topicId}, ${idx}, 'wrong')">Sai ✗</button>
    ${m ? `<span class="marked ${m === 'right' ? 'ok' : 'no'}">${m === 'right' ? 'Đã chấm: Đúng' : 'Đã chấm: Sai'}</span>` : ''}
  </div>`;
}
function setGrammarMark(topicId, idx, val) {
  const st = grammarTopicState(topicId);
  st.marks[idx] = val;
  saveGrammarTopicState(topicId, st);
  const item = document.querySelector(`[data-gitem="${topicId}-${idx}"]`);
  if (item) {
    const row = item.querySelector('.mark-row');
    if (row) row.outerHTML = grammarMarkControls(topicId, idx, st);
  }
  refreshGrammarProgress(topicId);
}
const grammarSaveTimers = {};
function grammarAnswerInput(topicId, idx, ta) {
  clearTimeout(grammarSaveTimers[topicId + '-' + idx]);
  grammarSaveTimers[topicId + '-' + idx] = setTimeout(() => {
    const st = grammarTopicState(topicId);
    st.answers[idx] = ta.value;
    saveGrammarTopicState(topicId, st);
    refreshGrammarProgress(topicId);
  }, 400);
}
function refreshGrammarProgress(topicId) {
  const p = grammarTopicDone(topicId);
  const bar = document.querySelector('#grammar-progress > div');
  if (bar) bar.style.width = (p.total ? Math.round(p.done / p.total * 100) : 0) + '%';
  const label = document.querySelector('#grammar-progress-label');
  if (label) label.textContent = `Đã làm ${p.done}/${p.total} bài`;
}
function answerGrammarMCQ(btn, topicId, idx) {
  const ex = grammarExercisesFor(topicId)[idx];
  if (!ex) return;
  const box = btn.closest('.exercise');
  const opts = box.querySelectorAll('.option');
  const fb = box.querySelector('.feedback');
  const norm = s => String(s).trim().toLowerCase().replace(/\s+/g, ' ');
  const correct = ex.answer ? norm(ex.answer) : '';
  const chosen = norm(btn.textContent);
  opts.forEach(o => { o.disabled = true; });
  const st = grammarTopicState(topicId);
  st.mcq[idx] = btn.textContent.trim();
  saveGrammarTopicState(topicId, st);
  if (!correct) {
    btn.classList.add('correct');
    fb.textContent = 'Đã ghi nhận lựa chọn của bạn.';
    fb.className = 'feedback ok';
  } else if (chosen === correct) {
    btn.classList.add('correct');
    fb.textContent = 'Đúng rồi ✓';
    fb.className = 'feedback ok';
  } else {
    btn.classList.add('wrong');
    fb.textContent = 'Chưa đúng. Đáp án đúng: ' + ex.answer;
    fb.className = 'feedback no';
    opts.forEach(o => { if (norm(o.textContent) === correct) o.classList.add('correct'); });
  }
  refreshGrammarProgress(topicId);
}
function grammarAiBox(st, idx) {
  return aiBox({ ai: st.ai }, String(idx));
}
async function gradeGrammarAI(topicId) {
  const note = document.getElementById('grammar-ai-note');
  if (!getGeminiKey()) {
    if (note) note.innerHTML = '<div class="notice">Chưa có API key Gemini — chấm AI chưa bật. Nhập key ở lớp ôn thi (mục “Cài đặt chấm AI”) hoặc tự chấm Đúng/Sai ở từng câu.</div>';
    return;
  }
  const exs = grammarExercisesFor(topicId);
  const st = grammarTopicState(topicId);
  const items = [];
  exs.forEach((ex, i) => {
    if (ex.options && ex.options.length) return; // MCQ already rule-checked
    const ans = (st.answers[i] || '').trim();
    if (!ans) return;
    items.push({ key: String(i), question: ex.question, model: ex.answer || ex.question, answer: ans });
  });
  if (!items.length) {
    if (note) note.innerHTML = '<div class="notice">Bạn chưa viết đáp án cho bài tập mở nào — hãy viết vài câu rồi bấm “Chấm tất cả bằng AI”.</div>';
    return;
  }
  if (note) note.innerHTML = '<div class="notice">Đang chấm bằng AI, chờ một chút…</div>';
  try {
    const graded = await gradeOpenItems(items);
    Object.assign(st.ai, graded);
    saveGrammarTopicState(topicId, st);
    if (note) note.innerHTML = '';
    items.forEach(it => {
      const item = document.querySelector(`[data-gitem="${topicId}-${it.key}"]`);
      if (!item) return;
      const html = grammarAiBox(st, it.key);
      const old = item.querySelector('.ai-box');
      if (old) old.outerHTML = html;
      else if (html) { const model = item.querySelector('.model'); if (model) model.insertAdjacentHTML('afterend', html); }
    });
  } catch (err) {
    if (note) note.innerHTML = `<div class="notice">Không gọi được Gemini lúc này (${esc(err.message)}) — các câu mở vẫn chấm được bằng tự chấm Đúng/Sai ở từng câu.</div>`;
  }
}

function renderGrammarTopic(id) {
  const g = DATA.grammar && DATA.grammar.topics.find(t => t.id === id);
  setCrumbs([
    { label: 'Trang chủ', hash: '' },
    { label: 'Lớp Ngữ pháp', hash: 'grammar' },
    { label: g ? `Topic ${g.id}. ${g.title}` : `Topic ${id}`, hash: `grammar/${id}` },
  ]);
  if (!g) { app.innerHTML = '<p class="empty">Không tìm thấy chuyên đề ngữ pháp này.</p>'; return; }
  const exs = grammarExercisesFor(id);
  const st = grammarTopicState(id);
  const p = grammarTopicDone(id);
  const pct = p.total ? Math.round(p.done / p.total * 100) : 0;
  const rules = (g.rules || []).map(r => `
    <div class="rule-card">
      <h4>${esc(r.title)}</h4>
      <p>${esc(r.text)}</p>
      ${r.example ? `<p class="rule-ex"><b>Ví dụ:</b> ${esc(r.example)}</p>` : ''}
    </div>`).join('');
  const exercises = exs.map((ex, i) => {
    const key = `g${id}-${i}`;
    exLookup[key] = ex;
    let body = '';
    if (ex.options && ex.options.length) {
      const tf = parseTFSet(ex);
      if (tf) {
        body = tf.items.map((it, j) => `
          <div class="tf-row" data-tf="${key}-${j}">
            <span class="tf-label">${esc(it.label)}.</span>
            <span class="tf-text">${esc(it.text)}</span>
            <span class="tf-btns">
              <button class="btn small" onclick="answerTF(this, '${key}', ${j}, 'True')">True</button>
              <button class="btn small" onclick="answerTF(this, '${key}', ${j}, 'False')">False</button>
            </span>
            <span class="feedback"></span>
          </div>`).join('') + '<div class="feedback tf-summary"></div>';
      } else {
        body = `<div class="options">${ex.options.map(o =>
          `<button class="option" onclick="answerGrammarMCQ(this, ${id}, ${i})">${esc(o)}</button>`).join('')}</div>
          <div class="feedback"></div>`;
      }
    } else {
      body = `
        <textarea placeholder="Viết đáp án của bạn…" oninput="grammarAnswerInput(${id}, ${i}, this)">${esc(st.answers[i] || '')}</textarea>
        <div style="margin-top:10px">
          <button class="btn small" onclick="revealModel(this)">Xem đáp án mẫu</button>
        </div>
        ${ex.answer ? `<div class="model">${esc(ex.answer)}</div>` : `<div class="model">Câu hỏi mở — chấm bằng AI theo nghĩa, hoặc tự chấm sau khi đối chiếu với bài trong giáo trình.</div>`}
        ${grammarAiBox(st, i)}
        ${grammarMarkControls(id, i, st)}`;
    }
    return `<div class="exercise" data-gitem="${id}-${i}">
      <div class="tag">Bài ${i + 1} · grammar</div>
      <div class="q">${esc(ex.question)}</div>
      ${body}
    </div>`;
  }).join('');
  app.innerHTML = `
    <h2>Topic ${g.id}. ${esc(g.title)} — ${esc(g.point)}</h2>
    <div class="progress" id="grammar-progress"><div style="width:${pct}%"></div></div>
    <div class="progress-label" id="grammar-progress-label">Đã làm ${p.done}/${p.total} bài</div>
    <div class="grammar-summary"><p>${esc(g.summary)}</p></div>
    <h3>Cách dùng</h3>
    <div class="rules">${rules}</div>
    <h3 style="margin-top:24px">Bài tập trong giáo trình</h3>
    <div id="grammar-ai-note"></div>
    <div style="margin-bottom:16px">
      <button class="btn primary" onclick="gradeGrammarAI(${id})">Chấm tất cả bằng AI</button>
      <span class="hint">Chấm các câu mở đã viết đáp án trong 1 lần gọi AI; câu trắc nghiệm chấm ngay khi bấm chọn.</span>
    </div>
    ${exercises || '<p class="empty">Chưa có bài tập ngữ pháp cho topic này.</p>'}`;
}

/* ---------------- Exam engine (shared by Final Test + mixed mock) ---------------- */
function examState(key) {
  const s = loadJSON(key);
  s.answers = s.answers || {};
  s.marks = s.marks || {};
  s.ai = s.ai || {};
  s.checked = s.checked || {};
  return s;
}
function saveExamState(key, s) { saveJSON(key, s); }

function blankMatches(val, expected) {
  const v = String(val || '').trim().toLowerCase();
  if (!v) return false;
  const alts = Array.isArray(expected) ? expected : [expected];
  return alts.some(a => String(a).trim().toLowerCase() === v);
}

/* Per-question detail list used for scoring + history.
   result: 'right' | 'partial' | 'wrong' | null (unanswered) */
/* Sentence snippet around a fill-in blank, so history review makes sense. */
function blankContext(sec, blankIdx) {
  const text = sec.fill_text && sec.fill_text[0] ? sec.fill_text[0].text : '';
  const marker = new RegExp('\\(' + (blankIdx + 1) + ' - [^)]+\\)');
  const m = text.match(marker);
  if (!m) return `Chỗ trống ${blankIdx + 1} (điền từ)`;
  const start = Math.max(0, m.index - 60);
  const end = Math.min(text.length, m.index + m[0].length + 60);
  return '…' + text.slice(start, end).replace(marker, '___').trim() + '…';
}

function questionDetails(examObj, st, pfx) {
  const details = [];
  examObj.sections.forEach(sec => {
    if (sec.kind === 'explain') {
      sec.items.forEach((it, i) => {
        const key = `${pfx.explain}-${i}`;
        details.push({ key, kind: 'explain', section: sec.title, q: it.term,
          user: st.answers[key] || '', model: it.model,
          result: resolveOpenResult(st, key), points: sec.points / sec.items.length });
      });
    } else if (sec.kind === 'reading') {
      sec.items.forEach((it, i) => {
        const key = `${pfx.reading}-${i}`;
        details.push({ key, kind: 'reading', section: sec.title, q: it.q,
          user: st.answers[key] || '', model: it.model,
          result: resolveOpenResult(st, key), points: sec.points / sec.items.length });
      });
    } else if (sec.kind === 'grammar') {
      const blanks = sec.fill_text[0].blanks;
      blanks.forEach((ans, i) => {
        const key = `${pfx.blank}-${i}`;
        const val = st.answers[key] || '';
        const chk = st.checked[key];
        details.push({ key, kind: 'blank', section: sec.title,
          q: blankContext(sec, i), user: val,
          model: Array.isArray(ans) ? ans.join(' / ') : ans,
          result: chk === undefined ? null : (chk ? 'right' : 'wrong'),
          points: sec.points / (blanks.length + sec.enabling.length) });
      });
      sec.enabling.forEach((it, i) => {
        const key = `${pfx.enabling}-${i}`;
        details.push({ key, kind: 'enabling', section: sec.title, q: it.item,
          user: st.answers[key] || '', model: it.model,
          result: resolveOpenResult(st, key),
          points: sec.points / (blanks.length + sec.enabling.length) });
      });
    } else if (sec.kind === 'qa') {
      sec.items.forEach((it, i) => {
        const key = `${pfx.qa}-${i}`;
        const uq = st.answers[key + '-q'] || '';
        const ua = st.answers[key + '-a'] || '';
        const user = (uq ? 'Q: ' + uq : '') + (uq && ua ? '\n' : '') + (ua ? 'A: ' + ua : '');
        details.push({ key, kind: 'qa', section: sec.title, q: it.q,
          user, model: `Q: ${it.model_q}\nA: ${it.model_a}`,
          result: resolveOpenResult(st, key), points: sec.points / sec.items.length });
      });
    }
  });
  return details;
}
function resolveOpenResult(st, key) {
  if (st.marks[key]) return st.marks[key] === 'right' ? 'right' : 'wrong';
  const a = st.ai[key];
  if (!a) return null;
  return a.verdict === 'correct' ? 'right' : (a.verdict === 'partial' ? 'partial' : 'wrong');
}
function scoreExam(examObj, st, pfx) {
  const details = questionDetails(examObj, st, pfx);
  let earned = 0, total = 0, correct = 0, answered = 0, attempted = 0;
  details.forEach(d => {
    total += d.points;
    if (d.user && String(d.user).trim()) attempted++;
    if (d.result === 'right') { earned += d.points; correct++; answered++; }
    else if (d.result === 'partial') { earned += d.points / 2; correct += 0.5; answered++; }
    else if (d.result === 'wrong') { answered++; }
  });
  return { earned, total, correct, totalQ: details.length, answered, attempted, details };
}

function aiBox(st, key) {
  const a = st.ai[key];
  if (!a) return '';
  const label = a.verdict === 'correct' ? 'AI chấm: Đúng ✓' : (a.verdict === 'partial' ? 'AI chấm: Đúng một phần' : 'AI chấm: Chưa đúng');
  const cls = a.verdict === 'correct' ? 'ok' : (a.verdict === 'partial' ? 'partial' : 'no');
  return `<div class="ai-box ${cls}"><b>${label}</b>${a.feedback ? `<div>${esc(a.feedback)}</div>` : ''}</div>`;
}
function selfMarkControls(key, type) {
  const st = examState(type === 'mock' ? MOCK_KEY : EXAM_KEY);
  const m = st.marks[key];
  return `<div class="mark-row">
    <span>Tự chấm:</span>
    <button class="btn small ${m === 'right' ? 'primary' : ''}" onclick="setMark('${key}', 'right', '${type}')">Đúng ✓</button>
    <button class="btn small ${m === 'wrong' ? 'primary' : ''}" onclick="setMark('${key}', 'wrong', '${type}')">Sai ✗</button>
    ${m ? `<span class="marked ${m === 'right' ? 'ok' : 'no'}">${m === 'right' ? 'Đã chấm: Đúng' : 'Đã chấm: Sai'}</span>` : ''}
  </div>`;
}
/* Targeted in-place updates (no full exam re-render: keeps scroll + input focus). */
function refreshScorePanel(type) {
  const container = document.querySelector(`[data-exam-type="${type}"]`);
  if (!container) return;
  const stateKey = type === 'mock' ? MOCK_KEY : EXAM_KEY;
  const examObj = type === 'mock' ? (loadJSON(MOCK_KEY).exam || null) : DATA.exam;
  if (!examObj) return;
  const pfx = type === 'mock' ? MOCK_PFX : FINAL_PFX;
  const sc = scoreExam(examObj, examState(stateKey), pfx);
  const panel = container.querySelector('.score-panel');
  if (!panel) return;
  const set = (cls, v) => { const el = panel.querySelector('.' + cls); if (el) el.textContent = v; };
  set('sc-earned', `${fmtNum(sc.earned)}/${fmtNum(sc.total)}`);
  set('sc-correct', `${fmtNum(sc.correct)}/${sc.totalQ}`);
  set('sc-answered', `${sc.attempted}/${sc.totalQ}`);
}
function refreshAiBoxes(type, st) {
  const container = document.querySelector(`[data-exam-type="${type}"]`);
  if (!container) return;
  Object.keys(st.ai || {}).forEach(key => {
    const item = container.querySelector(`[data-qkey="${key}"]`);
    if (!item) return;
    const html = aiBox(st, key);
    if (!html) return;
    const old = item.querySelector('.ai-box');
    if (old) old.outerHTML = html;
    else { const model = item.querySelector('.model'); if (model) model.insertAdjacentHTML('afterend', html); }
  });
}
function setMark(key, val, type) {
  const k = type === 'mock' ? MOCK_KEY : EXAM_KEY;
  const st = examState(k);
  st.marks[key] = val;
  saveExamState(k, st);
  const item = document.querySelector(`[data-exam-type="${type}"] [data-qkey="${key}"]`);
  if (item) {
    const row = item.querySelector('.mark-row');
    if (row) row.outerHTML = selfMarkControls(key, type);
  }
  refreshScorePanel(type);
}
function revealModel(btn) {
  const host = btn.closest('.exam-item, .exercise');
  const box = host ? host.querySelector('.model') : null;
  if (box) box.classList.toggle('show');
  btn.textContent = box && box.classList.contains('show') ? 'Ẩn đáp án mẫu' : 'Xem đáp án mẫu';
}
function bindTextareas(host, stateKey) {
  // Debounced autosave (400ms): keeps typing smooth and localStorage writes light.
  host.querySelectorAll('textarea[data-key]').forEach(ta => {
    ta.addEventListener('input', () => {
      clearTimeout(ta._saveTimer);
      ta._saveTimer = setTimeout(() => {
        const st = examState(stateKey);
        st.answers[ta.dataset.key] = ta.value;
        saveExamState(stateKey, st);
      }, 400);
    });
  });
}
/* Flush any pending debounced textarea saves into state (call before grading/submit). */
function syncTextareasFromDOM(container, stateKey) {
  const host = container || document;
  const st = examState(stateKey);
  let changed = false;
  host.querySelectorAll('textarea[data-key]').forEach(ta => {
    clearTimeout(ta._saveTimer);
    if (st.answers[ta.dataset.key] !== ta.value) { st.answers[ta.dataset.key] = ta.value; changed = true; }
  });
  if (changed) saveExamState(stateKey, st);
  return st;
}

function renderExplainSection(host, sec, st, ctx) {
  sec.items.forEach((it, i) => {
    const key = `${ctx.pfx.explain}-${i}`;
    const div = document.createElement('div');
    div.className = 'exam-item';
    div.dataset.qkey = key;
    div.innerHTML = `
      ${it.topicTitle ? `<div class="tag">Topic ${it.topic} · ${esc(it.topicTitle)}</div>` : ''}
      <div class="q">${String.fromCharCode(97 + i)}) ${esc(it.term)}</div>
      <textarea placeholder="Viết giải nghĩa + ví dụ của bạn…" data-key="${key}">${esc(st.answers[key] || '')}</textarea>
      <div style="margin-top:10px">
        <button class="btn small" onclick="revealModel(this)">Xem đáp án mẫu</button>
      </div>
      <div class="model">${esc(it.model)}</div>
      ${aiBox(st, key)}
      ${selfMarkControls(key, ctx.type)}`;
    host.appendChild(div);
  });
  bindTextareas(host, ctx.stateKey);
}
function renderReadingSection(host, sec, st, ctx) {
  const pass = document.createElement('div');
  pass.className = 'passage';
  pass.innerHTML = `<h3>${esc(sec.passage_title || 'Reading')}</h3>` +
    sec.passage.map(p => `<p>${esc(p)}</p>`).join('');
  host.appendChild(pass);
  sec.items.forEach((it, i) => {
    const key = `${ctx.pfx.reading}-${i}`;
    const div = document.createElement('div');
    div.className = 'exam-item';
    div.dataset.qkey = key;
    div.innerHTML = `
      <div class="q">${i + 1}. ${esc(it.q)}</div>
      <textarea placeholder="Viết đáp án của bạn…" data-key="${key}">${esc(st.answers[key] || '')}</textarea>
      <div style="margin-top:10px">
        <button class="btn small" onclick="revealModel(this)">Xem đáp án mẫu</button>
      </div>
      <div class="model">${esc(it.model)}</div>
      ${aiBox(st, key)}
      ${selfMarkControls(key, ctx.type)}`;
    host.appendChild(div);
  });
  bindTextareas(host, ctx.stateKey);
}
function renderGrammarSection(host, sec, st, ctx) {
  const fill = sec.fill_text[0];
  const div = document.createElement('div');
  div.className = 'exam-item';
  const parts = fill.text.split(/\((\d+) - [^)]+\)/);
  let html = '<div class="q">1. Điền dạng đúng / từ đúng vào chỗ trống. (Chấm tự động.)</div><div class="fill-text">';
  parts.forEach((part, i) => {
    if (i % 2 === 1) {
      const n = parseInt(part, 10);
      const v = st.answers[`${ctx.pfx.blank}-${n - 1}`] || '';
      const chk = st.checked[`${ctx.pfx.blank}-${n - 1}`];
      const cls = chk === true ? 'right' : (chk === false ? 'wrong' : '');
      html += `<input class="blank ${cls}" data-blank="${n - 1}" value="${esc(v)}" placeholder="(${n})">`;
    } else {
      html += esc(part);
    }
  });
  html += '</div>';
  html += `<div style="margin-top:14px"><button class="btn primary" onclick="checkGrammar('${ctx.type}')">Chấm</button>
    <span class="feedback" data-grammar-result></span></div>`;
  div.innerHTML = html;
  host.appendChild(div);
  div.querySelectorAll('input.blank').forEach(inp => {
    // Debounced save (400ms, like textareas): the old code wrote the whole
    // exam state to localStorage on every keystroke.
    inp.addEventListener('input', () => {
      clearTimeout(inp._saveTimer);
      inp._saveTimer = setTimeout(() => {
        const st2 = examState(ctx.stateKey);
        st2.answers[`${ctx.pfx.blank}-${inp.dataset.blank}`] = inp.value;
        saveExamState(ctx.stateKey, st2);
      }, 400);
    });
  });
  const h = document.createElement('h3');
  h.textContent = '2. Describe the function of these features (dùng động từ enable / allow / let … nếu phù hợp).';
  host.appendChild(h);
  sec.enabling.forEach((it, i) => {
    const key = `${ctx.pfx.enabling}-${i}`;
    const d = document.createElement('div');
    d.className = 'exam-item';
    d.dataset.qkey = key;
    d.innerHTML = `
      <div class="q">${String.fromCharCode(97 + i)}. ${esc(it.item)}</div>
      <textarea placeholder="Viết câu của bạn với enable / allow…" data-key="${key}">${esc(st.answers[key] || '')}</textarea>
      <div style="margin-top:10px">
        <button class="btn small" onclick="revealModel(this)">Xem đáp án mẫu</button>
      </div>
      <div class="model">${esc(it.model)}</div>
      ${aiBox(st, key)}
      ${selfMarkControls(key, ctx.type)}`;
    host.appendChild(d);
  });
  bindTextareas(host, ctx.stateKey);
}
function checkGrammar(type) {
  const stateKey = type === 'mock' ? MOCK_KEY : EXAM_KEY;
  const examObj = type === 'mock' ? (loadJSON(MOCK_KEY).exam || null) : DATA.exam;
  const pfx = type === 'mock' ? MOCK_PFX : FINAL_PFX;
  if (!examObj) return;
  const sec = examObj.sections.find(s => s.kind === 'grammar');
  const blanks = sec.fill_text[0].blanks;
  const st = examState(stateKey);
  let right = 0;
  document.querySelectorAll(`[data-exam-type="${type}"] input.blank`).forEach(inp => {
    const i = parseInt(inp.dataset.blank, 10);
    const ok = blankMatches(inp.value, blanks[i]);
    inp.classList.toggle('right', ok);
    inp.classList.toggle('wrong', !ok);
    st.checked[`${pfx.blank}-${i}`] = ok;
    if (ok) right++;
  });
  saveExamState(stateKey, st);
  const host = document.querySelector(`[data-exam-type="${type}"]`);
  const fb = host && host.querySelector('[data-grammar-result]');
  if (fb) {
    fb.textContent = `Đúng ${right}/${blanks.length} chỗ trống.`;
    fb.className = 'feedback ' + (right === blanks.length ? 'ok' : 'no');
  }
  refreshScorePanel(type);
}
function renderQASection(host, sec, st, ctx) {
  const ctxEl = document.createElement('div');
  ctxEl.className = 'context-box';
  ctxEl.innerHTML = esc(sec.context).replace(/\((\d+)\)/g, '<u>($1)</u>');
  host.appendChild(ctxEl);
  sec.items.forEach((it, i) => {
    const key = `${ctx.pfx.qa}-${i}`;
    const div = document.createElement('div');
    div.className = 'exam-item';
    div.dataset.qkey = key;
    div.innerHTML = `
      <div class="q">${i + 1}. Form the question for the underlined words: ${esc(it.q)}</div>
      <textarea placeholder="Câu hỏi của bạn…" data-key="${key}-q">${esc(st.answers[key + '-q'] || '')}</textarea>
      <textarea placeholder="Câu trả lời của bạn…" data-key="${key}-a" style="margin-top:8px">${esc(st.answers[key + '-a'] || '')}</textarea>
      <div style="margin-top:10px">
        <button class="btn small" onclick="revealModel(this)">Xem đáp án mẫu</button>
      </div>
      <div class="model"><b>Q:</b> ${esc(it.model_q)}<br><b>A:</b> ${esc(it.model_a)}</div>
      ${aiBox(st, key)}
      ${selfMarkControls(key, ctx.type)}`;
    host.appendChild(div);
  });
  bindTextareas(host, ctx.stateKey);
}

function renderExamBlock(container, examObj, stateKey, pfx, type, extraButtons) {
  const st = examState(stateKey);
  const sc = scoreExam(examObj, st, pfx);
  container.setAttribute('data-exam-type', type);
  container.innerHTML = `
    <div class="score-panel">
      <div class="stat timer" data-timer-for="${type}"><b>60:00</b><span>Thời gian còn lại</span></div>
      <div class="stat"><b class="sc-earned">${fmtNum(sc.earned)}/${fmtNum(sc.total)}</b><span>Điểm (ngữ pháp tự động + tự chấm / AI)</span></div>
      <div class="stat"><b class="sc-correct">${fmtNum(sc.correct)}/${sc.totalQ}</b><span>Câu đúng / tổng số câu</span></div>
      <div class="stat"><b class="sc-answered">${sc.attempted}/${sc.totalQ}</b><span>Đã làm</span></div>
      <span class="spacer" style="flex:1"></span>
      ${extraButtons || ''}
      <button class="btn" onclick="gradeExamAI('${type}')">Chấm bằng AI</button>
      <button class="btn primary" onclick="submitExam('${type}')">Nộp bài &amp; lưu lịch sử</button>
    </div>
    <div class="exam-sections"></div>`;
  const host = container.querySelector('.exam-sections');
  const ctx = { stateKey, pfx, type };
  examObj.sections.forEach(sec => {
    const div = document.createElement('div');
    div.innerHTML = `<h3>${esc(sec.title)} <span style="color:var(--muted);font-size:14px;font-weight:400">(${sec.points} điểm)</span></h3>
      <p class="lead">${esc(sec.instruction || '')}</p>`;
    host.appendChild(div);
    if (sec.kind === 'explain') renderExplainSection(div, sec, st, ctx);
    else if (sec.kind === 'reading') renderReadingSection(div, sec, st, ctx);
    else if (sec.kind === 'grammar') renderGrammarSection(div, sec, st, ctx);
    else if (sec.kind === 'qa') renderQASection(div, sec, st, ctx);
  });
}

/* ---------------- Mixed mock exam (Final-Test form) ---------------- */
function buildFillText(fillItems) {
  let n = 0;
  const blanks = [];
  const parts = fillItems.map(it => {
    let t = it.text;
    it.answers.forEach((alts, gi) => {
      n++;
      const hint = (it.hints && it.hints[gi]) || '…';
      t = t.replace('___', `(${n} - ${hint})`);
      blanks.push(alts.length === 1 ? alts[0] : alts);
    });
    return t;
  });
  return { text: parts.join(' '), blanks };
}

function buildMockExam() {
  const pool = DATA.pool;
  if (!pool) return null;
  // Q1: 5 terms from 5 distinct topics, no repeated term in one exam
  // (some terms appear in more than one topic, e.g. "router")
  const topics = shuffle(DATA.vocab.topics);
  const usedQ1Terms = new Set();
  const q1Items = [];
  for (const t of topics) {
    if (q1Items.length >= 5) break;
    const candidates = shuffle(t.terms).filter(x => !usedQ1Terms.has(x.term));
    if (!candidates.length) continue;
    const term = candidates[0];
    usedQ1Terms.add(term.term);
    const vi = glossFor(t.key, term.term);
    q1Items.push({ term: term.term, topic: t.id, topicTitle: t.title,
      model: `${term.en} Example: ${term.example || ''}${vi ? ` (Nghĩa tiếng Việt: ${vi})` : ''}`.trim() });
  }
  // Q2: one topic's reading passage + its comprehension questions
  const reading = pool.readings[Math.floor(Math.random() * pool.readings.length)];
  // Q3.1: 9 blanks from grammar exercises across topics (round-robin by topic)
  const byTopic = {};
  shuffle(pool.fill).forEach(it => { (byTopic[it.topic] = byTopic[it.topic] || []).push(it); });
  const topicIds = shuffle(Object.keys(byTopic).map(Number));
  const picked = [];
  let gaps = 0;
  let round = 0;
  while (gaps < 9 && round < 10) {
    let added = false;
    for (const tid of topicIds) {
      const arr = byTopic[tid];
      if (!arr || !arr.length) continue;
      const it = arr[0];
      if (gaps + it.gaps <= 9 || gaps < 9 && picked.length === 0) {
        picked.push(arr.shift());
        gaps += it.gaps;
        added = true;
        if (gaps >= 9) break;
      }
    }
    if (!added) break;
    round++;
  }
  // fill remaining gaps with any single-gap items if still short
  if (gaps < 9) {
    for (const tid of topicIds) {
      const arr = byTopic[tid] || [];
      while (arr.length && gaps < 9) {
        const it = arr.shift();
        if (gaps + it.gaps <= 9) { picked.push(it); gaps += it.gaps; }
      }
      if (gaps >= 9) break;
    }
  }
  const fillText = buildFillText(picked);
  // Q3.2: 8 enabling items — prefer ones with enabling verbs, spread across topics
  const enablingPool = shuffle(pool.enabling);
  const withVerb = enablingPool.filter(e => e.enabling);
  const rest = enablingPool.filter(e => !e.enabling);
  const enablingPicked = [];
  const usedTerms = new Set();
  const usedTopics = new Set();
  function takeEnabling(src, n) {
    for (const e of src) {
      if (enablingPicked.length >= n) break;
      if (usedTerms.has(e.item)) continue;
      enablingPicked.push(e);
      usedTerms.add(e.item);
      usedTopics.add(e.topic);
    }
  }
  takeEnabling(withVerb, 4);
  takeEnabling(rest, 8);
  // Q4: one context
  const q4 = pool.q4[Math.floor(Math.random() * pool.q4.length)];
  return {
    title: 'Đề luyện tổng hợp',
    total_points: 45,
    generatedAt: new Date().toISOString(),
    q2topic: reading.topic,
    q4id: q4.id,
    sections: [
      { id: 'mq1', kind: 'explain', title: 'Question 1 - Vocabulary', points: 10,
        instruction: 'Explain the meaning of each following term and give an example. (Tự viết giải nghĩa + ví dụ, bấm Xem đáp án mẫu để đối chiếu.)',
        items: q1Items },
      { id: 'mq2', kind: 'reading', title: 'Question 2 - Reading', points: 10,
        instruction: `Đọc đoạn văn Topic ${reading.topic} rồi trả lời các câu hỏi. Viết đáp án rồi bấm Xem đáp án mẫu, tự chấm Đúng/Sai.`,
        passage_title: reading.passage_title, passage: reading.passage, items: reading.items },
      { id: 'mq3', kind: 'grammar', title: 'Question 3 - Grammar', points: 17,
        instruction: 'Điền dạng đúng / từ đúng vào chỗ trống (lấy từ các bài tập ngữ pháp trong giáo trình). Chấm tự động.',
        fill_text: [fillText], enabling: enablingPicked },
      { id: 'mq4', kind: 'qa', title: 'Question 4 - Speaking & Writing', points: 8,
        instruction: 'Form the question for the underlined words and answer. Đặt câu hỏi rồi trả lời, bấm Xem đáp án mẫu để đối chiếu.',
        context: q4.context, items: q4.items },
    ],
  };
}

function mockState() { return examState(MOCK_KEY); }
async function generateMock(confirmFirst) {
  const cur = loadJSON(MOCK_KEY);
  if (confirmFirst && cur.exam && Object.keys(cur.answers || {}).length && !confirm('Tạo đề mới sẽ xóa bài làm của đề hiện tại. Tiếp tục?')) return;
  // Pool/vocab/gloss load in the background on the exam page; make sure
  // they are ready before building (exam route no longer blocks on them).
  await ensureData('pool', 'vocab', 'gloss');
  const exam = buildMockExam();
  if (!exam) { alert('Chưa tải được dữ liệu đề trộn.'); return; }
  saveJSON(MOCK_KEY, { exam, answers: {}, marks: {}, ai: {}, checked: {} });
  renderExam();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function retryMock() {
  const cur = loadJSON(MOCK_KEY);
  if (!cur.exam) return;
  if (Object.keys(cur.answers || {}).length && !confirm('Xóa hết bài làm của đề này và làm lại từ đầu?')) return;
  saveJSON(MOCK_KEY, { exam: cur.exam, answers: {}, marks: {}, ai: {}, checked: {}, startedAt: Date.now() });
  timerWarned = {};
  renderExam();
}
function resetExamState(stateKey, type) {
  if (!confirm('Xóa hết bài làm và tự chấm của đề thi này?')) return;
  if (type === 'mock') {
    const cur = loadJSON(MOCK_KEY);
    saveJSON(MOCK_KEY, { exam: cur.exam || null, answers: {}, marks: {}, ai: {}, checked: {}, startedAt: Date.now() });
  } else {
    saveJSON(EXAM_KEY, { answers: {}, marks: {}, ai: {}, checked: {}, startedAt: Date.now() });
  }
  timerWarned = {};
  renderExam();
}

/* ---------------- Exam page: Final Test + mixed mock + AI settings + chat ---------------- */
function renderExam() {
  setCrumbs([{ label: 'Trang chủ', hash: '' }, { label: 'Lớp ôn thi', hash: 'exam' }]);
  const ex = DATA.exam;
  const mock = loadJSON(MOCK_KEY);
  const keySet = !!getGeminiKey();
  app.innerHTML = `
    <h2>Lớp ôn thi</h2>
    <div class="exam-toolbar">
      <button class="btn" id="fs-toggle" onclick="toggleFullscreen()">⛶ Toàn màn hình</button>
    </div>
    <p class="lead">Làm thẳng trên web theo đúng form đề Final Test. Ngữ pháp điền từ được chấm tự động; các câu mở có thể chấm bằng AI (Gemini) hoặc tự chấm Đúng/Sai.</p>
    <details class="settings-box">
      <summary>⚙️ Cài đặt chấm AI (Gemini) ${keySet ? '· đã có key ✓' : '· chưa có key'}</summary>
      ${keySet ? `
      <p class="lead">Chấm AI đang bật — key đã có sẵn, bạn không cần nhập gì thêm.</p>
      <div class="settings-row">
        <span class="key-masked" title="Key đã được che bớt">🔑 ${maskGeminiKey(getGeminiKey())}</span>
        ${geminiKeySource() === 'browser' ? '<button class="btn" onclick="clearGeminiKey()">Xóa key</button>' : ''}
      </div>
      <div id="gemini-status" class="hint">Đã có key Gemini — chấm AI đang bật.</div>
      ${geminiKeySource() === 'file' ? '<p class="hint">Key được nạp sẵn từ file <code>config.local.js</code> trên máy này — xóa file đó để gỡ key.</p>' : ''}` : `
      <p class="lead">Nhập API key Gemini để bật chấm AI và chatbot. Key chỉ lưu trong trình duyệt của bạn, không gửi đi đâu khác và không lưu vào repo.</p>
      <div class="settings-row">
        <input type="password" id="gemini-key-input" placeholder="Dán API key Gemini" value="">
        <button class="btn primary" onclick="saveGeminiKey()">Lưu key</button>
      </div>
      <div id="gemini-status" class="hint">Chưa có key: các câu mở dùng tự chấm Đúng/Sai.</div>
      <p class="hint">Hoặc tạo file <code>config.local.js</code> cạnh <code>index.html</code> với nội dung <code>window.GEMINI_API_KEY = 'KEY_CUA_BAN';</code> (file này đã có trong .gitignore nên không bao giờ bị commit).</p>`}
    </details>
    <div id="ai-note"></div>
    <div id="timer-note"></div>
    <h2 style="margin-top:24px">${ex ? esc(ex.title) : 'Final Test - EIT'}</h2>
    <div id="final-block"></div>
    <hr class="divider">
    <h2>Đề luyện tổng hợp</h2>
    <p class="lead">Đề mới theo đúng form Final Test: Q1 từ vựng (5 từ từ 5 topic khác nhau), Q2 đọc hiểu (1 bài đọc trong giáo trình), Q3 ngữ pháp (9 chỗ trống + 8 câu mô tả chức năng), Q4 đặt câu hỏi. Mỗi lần tạo là một đề khác.</p>
    <div id="mock-block"></div>
    <hr class="divider">
    <div class="chat-box">
      <h3>💬 Hỏi về đáp án</h3>
      <p class="lead">Hỏi Gemini vì sao một đáp án đúng/sai, dựa trên đề thi và đáp án mẫu.</p>
      <div id="chat-thread">${chatThread.map(m =>
        `<div class="chat-msg ${m.role}"><b>${m.role === 'user' ? 'Bạn' : 'Gemini'}:</b> ${esc(m.text)}</div>`).join('') || '<p class="hint">Chưa có câu hỏi nào.</p>'}</div>
      <div class="chat-input">
        <input id="chat-q" placeholder="Ví dụ: Vì sao câu 3 phần đọc hiểu lại là False?" onkeydown="if(event.key==='Enter') askChat()">
        <button class="btn primary" onclick="askChat()">Hỏi</button>
      </div>
      <div id="chat-status" class="hint"></div>
    </div>
    <p style="margin-top:18px"><a href="#history">Xem lịch sử làm bài →</a></p>`;
  const finalBlock = document.getElementById('final-block');
  if (ex) {
    if (examStartedAt('final')) {
      renderExamBlock(finalBlock, ex, EXAM_KEY, FINAL_PFX, 'final',
        `<button class="btn" onclick="resetExamState('${EXAM_KEY}','final')">Làm lại</button>`);
    } else {
      finalBlock.innerHTML = startCardHtml('final', ex, hasExamAnswers('final'));
    }
  } else {
    finalBlock.innerHTML = dataLoadErrorHtml('đề thi');
  }
  const mockBlock = document.getElementById('mock-block');
  if (mock && mock.exam) {
    if (examStartedAt('mock')) {
      renderExamBlock(mockBlock, mock.exam, MOCK_KEY, MOCK_PFX, 'mock',
        `<button class="btn" onclick="retryMock()">Làm lại</button>
         <button class="btn" onclick="generateMock(true)">Làm đề khác</button>`);
    } else {
      mockBlock.innerHTML = startCardHtml('mock', mock.exam, hasExamAnswers('mock'));
    }
  } else {
    mockBlock.innerHTML = `
      <p class="lead">Chưa có đề luyện nào. Bấm nút dưới để tạo đề mới (trộn từ cả 12 topic + bài tập trong giáo trình).</p>
      <button class="btn primary" onclick="generateMock(false)">Tạo đề mới</button>`;
  }
  const timeoutType = localStorage.getItem(TIMEOUT_NOTICE_KEY);
  if (timeoutType) {
    localStorage.removeItem(TIMEOUT_NOTICE_KEY);
    const tNote = document.getElementById('timer-note');
    if (tNote) tNote.innerHTML = `<div class="notice">Đề ${timeoutType === 'mock' ? 'luyện tổng hợp' : 'Final Test EIT'} đã hết 60 phút nên tự động nộp và lưu vào lịch sử.</div>`;
  }
  tickTimers();
}

function hasExamAnswers(type) {
  const st = examState(type === 'mock' ? MOCK_KEY : EXAM_KEY);
  return Object.keys(st.answers || {}).length > 0;
}
function startCardHtml(type, examObj, hasAnswers) {
  return `<div class="start-card">
    <div class="big">⏱</div>
    <h3>${esc(examObj.title)} — 60 phút</h3>
    <p class="lead">Bấm “Bắt đầu làm bài” để bắt đầu tính giờ. Hết 60 phút bài sẽ tự động nộp và lưu vào lịch sử. Tắt trang hay tải lại cũng không reset giờ.</p>
    ${hasAnswers ? '<p class="hint">Bạn đang có bài làm dở — bấm bắt đầu để tiếp tục tính giờ.</p>' : ''}
    <button class="btn primary" onclick="startExam('${type}')">Bắt đầu làm bài</button>
    ${type === 'mock' ? `<button class="btn" onclick="generateMock(true)">Tạo đề khác</button>` : ''}
  </div>`;
}

/* ---------------- 60-minute exam timer + fullscreen ---------------- */
/* startedAt is read FRESH from localStorage (not from the loadJSON cache):
   it is time-sensitive — the value that matters is the one on disk when the
   tick runs, e.g. after the page was closed and reopened, or another tab
   touched the state. One tiny parse per timer tick is negligible. */
function examStartedAt(type) {
  const key = type === 'mock' ? MOCK_KEY : EXAM_KEY;
  try { const s = JSON.parse(localStorage.getItem(key)) || {}; return s.startedAt || null; }
  catch { return null; }
}
function examRemainingMs(type) {
  const s = examStartedAt(type);
  if (!s) return null;
  return EXAM_LIMIT_MS - (Date.now() - s);
}
function fmtMMSS(ms) {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
}
let timerWarned = {}; // `${type}:10` | `${type}:5` — warned once per attempt
function startExam(type) {
  const stateKey = type === 'mock' ? MOCK_KEY : EXAM_KEY;
  const st = examState(stateKey);
  st.startedAt = Date.now();
  saveExamState(stateKey, st);
  timerWarned = {};
  renderExam();
}
function showTimerNote(type, msg) {
  const note = document.getElementById('timer-note');
  if (note) note.innerHTML = `<div class="notice">${esc(msg)}</div>`;
}
function tickTimers() {
  document.querySelectorAll('[data-timer-for]').forEach(el => {
    const type = el.dataset.timerFor;
    const rem = examRemainingMs(type);
    if (rem === null) return;
    const b = el.querySelector('b');
    if (b) b.textContent = fmtMMSS(rem);
    el.classList.toggle('warn', rem <= 10 * 60 * 1000 && rem > 5 * 60 * 1000);
    el.classList.toggle('danger', rem <= 5 * 60 * 1000);
    if (rem <= 10 * 60 * 1000 && !timerWarned[type + ':10']) {
      timerWarned[type + ':10'] = true;
      showTimerNote(type, 'Còn 10 phút! Nhanh chóng hoàn thành và nộp bài nhé.');
    }
    if (rem <= 5 * 60 * 1000 && !timerWarned[type + ':5']) {
      timerWarned[type + ':5'] = true;
      showTimerNote(type, 'Còn 5 phút! Sắp hết giờ — nộp bài ngay khi xong.');
    }
    if (rem <= 0) autoSubmitExam(type);
  });
}
function autoSubmitExam(type) {
  if (!examStartedAt(type)) return; // already submitted / never started
  submitExam(type, { timedOut: true });
}
function toggleFullscreen() {
  if (document.fullscreenElement) { document.exitFullscreen(); return; }
  const el = document.getElementById('app');
  if (el && el.requestFullscreen) el.requestFullscreen();
}

/* ---------------- Attempt history ---------------- */
function submitExam(type, opts) {
  opts = opts || {};
  const stateKey = type === 'mock' ? MOCK_KEY : EXAM_KEY;
  const examObj = type === 'mock' ? (loadJSON(MOCK_KEY).exam || null) : DATA.exam;
  if (!examObj) return;
  const pfx = type === 'mock' ? MOCK_PFX : FINAL_PFX;
  const container = document.querySelector(`[data-exam-type="${type}"]`);
  const st = container ? syncTextareasFromDOM(container, stateKey) : examState(stateKey);
  const sc = scoreExam(examObj, st, pfx);
  if (!opts.timedOut && !sc.attempted) {
    alert('Bạn chưa làm câu nào — hãy làm ít nhất một câu rồi nộp bài.');
    return;
  }
  const attempt = {
    id: String(Date.now()),
    date: new Date().toISOString(),
    type,
    title: examObj.title,
    earned: Math.round(sc.earned * 10) / 10,
    total: Math.round(sc.total * 10) / 10,
    correct: sc.correct,
    totalQ: sc.totalQ,
    attempted: sc.attempted,
    timedOut: !!opts.timedOut,
    details: sc.details,
  };
  const hist = loadJSON(HISTORY_KEY);
  const arr = Array.isArray(hist) ? hist : [];
  arr.unshift(attempt);
  saveJSON(HISTORY_KEY, arr.slice(0, 50));
  // Fresh state for the next attempt (timer cleared).
  if (type === 'mock') saveJSON(MOCK_KEY, { exam: examObj, answers: {}, marks: {}, ai: {}, checked: {} });
  else saveJSON(EXAM_KEY, { answers: {}, marks: {}, ai: {}, checked: {} });
  if (opts.timedOut) {
    localStorage.setItem(TIMEOUT_NOTICE_KEY, type);
    if ((location.hash || '').indexOf('#exam') === 0) location.hash = '#history/' + attempt.id;
    return;
  }
  location.hash = '#history/' + attempt.id;
}

function renderHistory() {
  setCrumbs([{ label: 'Trang chủ', hash: '' }, { label: 'Lịch sử làm bài', hash: 'history' }]);
  const hist = loadJSON(HISTORY_KEY);
  const arr = Array.isArray(hist) ? hist : [];
  if (!arr.length) {
    app.innerHTML = `<h2>Lịch sử làm bài</h2><p class="empty">Chưa có lần nộp bài nào. Làm xong một đề rồi bấm “Nộp bài &amp; lưu lịch sử” nhé.</p>`;
    return;
  }
  const rows = arr.map(a => `
    <div class="card history-row" onclick="location.hash='#history/${a.id}'">
      <h3>${esc(a.type === 'mock' ? 'Đề luyện tổng hợp' : 'Final Test EIT')}${a.timedOut ? ' ⏱ Hết giờ' : ''}</h3>
      <p>${fmtDate(a.date)}</p>
      <div class="meta">Điểm: <b>${fmtNum(a.earned)}/${fmtNum(a.total)}</b> · Đúng ${fmtNum(a.correct)}/${a.totalQ} câu · Bấm để xem lại</div>
    </div>`).join('');
  app.innerHTML = `<h2>Lịch sử làm bài</h2><p class="lead">Bấm vào một lần nộp để xem lại từng câu hỏi, câu trả lời của bạn và đáp án mẫu.</p><div class="grid">${rows}</div>`;
}

function renderHistoryDetail(id) {
  setCrumbs([
    { label: 'Trang chủ', hash: '' },
    { label: 'Lịch sử làm bài', hash: 'history' },
    { label: 'Xem lại bài', hash: 'history/' + id },
  ]);
  const hist = loadJSON(HISTORY_KEY);
  const arr = Array.isArray(hist) ? hist : [];
  const a = arr.find(x => x.id === id);
  if (!a) { app.innerHTML = '<p class="empty">Không tìm thấy lần nộp này.</p>'; return; }
  const badge = r => r === 'right' ? '<span class="badge ok">Đúng ✓</span>'
    : r === 'partial' ? '<span class="badge partial">Đúng một phần</span>'
    : r === 'wrong' ? '<span class="badge no">Sai ✗</span>'
    : '<span class="badge">Chưa làm</span>';
  const items = a.details.map((d, i) => `
    <div class="exam-item">
      <div class="tag">${esc(d.section)}</div>
      <div class="q">${i + 1}. ${esc(d.q)}</div>
      <div><b>Câu trả lời của bạn:</b> ${d.user ? esc(d.user).replace(/\n/g, '<br>') : '<span class="hint">(trống)</span>'}</div>
      <div style="margin-top:6px"><b>Đáp án mẫu:</b> ${esc(d.model).replace(/\n/g, '<br>')}</div>
      <div style="margin-top:8px">${badge(d.result)} <span class="hint">${fmtNum(d.points)} điểm</span></div>
    </div>`).join('');
  app.innerHTML = `
    <h2>${esc(a.type === 'mock' ? 'Đề luyện tổng hợp' : 'Final Test EIT')}${a.timedOut ? ' ⏱ Hết giờ — tự động nộp' : ''}</h2>
    <p class="lead">${fmtDate(a.date)} · Điểm: <b>${fmtNum(a.earned)}/${fmtNum(a.total)}</b> · Đúng ${fmtNum(a.correct)}/${a.totalQ} câu</p>
    <p><a href="#history">← Về lịch sử làm bài</a></p>
    ${items}`;
}

/* ---------------- Gemini AI grading + chatbot ---------------- */
function getGeminiKey() {
  if (typeof window !== 'undefined' && window.GEMINI_API_KEY) return window.GEMINI_API_KEY;
  return localStorage.getItem(GEMINI_KEY) || '';
}
// Where the active key comes from: 'file' (config.local.js, pre-loaded) or 'browser' (typed + saved) or ''.
function geminiKeySource() {
  if (typeof window !== 'undefined' && window.GEMINI_API_KEY) return 'file';
  if (localStorage.getItem(GEMINI_KEY)) return 'browser';
  return '';
}
// Masked display only — never show the full key in the UI.
function maskGeminiKey(k) {
  k = String(k || '');
  if (k.length <= 8) return '••••••••';
  return k.slice(0, 4) + '••••••••' + k.slice(-4);
}
function updateGeminiSettingsUI(msg) {
  const status = document.getElementById('gemini-status');
  if (status) status.textContent = msg;
  const summary = document.querySelector('.settings-box summary');
  if (summary) summary.textContent = '⚙️ Cài đặt chấm AI (Gemini) ' + (getGeminiKey() ? '· đã có key ✓' : '· chưa có key');
}
function saveGeminiKey() {
  const inp = document.getElementById('gemini-key-input');
  const v = (inp && inp.value || '').trim();
  if (!v) { updateGeminiSettingsUI('Bạn chưa nhập key.'); return; }
  localStorage.setItem(GEMINI_KEY, v);
  // Hide the input row now that a key is saved — no empty input left behind.
  const row = inp && inp.closest('.settings-row');
  if (row) row.style.display = 'none';
  updateGeminiSettingsUI('Đã lưu key Gemini (' + maskGeminiKey(v) + ') — chấm AI đang bật.');
}
function clearGeminiKey() {
  if (geminiKeySource() === 'file') {
    updateGeminiSettingsUI('Key đang nạp từ file config.local.js trên máy này — xóa file đó để gỡ key.');
    return;
  }
  localStorage.removeItem(GEMINI_KEY);
  updateGeminiSettingsUI('Đã xóa key. Các câu mở dùng tự chấm Đúng/Sai.');
}

async function geminiCall(prompt) {
  const key = getGeminiKey();
  if (!key) throw new Error('no-key');
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=' + encodeURIComponent(key);
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
  });
  if (!r.ok) throw new Error('api-' + r.status);
  const j = await r.json();
  const text = (j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts || [])
    .map(p => p.text || '').join('');
  if (!text) throw new Error('empty-response');
  return text;
}
function aiUnavailableNote(err) {
  const note = document.getElementById('ai-note');
  const msg = err && err.message === 'no-key'
    ? 'Chưa có API key Gemini — chấm AI chưa bật. Các câu mở vẫn chấm được bằng tự chấm Đúng/Sai ở từng câu (xem phần Cài đặt chấm AI ở trên để nhập key).'
    : 'Không gọi được Gemini lúc này (' + (err ? esc(err.message) : 'lỗi mạng') + ') — các câu mở vẫn chấm được bằng tự chấm Đúng/Sai ở từng câu.';
  if (note) note.innerHTML = `<div class="notice">${msg}</div>`;
}

/* Shared batched AI grader: ONE Gemini call for all open items (exam or grammar).
   Returns { key: { verdict, feedback } }. Throws on missing key / API error. */
async function gradeOpenItems(items) {
  const prompt = 'You are an English teacher grading a Vietnamese university student\'s ESP (English for Specific Purposes — IT) exam. '
    + 'Grade each answer SEMANTICALLY (meaning matters, not exact wording). Be lenient with minor spelling/grammar slips if the meaning is right. '
    + 'Return ONLY a JSON array, no other text: [{"key":"...","verdict":"correct|partial|wrong","feedback":"..."}]. '
    + 'verdict: "correct" if the answer matches the model answer in meaning, "partial" if it is partly right or missing a key point, "wrong" if it is wrong or off-topic. '
    + 'feedback: 1-2 short sentences in Vietnamese explaining why. Items:\n' + JSON.stringify(items, null, 1);
  const raw = await geminiCall(prompt);
  const m = raw.match(/\[[\s\S]*\]/);
  if (!m) throw new Error('bad-response');
  const results = JSON.parse(m[0]);
  const out = {};
  results.forEach(r => {
    if (!r || !r.key) return;
    out[r.key] = { verdict: ['correct', 'partial', 'wrong'].includes(r.verdict) ? r.verdict : 'wrong', feedback: String(r.feedback || '') };
  });
  return out;
}

async function gradeExamAI(type) {
  const stateKey = type === 'mock' ? MOCK_KEY : EXAM_KEY;
  const examObj = type === 'mock' ? (loadJSON(MOCK_KEY).exam || null) : DATA.exam;
  if (!examObj) return;
  if (!getGeminiKey()) { aiUnavailableNote(new Error('no-key')); return; }
  const pfx = type === 'mock' ? MOCK_PFX : FINAL_PFX;
  const container = document.querySelector(`[data-exam-type="${type}"]`);
  const st = container ? syncTextareasFromDOM(container, stateKey) : examState(stateKey);
  const details = questionDetails(examObj, st, pfx)
    .filter(d => d.kind !== 'blank' && d.user && d.user.trim());
  if (!details.length) {
    const note = document.getElementById('ai-note');
    if (note) note.innerHTML = '<div class="notice">Bạn chưa viết đáp án cho câu mở nào — hãy viết vài câu rồi bấm “Chấm bằng AI”.</div>';
    return;
  }
  const btns = container ? container.querySelectorAll('button') : [];
  btns.forEach(b => { b.disabled = true; });
  const note = document.getElementById('ai-note');
  if (note) note.innerHTML = '<div class="notice">Đang chấm bằng AI, chờ một chút…</div>';
  const items = details.map(d => ({ key: d.key, section: d.section, question: d.q, model: d.model, answer: d.user }));
  try {
    const graded = await gradeOpenItems(items);
    Object.assign(st.ai, graded);
    saveExamState(stateKey, st);
    if (note) note.innerHTML = '';
    refreshAiBoxes(type, st);
    refreshScorePanel(type);
  } catch (err) {
    aiUnavailableNote(err); // no full re-render: the note stays visible
  } finally {
    btns.forEach(b => { b.disabled = false; });
  }
}

function appendChatMsg(role, text) {
  const thread = document.getElementById('chat-thread');
  if (!thread) return;
  const empty = thread.querySelector('.hint');
  if (empty) empty.remove();
  const div = document.createElement('div');
  div.className = 'chat-msg ' + role;
  div.innerHTML = `<b>${role === 'user' ? 'Bạn' : 'Gemini'}:</b> ${esc(text)}`;
  thread.appendChild(div);
  thread.scrollTop = thread.scrollHeight;
}

async function askChat() {
  const inp = document.getElementById('chat-q');
  const q = (inp && inp.value || '').trim();
  if (!q) return;
  chatThread.push({ role: 'user', text: q });
  if (inp) inp.value = '';
  appendChatMsg('user', q);
  const status = document.getElementById('chat-status');
  if (!getGeminiKey()) {
    if (status) status.textContent = 'Chưa có API key Gemini — nhập key ở phần Cài đặt chấm AI phía trên để dùng chatbot.';
    return;
  }
  if (status) status.textContent = 'Gemini đang trả lời…';
  // Context: questions + model answers of both exams (truncated)
  function examContext(examObj, label) {
    if (!examObj) return '';
    const lines = [label + ': ' + examObj.title];
    examObj.sections.forEach(sec => {
      if (sec.kind === 'explain') sec.items.forEach(it => lines.push(`- ${it.term}: ${it.model}`));
      else if (sec.kind === 'reading') sec.items.forEach(it => lines.push(`- ${it.q} => ${it.model}`));
      else if (sec.kind === 'grammar') {
        sec.enabling.forEach(it => lines.push(`- ${it.item}: ${it.model}`));
      } else if (sec.kind === 'qa') sec.items.forEach(it => lines.push(`- ${it.q}: Q: ${it.model_q} A: ${it.model_a}`));
    });
    return lines.join('\n');
  }
  const mock = loadJSON(MOCK_KEY);
  let ctx = examContext(DATA.exam, 'Final Test EIT');
  if (mock && mock.exam) ctx += '\n' + examContext(mock.exam, 'Đề luyện tổng hợp');
  if (ctx.length > 6000) ctx = ctx.slice(0, 6000);
  const prompt = 'You are a friendly English tutor helping a Vietnamese university student review her ESP (English for IT) exam. '
    + 'Answer in Vietnamese, briefly and clearly, using ONLY the exam questions and model answers below as the source of truth. '
    + 'If the question is not covered by the exam material, say so instead of guessing.\n\nEXAM MATERIAL:\n' + ctx
    + '\n\nSTUDENT QUESTION: ' + q;
  try {
    const ans = await geminiCall(prompt);
    chatThread.push({ role: 'ai', text: ans.trim() });
    appendChatMsg('ai', ans.trim());
  } catch (err) {
    const t = 'Xin lỗi, lúc này không gọi được Gemini (' + err.message + '). Bạn thử lại sau, hoặc xem đáp án mẫu ở từng câu nhé.';
    chatThread.push({ role: 'ai', text: t });
    appendChatMsg('ai', t);
  }
  if (status) status.textContent = '';
}

init();
