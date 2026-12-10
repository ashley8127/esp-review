/* ESP review web app — vanilla JS SPA, no build step.
   Features: 12-topic class (flashcards + exercises), Final Test EIT,
   mixed Final-Test-form mock exams, attempt history, Gemini AI grading + chatbot. */
const app = document.getElementById('app');
const crumbs = document.getElementById('crumbs');

let DATA = { vocab: null, gloss: null, exercises: null, exam: null, pool: null };

const LEARNED_KEY = 'esp-learned';   // { "Topic01::term": true }
const EXAM_KEY = 'esp-exam';         // final test state
const MOCK_KEY = 'esp-mock';         // { exam, answers, marks, ai, checked }
const HISTORY_KEY = 'esp-history';   // [attempts]
const THEME_KEY = 'esp-theme';       // 'light' | 'dark'
const GEMINI_KEY = 'esp-gemini-key'; // Gemini API key, browser only

const FINAL_PFX = { explain: 'q1', reading: 'q2', blank: 'q3b', enabling: 'q3e', qa: 'q4' };
const MOCK_PFX = { explain: 'm1', reading: 'm2', blank: 'm3b', enabling: 'm3e', qa: 'm4' };

let chatThread = []; // [{role:'user'|'ai', text}] — in-memory only
let deck = null;     // flashcard deck state for the current topic

function loadJSON(key) {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
}
function saveJSON(key, obj) { localStorage.setItem(key, JSON.stringify(obj)); }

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
  const [vocab, gloss, exercises, exam, pool] = await Promise.all([
    fetchJSON('data/vocab.json'),
    fetchJSON('data/vi-gloss.json'),
    fetchJSON('data/topic-exercises.json'),
    fetchJSON('data/exam.json'),
    fetchJSON('data/mock-pool.json'),
  ]);
  DATA = { vocab, gloss, exercises, exam, pool };
  applyTheme();
  const toggle = document.getElementById('theme-toggle');
  if (toggle) toggle.addEventListener('click', toggleTheme);
  route();
  window.addEventListener('hashchange', route);
}

function setCrumbs(parts) {
  crumbs.innerHTML = parts.map((p, i) =>
    i < parts.length - 1
      ? `<a href="#${p.hash}">${esc(p.label)}</a> &rsaquo; `
      : `<span>${esc(p.label)}</span>`).join('');
}

function route() {
  const hash = location.hash.replace(/^#/, '');
  const [page, arg] = hash.split('/');
  if (page === 'class') return renderClass();
  if (page === 'topic' && arg) return renderLesson(parseInt(arg, 10));
  if (page === 'exam') return renderExam();
  if (page === 'history' && arg) return renderHistoryDetail(arg);
  if (page === 'history') return renderHistory();
  return renderHome();
}

/* ---------------- Home ---------------- */
function renderHome() {
  setCrumbs([{ label: 'Trang chủ', hash: '' }]);
  const totalTerms = DATA.vocab ? DATA.vocab.topics.reduce((n, t) => n + t.terms.length, 0) : 0;
  const learned = Object.keys(loadJSON(LEARNED_KEY)).length;
  const attempts = loadJSON(HISTORY_KEY);
  const nAttempts = Array.isArray(attempts) ? attempts.length : 0;
  app.innerHTML = `
    <h2>Chọn lớp học</h2>
    <p class="lead">Ôn tập Tiếng Anh chuyên ngành theo giáo trình — học từ vựng bằng flashcard, làm bài tập từng topic, rồi làm đề thi thử.</p>
    <div class="grid home-grid">
      <div class="card" onclick="location.hash='#class'">
        <div class="big">📚</div>
        <h3>Lớp học — 12 Topic</h3>
        <p>Mỗi topic là một bài học: học từ vựng bằng flashcard (nghĩa tiếng Việt, giải nghĩa tiếng Anh, ví dụ), sau đó làm bài tập trong giáo trình.</p>
        <div class="meta">${DATA.vocab ? `12 topic · ${totalTerms} từ vựng` : 'Đang tải dữ liệu…'} · Đã thuộc ${learned} từ</div>
      </div>
      <div class="card" onclick="location.hash='#exam'">
        <div class="big">📝</div>
        <h3>Lớp ôn thi — Final Test EIT</h3>
        <p>Làm thẳng trên web theo đúng form đề Final Test: từ vựng, đọc hiểu, ngữ pháp, speaking &amp; writing. Có đáp án, tự chấm và chấm bằng AI.</p>
        <div class="meta">${DATA.exam ? `${DATA.exam.title} · ${DATA.exam.total_points} điểm` : 'Đang tải dữ liệu…'} · Có thêm đề luyện tổng hợp</div>
      </div>
      <div class="card" onclick="location.hash='#history'">
        <div class="big">🕘</div>
        <h3>Lịch sử làm bài</h3>
        <p>Xem lại các lần đã nộp bài: điểm số, từng câu hỏi và câu trả lời của bạn kèm đáp án mẫu.</p>
        <div class="meta">${nAttempts ? `${nAttempts} lần đã nộp` : 'Chưa có lần nộp nào'}</div>
      </div>
    </div>`;
}

/* ---------------- Class: topic grid ---------------- */
function learnedCount(topic) {
  const learned = loadJSON(LEARNED_KEY);
  return topic.terms.filter(t => learned[topic.key + '::' + t.term]).length;
}

function renderClass() {
  setCrumbs([{ label: 'Trang chủ', hash: '' }, { label: 'Lớp học — 12 Topic', hash: 'class' }]);
  if (!DATA.vocab) { app.innerHTML = '<p class="empty">Không tải được dữ liệu từ vựng.</p>'; return; }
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
  if (which === 'vocab') renderVocabTab(); else renderExerciseTab();
}

function glossFor(topicKey, term) {
  return DATA.gloss && DATA.gloss[topicKey] ? (DATA.gloss[topicKey][term] || '') : '';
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
  body.innerHTML = `
    <div class="toolbar">
      <button class="btn ${lessonFilter === 'all' ? 'active' : ''}" onclick="setFilter('all')">Tất cả (${topic.terms.length})</button>
      <button class="btn ${lessonFilter === 'unlearned' ? 'active' : ''}" onclick="setFilter('unlearned')">Chưa thuộc (${unlearnedCount})</button>
      <span class="spacer"></span>
      <span class="hint">Bấm vào thẻ để lật.</span>
    </div>
    <div class="deck">
      <div class="flashcard${deck.flipped ? ' flipped' : ''}${isLearned ? ' learned' : ''}" onclick="flipCard()">
        <div class="face front">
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
function deckPrev() {
  if (!deck || !deck.order.length) return;
  deck.idx = (deck.idx - 1 + deck.order.length) % deck.order.length;
  deck.flipped = false;
  renderVocabTab();
}
function deckNext() {
  if (!deck || !deck.order.length) return;
  deck.idx = (deck.idx + 1) % deck.order.length;
  deck.flipped = false;
  renderVocabTab();
}
function deckShuffle() {
  if (!deck || !deck.order.length) return;
  const cur = deck.order[deck.idx];
  deck.order = shuffle(deck.order);
  deck.idx = deck.order.indexOf(cur);
  deck.flipped = false;
  deck.shuffled = true;
  renderVocabTab();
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
function renderExerciseTab() {
  const body = document.getElementById('lesson-body');
  const id = parseInt(location.hash.split('/')[1], 10);
  const entry = DATA.exercises ? DATA.exercises[String(id)] : null;
  if (!entry || !entry.exercises || !entry.exercises.length) {
    body.innerHTML = '<p class="empty">Chưa có bài tập cho topic này trong giáo trình trích xuất được.</p>';
    return;
  }
  body.innerHTML = entry.exercises.map((ex, i) => {
    if (ex.options && ex.options.length) {
      const opts = ex.options.map((o, j) =>
        `<button class="option" onclick="answerMCQ(this, ${JSON.stringify(ex.answer ?? '')}, ${j})">${esc(o)}</button>`).join('');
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

function answerMCQ(btn, correctAnswer, idx) {
  const box = btn.closest('.exercise');
  const opts = box.querySelectorAll('.option');
  const fb = box.querySelector('.feedback');
  const chosen = btn.textContent.trim();
  const norm = s => String(s).trim().toLowerCase().replace(/^([a-d])[\.\)]\s*/, '$1');
  const isRight = correctAnswer
    ? (norm(chosen) === norm(correctAnswer) || norm(chosen).startsWith(norm(correctAnswer)) || norm(correctAnswer).startsWith(norm(chosen)))
    : false;
  opts.forEach(o => { o.disabled = true; });
  if (correctAnswer) {
    opts.forEach(o => { if (norm(o.textContent) === norm(correctAnswer) || norm(o.textContent).startsWith(norm(correctAnswer))) o.classList.add('correct'); });
    if (isRight) { btn.classList.add('correct'); fb.textContent = 'Đúng rồi ✓'; fb.className = 'feedback ok'; }
    else { btn.classList.add('wrong'); fb.textContent = 'Chưa đúng. Đáp án đúng: ' + correctAnswer; fb.className = 'feedback no'; }
  } else {
    btn.classList.add('correct');
    fb.textContent = 'Đã ghi nhận lựa chọn của bạn.';
    fb.className = 'feedback ok';
  }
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
          q: `Chỗ trống ${i + 1} (điền từ)`, user: val,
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
  let earned = 0, total = 0, correct = 0, answered = 0;
  details.forEach(d => {
    total += d.points;
    if (d.result === 'right') { earned += d.points; correct++; answered++; }
    else if (d.result === 'partial') { earned += d.points / 2; correct += 0.5; answered++; }
    else if (d.result === 'wrong') { answered++; }
  });
  return { earned, total, correct, totalQ: details.length, answered, details };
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
function setMark(key, val, type) {
  const k = type === 'mock' ? MOCK_KEY : EXAM_KEY;
  const st = examState(k);
  st.marks[key] = val;
  saveExamState(k, st);
  renderExam();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function revealModel(btn) {
  const box = btn.parentElement.querySelector('.model');
  if (box) box.classList.toggle('show');
  btn.textContent = box && box.classList.contains('show') ? 'Ẩn đáp án mẫu' : 'Xem đáp án mẫu';
}
function bindTextareas(host, stateKey) {
  host.querySelectorAll('textarea[data-key]').forEach(ta => {
    ta.addEventListener('input', () => {
      const st = examState(stateKey);
      st.answers[ta.dataset.key] = ta.value;
      saveExamState(stateKey, st);
    });
  });
}

function renderExplainSection(host, sec, st, ctx) {
  sec.items.forEach((it, i) => {
    const key = `${ctx.pfx.explain}-${i}`;
    const div = document.createElement('div');
    div.className = 'exam-item';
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
    inp.addEventListener('input', () => {
      const st2 = examState(ctx.stateKey);
      st2.answers[`${ctx.pfx.blank}-${inp.dataset.blank}`] = inp.value;
      saveExamState(ctx.stateKey, st2);
    });
  });
  const h = document.createElement('h3');
  h.textContent = '2. Describe the function of these features (dùng động từ enable / allow / let … nếu phù hợp).';
  host.appendChild(h);
  sec.enabling.forEach((it, i) => {
    const key = `${ctx.pfx.enabling}-${i}`;
    const d = document.createElement('div');
    d.className = 'exam-item';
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
  renderExam();
  window.scrollTo({ top: 0, behavior: 'smooth' });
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
      <div class="stat"><b>${fmtNum(sc.earned)}/${fmtNum(sc.total)}</b><span>Điểm (ngữ pháp tự động + tự chấm / AI)</span></div>
      <div class="stat"><b>${fmtNum(sc.correct)}/${sc.totalQ}</b><span>Câu đúng / tổng số câu</span></div>
      <div class="stat"><b>${sc.answered}/${sc.totalQ}</b><span>Đã làm</span></div>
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
function generateMock(confirmFirst) {
  const cur = loadJSON(MOCK_KEY);
  if (confirmFirst && cur.exam && Object.keys(cur.answers || {}).length && !confirm('Tạo đề mới sẽ xóa bài làm của đề hiện tại. Tiếp tục?')) return;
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
  saveJSON(MOCK_KEY, { exam: cur.exam, answers: {}, marks: {}, ai: {}, checked: {} });
  renderExam();
}
function resetExamState(stateKey, type) {
  if (!confirm('Xóa hết bài làm và tự chấm của đề thi này?')) return;
  if (type === 'mock') {
    const cur = loadJSON(MOCK_KEY);
    saveJSON(MOCK_KEY, { exam: cur.exam || null, answers: {}, marks: {}, ai: {}, checked: {} });
  } else {
    saveJSON(EXAM_KEY, { answers: {}, marks: {}, ai: {}, checked: {} });
  }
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
    <p class="lead">Làm thẳng trên web theo đúng form đề Final Test. Ngữ pháp điền từ được chấm tự động; các câu mở có thể chấm bằng AI (Gemini) hoặc tự chấm Đúng/Sai.</p>
    <details class="settings-box">
      <summary>⚙️ Cài đặt chấm AI (Gemini) ${keySet ? '· đã có key ✓' : '· chưa có key'}</summary>
      <p class="lead">Nhập API key Gemini để bật chấm AI và chatbot. Key chỉ lưu trong trình duyệt của bạn, không gửi đi đâu khác và không lưu vào repo.</p>
      <div class="settings-row">
        <input type="password" id="gemini-key-input" placeholder="Dán API key Gemini (AIza…)" value="">
        <button class="btn primary" onclick="saveGeminiKey()">Lưu key</button>
        <button class="btn" onclick="clearGeminiKey()">Xóa key</button>
      </div>
      <div id="gemini-status" class="hint">${keySet ? 'Đã có key Gemini — chấm AI đang bật.' : 'Chưa có key: các câu mở dùng tự chấm Đúng/Sai.'}</div>
      <p class="hint">Hoặc tạo file <code>config.local.js</code> cạnh <code>index.html</code> với nội dung <code>window.GEMINI_API_KEY = 'KEY_CUA_BAN';</code> (file này đã có trong .gitignore nên không bao giờ bị commit).</p>
    </details>
    <div id="ai-note"></div>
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
    renderExamBlock(finalBlock, ex, EXAM_KEY, FINAL_PFX, 'final',
      `<button class="btn" onclick="resetExamState('${EXAM_KEY}','final')">Làm lại</button>`);
  } else {
    finalBlock.innerHTML = '<p class="empty">Không tải được đề thi.</p>';
  }
  const mockBlock = document.getElementById('mock-block');
  if (mock && mock.exam) {
    renderExamBlock(mockBlock, mock.exam, MOCK_KEY, MOCK_PFX, 'mock',
      `<button class="btn" onclick="retryMock()">Làm lại</button>
       <button class="btn" onclick="generateMock(true)">Làm đề khác</button>`);
  } else {
    mockBlock.innerHTML = `
      <p class="lead">Chưa có đề luyện nào. Bấm nút dưới để tạo đề mới (trộn từ cả 12 topic + bài tập trong giáo trình).</p>
      <button class="btn primary" onclick="generateMock(false)">Tạo đề mới</button>`;
  }
}

/* ---------------- Attempt history ---------------- */
function submitExam(type) {
  const stateKey = type === 'mock' ? MOCK_KEY : EXAM_KEY;
  const examObj = type === 'mock' ? (loadJSON(MOCK_KEY).exam || null) : DATA.exam;
  if (!examObj) return;
  const pfx = type === 'mock' ? MOCK_PFX : FINAL_PFX;
  const st = examState(stateKey);
  const sc = scoreExam(examObj, st, pfx);
  if (!sc.answered) {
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
    details: sc.details,
  };
  const hist = loadJSON(HISTORY_KEY);
  const arr = Array.isArray(hist) ? hist : [];
  arr.unshift(attempt);
  saveJSON(HISTORY_KEY, arr.slice(0, 50));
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
      <h3>${esc(a.type === 'mock' ? 'Đề luyện tổng hợp' : 'Final Test EIT')}</h3>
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
    <h2>${esc(a.type === 'mock' ? 'Đề luyện tổng hợp' : 'Final Test EIT')}</h2>
    <p class="lead">${fmtDate(a.date)} · Điểm: <b>${fmtNum(a.earned)}/${fmtNum(a.total)}</b> · Đúng ${fmtNum(a.correct)}/${a.totalQ} câu</p>
    <p><a href="#history">← Về lịch sử làm bài</a></p>
    ${items}`;
}

/* ---------------- Gemini AI grading + chatbot ---------------- */
function getGeminiKey() {
  if (typeof window !== 'undefined' && window.GEMINI_API_KEY) return window.GEMINI_API_KEY;
  return localStorage.getItem(GEMINI_KEY) || '';
}
function saveGeminiKey() {
  const inp = document.getElementById('gemini-key-input');
  const v = (inp && inp.value || '').trim();
  const status = document.getElementById('gemini-status');
  if (!v) { if (status) status.textContent = 'Bạn chưa nhập key.'; return; }
  localStorage.setItem(GEMINI_KEY, v);
  if (inp) inp.value = '';
  if (status) status.textContent = 'Đã lưu key Gemini — chấm AI đang bật.';
  renderExam();
}
function clearGeminiKey() {
  localStorage.removeItem(GEMINI_KEY);
  const status = document.getElementById('gemini-status');
  if (status) status.textContent = 'Đã xóa key. Các câu mở dùng tự chấm Đúng/Sai.';
  renderExam();
}

async function geminiCall(prompt) {
  const key = getGeminiKey();
  if (!key) throw new Error('no-key');
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=' + encodeURIComponent(key);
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

async function gradeExamAI(type) {
  const stateKey = type === 'mock' ? MOCK_KEY : EXAM_KEY;
  const examObj = type === 'mock' ? (loadJSON(MOCK_KEY).exam || null) : DATA.exam;
  if (!examObj) return;
  if (!getGeminiKey()) { aiUnavailableNote(new Error('no-key')); return; }
  const pfx = type === 'mock' ? MOCK_PFX : FINAL_PFX;
  const st = examState(stateKey);
  const details = questionDetails(examObj, st, pfx)
    .filter(d => d.kind !== 'blank' && d.user && d.user.trim());
  if (!details.length) {
    const note = document.getElementById('ai-note');
    if (note) note.innerHTML = '<div class="notice">Bạn chưa viết đáp án cho câu mở nào — hãy viết vài câu rồi bấm “Chấm bằng AI”.</div>';
    return;
  }
  const btns = document.querySelectorAll(`[data-exam-type="${type}"] button`);
  btns.forEach(b => { b.disabled = true; });
  const note = document.getElementById('ai-note');
  if (note) note.innerHTML = '<div class="notice">Đang chấm bằng AI, chờ một chút…</div>';
  const items = details.map(d => ({ key: d.key, section: d.section, question: d.q, model: d.model, answer: d.user }));
  const prompt = 'You are an English teacher grading a Vietnamese university student\'s ESP (English for Specific Purposes — IT) exam. '
    + 'Grade each answer SEMANTICALLY (meaning matters, not exact wording). Be lenient with minor spelling/grammar slips if the meaning is right. '
    + 'Return ONLY a JSON array, no other text: [{"key":"...","verdict":"correct|partial|wrong","feedback":"..."}]. '
    + 'verdict: "correct" if the answer matches the model answer in meaning, "partial" if it is partly right or missing a key point, "wrong" if it is wrong or off-topic. '
    + 'feedback: 1-2 short sentences in Vietnamese explaining why. Items:\n' + JSON.stringify(items, null, 1);
  try {
    const raw = await geminiCall(prompt);
    const m = raw.match(/\[[\s\S]*\]/);
    if (!m) throw new Error('bad-response');
    const results = JSON.parse(m[0]);
    results.forEach(r => {
      if (!r || !r.key) return;
      st.ai[r.key] = { verdict: ['correct', 'partial', 'wrong'].includes(r.verdict) ? r.verdict : 'wrong', feedback: String(r.feedback || '') };
    });
    saveExamState(stateKey, st);
    renderExam();
  } catch (err) {
    aiUnavailableNote(err);
    renderExam();
  }
}

async function askChat() {
  const inp = document.getElementById('chat-q');
  const q = (inp && inp.value || '').trim();
  if (!q) return;
  chatThread.push({ role: 'user', text: q });
  if (inp) inp.value = '';
  renderExam();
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
  } catch (err) {
    chatThread.push({ role: 'ai', text: 'Xin lỗi, lúc này không gọi được Gemini (' + err.message + '). Bạn thử lại sau, hoặc xem đáp án mẫu ở từng câu nhé.' });
  }
  renderExam();
}

init();
