/* ESP review web app — vanilla JS SPA, no build step. */
const app = document.getElementById('app');
const crumbs = document.getElementById('crumbs');

let DATA = { vocab: null, gloss: null, exercises: null, exam: null };

const LEARNED_KEY = 'esp-learned';   // { "Topic01::term": true }
const EXAM_KEY = 'esp-exam';         // { answers: {...}, marks: {...} }

function loadJSON(key) {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
}
function saveJSON(key, obj) { localStorage.setItem(key, JSON.stringify(obj)); }

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function fetchJSON(path) {
  try {
    const r = await fetch(path);
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}

async function init() {
  const [vocab, gloss, exercises, exam] = await Promise.all([
    fetchJSON('data/vocab.json'),
    fetchJSON('data/vi-gloss.json'),
    fetchJSON('data/topic-exercises.json'),
    fetchJSON('data/exam.json'),
  ]);
  DATA = { vocab, gloss, exercises, exam };
  route();
  window.addEventListener('hashchange', route);
}

function setCrumbs(parts) {
  // parts: [{label, hash}]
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
  return renderHome();
}

/* ---------------- Home ---------------- */
function renderHome() {
  setCrumbs([{ label: 'Trang chủ', hash: '' }]);
  const totalTerms = DATA.vocab ? DATA.vocab.topics.reduce((n, t) => n + t.terms.length, 0) : 0;
  const learned = Object.keys(loadJSON(LEARNED_KEY)).length;
  app.innerHTML = `
    <h2>Chọn lớp học</h2>
    <p class="lead">Ôn tập Tiếng Anh chuyên ngành theo giáo trình — học từ vựng, làm bài tập từng topic, rồi làm đề thi thử.</p>
    <div class="grid">
      <div class="card" onclick="location.hash='#class'">
        <div class="big">📚</div>
        <h3>Lớp học — 12 Topic</h3>
        <p>Mỗi topic là một bài học: học từ vựng (nghĩa tiếng Việt, giải nghĩa tiếng Anh, ví dụ), sau đó làm bài tập trong giáo trình.</p>
        <div class="meta">${DATA.vocab ? `12 topic · ${totalTerms} từ vựng` : 'Đang tải dữ liệu…'} · Đã thuộc ${learned} từ</div>
      </div>
      <div class="card" onclick="location.hash='#exam'">
        <div class="big">📝</div>
        <h3>Lớp ôn thi — Final Test EIT</h3>
        <p>Làm thẳng trên web theo đúng form đề Final Test: từ vựng, đọc hiểu, ngữ pháp, speaking &amp; writing. Có đáp án và tự chấm.</p>
        <div class="meta">${DATA.exam ? `${DATA.exam.title} · ${DATA.exam.total_points} điểm` : 'Đang tải dữ liệu…'}</div>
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
      <p>${t.terms.length} từ vựng</p>
      <div class="progress"><div style="width:${pct}%"></div></div>
      <div class="meta">Đã thuộc ${done}/${t.terms.length} từ (${pct}%)</div>
    </div>`;
  }).join('');
  app.innerHTML = `
    <h2>Lớp học — 12 Topic</h2>
    <p class="lead">Bấm vào một topic để học từ vựng rồi làm bài tập.</p>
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

function renderVocabTab() {
  const body = document.getElementById('lesson-body');
  const id = parseInt(location.hash.split('/')[1], 10);
  const topic = DATA.vocab.topics.find(t => t.id === id);
  const learned = loadJSON(LEARNED_KEY);
  const terms = topic.terms.filter(t =>
    lessonFilter === 'all' || !learned[topic.key + '::' + t.term]);
  const cards = terms.map(t => {
    const key = topic.key + '::' + t.term;
    const isLearned = !!learned[key];
    const vi = glossFor(topic.key, t.term);
    return `<div class="term-card${isLearned ? ' learned' : ''}" data-term="${esc(t.term)}" onclick="toggleTerm(this)">
      <div class="term-head">
        <span class="term">${esc(t.term)}</span>
        ${vi ? `<span class="term-vi">${esc(vi)}</span>` : ''}
        ${isLearned ? '<span class="badge-learned">Đã thuộc ✓</span>' : ''}
      </div>
      <div class="term-body" style="display:none">
        <div class="en">${esc(t.en)}</div>
        ${t.example ? `<div class="ex"><b>Example:</b> ${esc(t.example)}</div>` : ''}
      </div>
      <div class="term-foot">
        <span class="hint">Bấm để xem giải nghĩa tiếng Anh + ví dụ</span>
        <span class="spacer" style="flex:1"></span>
        <button class="btn small ${isLearned ? '' : 'primary'}" onclick="event.stopPropagation(); markLearned('${esc(topic.key)}', '${esc(t.term).replace(/'/g, "\\'")}', this)">${isLearned ? 'Chưa thuộc' : 'Đã thuộc'}</button>
      </div>
    </div>`;
  }).join('');
  body.innerHTML = `
    <div class="toolbar">
      <button class="btn ${lessonFilter === 'all' ? 'active' : ''}" onclick="setFilter('all')">Tất cả (${topic.terms.length})</button>
      <button class="btn ${lessonFilter === 'unlearned' ? 'active' : ''}" onclick="setFilter('unlearned')">Chưa thuộc (${topic.terms.length - learnedCount(topic)})</button>
      <span class="spacer"></span>
      <span class="hint">Bấm vào thẻ từ để lật xem giải nghĩa.</span>
    </div>
    <div class="vocab-list">${cards || '<p class="empty">Bạn đã thuộc hết từ của topic này. 🎉</p>'}</div>`;
}

function setFilter(f) { lessonFilter = f; renderVocabTab(); }

function toggleTerm(el) {
  const b = el.querySelector('.term-body');
  if (b) b.style.display = b.style.display === 'none' ? 'block' : 'none';
}

function markLearned(topicKey, term, btn) {
  const learned = loadJSON(LEARNED_KEY);
  const key = topicKey + '::' + term;
  if (learned[key]) delete learned[key]; else learned[key] = true;
  saveJSON(LEARNED_KEY, learned);
  renderLesson(parseInt(location.hash.split('/')[1], 10));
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

/* ---------------- Exam ---------------- */
function examState() {
  const s = loadJSON(EXAM_KEY);
  s.answers = s.answers || {};
  s.marks = s.marks || {};
  return s;
}
function saveExamState(s) { saveJSON(EXAM_KEY, s); }

function renderExam() {
  setCrumbs([{ label: 'Trang chủ', hash: '' }, { label: 'Lớp ôn thi — Final Test EIT', hash: 'exam' }]);
  const ex = DATA.exam;
  if (!ex) { app.innerHTML = '<p class="empty">Không tải được đề thi.</p>'; return; }
  const st = examState();
  const grammar = grammarScore(st);
  const marked = Object.values(st.marks);
  const selfRight = marked.filter(m => m === 'right').length;
  const selfTotal = marked.length;
  app.innerHTML = `
    <h2>${esc(ex.title)}</h2>
    <p class="lead">Làm thẳng trên web theo đúng form đề. Ngữ pháp điền từ được chấm tự động; các phần còn lại bấm xem đáp án mẫu rồi tự chấm Đúng/Sai.</p>
    <div class="score-panel">
      <div class="stat"><b>${grammar.right}/${grammar.total}</b><span>Ngữ pháp điền từ (tự động)</span></div>
      <div class="stat"><b>${selfRight}/${selfTotal}</b><span>Tự chấm đúng / đã chấm</span></div>
      <div class="stat"><b>${ex.total_points} điểm</b><span>Tổng điểm đề thi</span></div>
      <span class="spacer" style="flex:1"></span>
      <button class="btn" onclick="resetExam()">Làm lại</button>
    </div>
    <div id="exam-sections"></div>`;
  const host = document.getElementById('exam-sections');
  ex.sections.forEach(sec => {
    const div = document.createElement('div');
    div.innerHTML = `<h3>${esc(sec.title)} <span style="color:var(--muted);font-size:14px;font-weight:400">(${sec.points} điểm)</span></h3>
      <p class="lead">${esc(sec.instruction || '')}</p>`;
    host.appendChild(div);
    if (sec.kind === 'explain') renderExplainSection(div, sec, st);
    else if (sec.kind === 'reading') renderReadingSection(div, sec, st);
    else if (sec.kind === 'grammar') renderGrammarSection(div, sec, st);
    else if (sec.kind === 'qa') renderQASection(div, sec, st);
  });
}

function selfMarkControls(key) {
  const st = examState();
  const m = st.marks[key];
  return `<div class="mark-row">
    <span>Tự chấm:</span>
    <button class="btn small ${m === 'right' ? 'primary' : ''}" onclick="setMark('${key}', 'right')">Đúng ✓</button>
    <button class="btn small ${m === 'wrong' ? 'primary' : ''}" onclick="setMark('${key}', 'wrong')">Sai ✗</button>
    ${m ? `<span class="marked ${m === 'right' ? 'ok' : 'no'}">${m === 'right' ? 'Đã chấm: Đúng' : 'Đã chấm: Sai'}</span>` : ''}
  </div>`;
}
function setMark(key, val) {
  const st = examState();
  st.marks[key] = val;
  saveExamState(st);
  renderExam();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function revealModel(btn) {
  const box = btn.parentElement.querySelector('.model');
  if (box) box.classList.toggle('show');
  btn.textContent = box && box.classList.contains('show') ? 'Ẩn đáp án mẫu' : 'Xem đáp án mẫu';
}

function renderExplainSection(host, sec, st) {
  sec.items.forEach((it, i) => {
    const key = `q1-${i}`;
    const div = document.createElement('div');
    div.className = 'exam-item';
    div.innerHTML = `
      <div class="q">${String.fromCharCode(97 + i)}) ${esc(it.term)}</div>
      <textarea placeholder="Viết giải nghĩa + ví dụ của bạn…" data-key="${key}">${esc(st.answers[key] || '')}</textarea>
      <div style="margin-top:10px">
        <button class="btn small" onclick="revealModel(this)">Xem đáp án mẫu</button>
      </div>
      <div class="model">${esc(it.model)}</div>
      ${selfMarkControls(key)}`;
    host.appendChild(div);
  });
  bindTextareas(host);
}

function renderReadingSection(host, sec, st) {
  const pass = document.createElement('div');
  pass.className = 'passage';
  pass.innerHTML = `<h3>${esc(sec.passage_title || 'Reading')}</h3>` +
    sec.passage.map(p => `<p>${esc(p)}</p>`).join('');
  host.appendChild(pass);
  sec.items.forEach((it, i) => {
    const key = `q2-${i}`;
    const div = document.createElement('div');
    div.className = 'exam-item';
    div.innerHTML = `
      <div class="q">${i + 1}. ${esc(it.q)}</div>
      <textarea placeholder="Viết đáp án của bạn…" data-key="${key}">${esc(st.answers[key] || '')}</textarea>
      <div style="margin-top:10px">
        <button class="btn small" onclick="revealModel(this)">Xem đáp án mẫu</button>
      </div>
      <div class="model">${esc(it.model)}</div>
      ${selfMarkControls(key)}`;
    host.appendChild(div);
  });
  bindTextareas(host);
}

function bindTextareas(host) {
  host.querySelectorAll('textarea[data-key]').forEach(ta => {
    ta.addEventListener('input', () => {
      const st = examState();
      st.answers[ta.dataset.key] = ta.value;
      saveExamState(st);
    });
  });
}

function grammarScore(st) {
  const sec = DATA.exam.sections.find(s => s.kind === 'grammar');
  if (!sec) return { right: 0, total: 0 };
  const blanks = sec.fill_text[0].blanks;
  let right = 0;
  blanks.forEach((ans, i) => {
    const v = (st.answers[`q3b-${i}`] || '').trim().toLowerCase();
    if (v && v === ans.trim().toLowerCase()) right++;
  });
  return { right, total: blanks.length };
}

function renderGrammarSection(host, sec, st) {
  // Part 1: fill in the blanks
  const fill = sec.fill_text[0];
  const div = document.createElement('div');
  div.className = 'exam-item';
  const parts = fill.text.split(/\((\d+) - [^)]+\)/);
  let html = '<div class="q">1. Using the words in parentheses, complete the text below with the appropriate tenses.</div><div class="fill-text">';
  let blankIdx = 0;
  parts.forEach((part, i) => {
    if (i % 2 === 1) {
      const n = parseInt(part, 10);
      const v = st.answers[`q3b-${n - 1}`] || '';
      const cls = st[`q3b-checked-${n - 1}`] === 'right' ? 'right' : (st[`q3b-checked-${n - 1}`] === 'wrong' ? 'wrong' : '');
      html += `<input class="blank ${cls}" data-blank="${n - 1}" value="${esc(v)}" placeholder="(${n})">`;
      blankIdx++;
    } else {
      html += esc(part);
    }
  });
  html += '</div>';
  html += `<div style="margin-top:14px"><button class="btn primary" onclick="checkGrammar()">Chấm</button>
    <span id="grammar-result" class="feedback"></span></div>`;
  div.innerHTML = html;
  host.appendChild(div);
  div.querySelectorAll('input.blank').forEach(inp => {
    inp.addEventListener('input', () => {
      const st2 = examState();
      st2.answers[`q3b-${inp.dataset.blank}`] = inp.value;
      saveExamState(st2);
    });
  });
  // Part 2: enabling verbs
  const h = document.createElement('h3');
  h.textContent = '2. Describe the function of these features using “enabling” verbs.';
  host.appendChild(h);
  sec.enabling.forEach((it, i) => {
    const key = `q3e-${i}`;
    const d = document.createElement('div');
    d.className = 'exam-item';
    d.innerHTML = `
      <div class="q">${String.fromCharCode(97 + i)}. ${esc(it.item)}</div>
      <textarea placeholder="Viết câu của bạn với enable / allow…" data-key="${key}">${esc(st.answers[key] || '')}</textarea>
      <div style="margin-top:10px">
        <button class="btn small" onclick="revealModel(this)">Xem đáp án mẫu</button>
      </div>
      <div class="model">${esc(it.model)}</div>
      ${selfMarkControls(key)}`;
    host.appendChild(d);
  });
  bindTextareas(host);
}

function checkGrammar() {
  const sec = DATA.exam.sections.find(s => s.kind === 'grammar');
  const blanks = sec.fill_text[0].blanks;
  const st = examState();
  let right = 0;
  document.querySelectorAll('input.blank').forEach(inp => {
    const i = parseInt(inp.dataset.blank, 10);
    const v = inp.value.trim().toLowerCase();
    const ok = v && v === blanks[i].trim().toLowerCase();
    inp.classList.toggle('right', ok);
    inp.classList.toggle('wrong', !ok);
    st[`q3b-checked-${i}`] = ok ? 'right' : 'wrong';
    if (ok) right++;
  });
  saveExamState(st);
  const res = document.getElementById('grammar-result');
  if (res) { res.textContent = `Đúng ${right}/${blanks.length}`; res.className = 'feedback ' + (right === blanks.length ? 'ok' : 'no'); }
  renderExam();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderQASection(host, sec, st) {
  const ctx = document.createElement('div');
  ctx.className = 'context-box';
  ctx.innerHTML = esc(sec.context).replace(/\((\d+)\)/g, '<u>($1)</u>');
  host.appendChild(ctx);
  sec.items.forEach((it, i) => {
    const key = `q4-${i}`;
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
      ${selfMarkControls(key)}`;
    host.appendChild(div);
  });
  bindTextareas(host);
}

function resetExam() {
  if (!confirm('Xóa hết bài làm và tự chấm của đề thi này?')) return;
  saveJSON(EXAM_KEY, { answers: {}, marks: {} });
  renderExam();
}

init();
