// ================= 基础工具 =================
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const main = $('#main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LEVELS = { 1: '记忆', 2: '理解', 3: '应用', 4: '综合' };
const VERDICT_TEXT = { correct: '✅ 答对了', partial: '🟡 对了一部分', wrong: '💪 还差一点' };
const myName = () => (Settings.get().nickname || '孜然').trim() || '孜然';
const APP_VERSION = '1.4.0';

// 把 AI 文字转成网页：支持 **加粗**、列表、LaTeX 公式
function rich(text) {
  const maths = [];
  let t = String(text || '').replace(/\r/g, '');
  t = t.replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\$([^$\n]+?)\$|\\\(([\s\S]+?)\\\)/g, (m, a, b, c, d) => {
    maths.push({ src: a || b || c || d, disp: !!(a || b) });
    return '\u0000' + (maths.length - 1) + '\u0000';
  });
  t = esc(t)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/`([^`\n]+)`/g, '<code>$1</code>');
  t = t.split('\n').map(line => {
    if (/^\s*#{1,4}\s+/.test(line)) return `<div class="h">${line.replace(/^\s*#{1,4}\s+/, '')}</div>`;
    if (/^\s*[-*•]\s+/.test(line)) return '• ' + line.replace(/^\s*[-*•]\s+/, '');
    return line;
  }).join('<br>').replace(/(<\/div>)<br>/g, '$1');
  return t.replace(/\u0000(\d+)\u0000/g, (m, i) => {
    const x = maths[+i];
    try { return katex.renderToString(x.src, { displayMode: x.disp, throwOnError: false, strict: false }); }
    catch { return esc(x.src); }
  });
}

function toast(msg, ms = 2200) {
  const el = $('#toast'); el.textContent = msg; el.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => { el.hidden = true; }, ms);
}

let loadingTimer = null;
let backFn = null;
function view(title, html, { back = null, focus = false } = {}) {
  clearInterval(loadingTimer);
  $('#title').textContent = title;
  $('#back').hidden = !back;
  backFn = back;
  document.body.classList.toggle('focus', focus);
  main.innerHTML = html;
  window.scrollTo(0, 0);
}
$('#back').onclick = () => backFn && backFn();

function loading(title, msg, opts) {
  view(title, `<div class="card loading"><div class="spinner"></div><div>${esc(msg)}</div><div class="small" id="elapsed">0 秒</div></div>`, opts);
  const t0 = Date.now();
  loadingTimer = setInterval(() => { const e = $('#elapsed'); if (e) e.textContent = Math.round((Date.now() - t0) / 1000) + ' 秒'; }, 1000);
}

function errorView(title, err, retry, opts) {
  view(title, `<div class="err">${esc(err.message || err)}</div>
    <div class="btns">${retry ? '<button class="btn" id="retry">重试</button>' : ''}<button class="btn gray" id="goHome">回首页</button></div>
    ${/密钥|设置|模型|地址|余额/.test(err.message || '') ? '<button class="btn ghost block mt" id="goSet">去设置</button>' : ''}`, opts);
  if (retry) $('#retry').onclick = retry;
  $('#goHome').onclick = () => goTab('home');
  const gs = $('#goSet'); if (gs) gs.onclick = () => goTab('settings');
}

function fmtDate(t) {
  if (!t) return '—';
  const d = new Date(t), today = startOfDay();
  const diff = Math.round((startOfDay(t) - today) / DAY);
  if (diff === 0) return '今天'; if (diff === 1) return '明天'; if (diff === -1) return '昨天';
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}
function chip(p) { const s = pointStatus(p); return `<span class="chip ${s.key}">${s.label}</span>`; }
function examChip(p) { return p.exam ? `<span class="chip exam">真题${p.examYear ? ' ' + esc(p.examYear) : ''}${p.examType ? ' · ' + esc(p.examType) : ''}</span> ` : ''; }
const EXAM_LEVEL = { 单选: 2, 多选: 2, 名词解释: 2, 简答: 3, 计算: 3, 论述: 4, 研究设计: 4 };

// 压缩照片：长边最多 1600 像素，省流量也省 AI 费用
async function compressImage(file, maxSide = 1600, quality = 0.85) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const s = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', quality);
  } finally { URL.revokeObjectURL(url); }
}

// 拍照 / 相册按钮
function photoPicker(container, onAdd, { multiple = true } = {}) {
  container.innerHTML = `<div class="row">
    <button class="btn ghost grow" data-k="cam">📷 拍照</button>
    <button class="btn ghost grow" data-k="lib">🖼 相册</button></div>
    <input type="file" accept="image/*" capture="environment" class="hidden-input" data-i="cam">
    <input type="file" accept="image/*" ${multiple ? 'multiple' : ''} class="hidden-input" data-i="lib">`;
  for (const k of ['cam', 'lib']) {
    const input = $(`input[data-i=${k}]`, container);
    $(`button[data-k=${k}]`, container).onclick = () => input.click();
    input.onchange = async () => {
      const files = [...input.files]; input.value = '';
      for (const f of files) {
        try { onAdd(await compressImage(f)); } catch { toast('这张照片读取失败，换一张试试'); }
      }
    };
  }
}

function thumbs(el, list, onRemove) {
  el.innerHTML = list.map((u, i) => `<div class="thumb"><img src="${u}"><button data-i="${i}">✕</button></div>`).join('');
  $$('button', el).forEach(b => b.onclick = () => onRemove(+b.dataset.i));
}

function greeting() {
  const h = new Date().getHours();
  const t = h < 5 ? '夜深了，早点休息' : h < 11 ? '早上好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好';
  return `${esc(myName())}，${t}`;
}

// ---------- 学久了提醒休息（40 分钟） ----------
const Rest = { start: Date.now(), snoozeUntil: 0, hiddenAt: 0 };
document.addEventListener('visibilitychange', () => {
  if (document.hidden) Rest.hiddenAt = Date.now();
  else if (Rest.hiddenAt && Date.now() - Rest.hiddenAt > 10 * 60000) { Rest.start = Date.now(); Rest.snoozeUntil = 0; }
});
function restCheck() {
  const now = Date.now();
  if (now - Rest.start < 40 * 60000 || now < Rest.snoozeUntil) return;
  let el = document.getElementById('rest');
  if (!el) { el = document.createElement('div'); el.id = 'rest'; document.body.appendChild(el); }
  const mins = Math.round((now - Rest.start) / 60000);
  el.innerHTML = `<div class="lock-box"><div style="font-size:52px">🍵</div><h2>${esc(myName())}，已经学了 ${mins} 分钟啦</h2>
    <div class="muted">站起来活动一下，喝口水，看看远处。歇 10 分钟再回来，脑子会更清楚。</div>
    <button class="btn big block mt" id="restOk">好，休息一下</button>
    <button class="btn gray block mt" id="restMore">这题做完，再学 10 分钟</button></div>`;
  el.hidden = false;
  $('#restOk', el).onclick = async () => { el.hidden = true; Rest.start = Date.now(); if (Rest.session) await tutorSaveExit(Rest.session); goTab('home'); toast('休息好了随时回来，进度都保存着'); };
  $('#restMore', el).onclick = () => { el.hidden = true; Rest.snoozeUntil = Date.now() + 10 * 60000; };
}

// ================= 底部导航 =================
function goTab(name) {
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
  ({ home: homeView, mistakes: mistakesView, report: reportView, settings: settingsView }[name])();
}
$$('#tabs button').forEach(b => b.onclick = () => goTab(b.dataset.tab));

// ================= 首页 =================
async function homeView() {
  const points = await DB.all('points');
  const due = points.filter(isDue).sort((a, b) => a.due - b.due);
  const todo = points.filter(p => p.status === 'new' || p.status === 'weak' || p.stage === 0)
    .sort((a, b) => (b.exam ? 1 : 0) - (a.exam ? 1 : 0) || (a.status === 'weak' ? 0 : 1) - (b.status === 'weak' ? 0 : 1) || b.createdAt - a.createdAt);
  const studied = points.filter(p => p.status !== 'new');
  const hasKey = !!Settings.current().key;

  view('Cumin', `
    <div class="hello">${greeting()}</div>
    ${hasKey ? '' : `<div class="card"><h2>👋 第一步：设置 AI 接口</h2><div class="muted">还没有填写 AI 的 API 密钥，填好才能出题。</div><button class="btn block mt" id="toSet">去设置</button></div>`}
    <div class="banner">
      <div class="small">今天待复习</div>
      <div class="num">${due.length} <span class="small">个知识点</span></div>
      ${due.length ? '<button class="btn block" id="review">开始复习</button>' : '<div class="small mt">今天的复习已完成 ✓ 可以学新内容</div>'}
    </div>
    <div class="btns" style="margin-top:0"><button class="btn big" id="learn">📷 拍照学新内容</button><button class="btn big exam" id="exam">📝 拍真题</button></div>
    <div class="btns"><button class="btn ghost" id="quiz" ${studied.length < 3 ? 'disabled' : ''}>🔀 混合测验</button>
      <button class="btn ghost" id="mock">🧪 模拟卷</button></div>
    <button class="btn ghost block mt" id="all">📋 全部知识点</button>
    ${studied.length < 3 ? '<div class="muted small center mt">学过 3 个以上知识点后可以做混合测验</div>' : ''}
    ${todo.length ? `<div class="card mt"><h2>再练练 / 新内容（${todo.length}）</h2>
      <div class="list">${todo.slice(0, 30).map(p => `<div class="item" data-id="${p.id}">
        <div class="grow"><div class="t">${esc(p.title)}</div><div class="small muted">${examChip(p)}${esc(p.subject)} · ${chip(p)}</div></div><span class="arrow">›</span></div>`).join('')}</div>
      ${todo.length > 1 ? `<button class="btn ghost block mt" id="learnAll">按顺序全部学（${Math.min(todo.length, 10)} 个）</button>` : ''}</div>` : ''}
  `);
  const ts = $('#toSet'); if (ts) ts.onclick = () => goTab('settings');
  if (due.length) $('#review').onclick = () => runQuiz(due.slice(0, 20).map(p => p.id), 'review');
  $('#learn').onclick = learnNewView;
  $('#exam').onclick = examNewView;
  $('#quiz').onclick = startMixedQuiz;
  $('#mock').onclick = mockHomeView;
  $('#all').onclick = () => allPointsView();
  $$('.list .item').forEach(el => el.onclick = () => runTutor([el.dataset.id]));
  const la = $('#learnAll'); if (la) la.onclick = () => runTutor(todo.slice(0, 10).map(p => p.id));
}

// ================= 拍照学新内容 =================
function learnNewView() {
  const S = Settings.get();
  const st = learnNewView.st || (learnNewView.st = { subject: S.subjects[0], images: [], note: '' });
  if (!S.subjects.includes(st.subject)) st.subject = S.subjects[0];
  view('学新内容', `
    <div class="card"><h3>科目</h3><div class="seg" id="subj">${S.subjects.map(s => `<button class="${s === st.subject ? 'on' : ''}">${esc(s)}</button>`).join('')}</div></div>
    <div class="card"><h3>拍下要学的内容</h3><div class="muted small">教材、笔记、真题都可以。一次 1～4 页效果最好，拍清楚、拍平整。</div>
      <div class="mt" id="picker"></div><div class="thumbs" id="thumbs"></div></div>
    <div class="card"><h3>补充说明（可不填）</h3><textarea id="note" style="min-height:60px" placeholder="比如：重点看第二个定理；或：这是我做错的题">${esc(st.note)}</textarea></div>
    <button class="btn big block" id="go">识别知识点</button>
  `, { back: () => goTab('home') });
  $$('#subj button').forEach(b => b.onclick = () => { st.subject = b.textContent; $$('#subj button').forEach(x => x.classList.toggle('on', x === b)); });
  const refresh = () => { thumbs($('#thumbs'), st.images, i => { st.images.splice(i, 1); refresh(); }); $('#go').disabled = !st.images.length; };
  photoPicker($('#picker'), u => { st.images.push(u); refresh(); });
  $('#note').oninput = e => { st.note = e.target.value; };
  refresh();
  $('#go').onclick = () => extract(st);
}

async function extract(st) {
  loading('识别中', 'AI 正在看照片、提炼知识点…', { focus: true });
  try {
    const prompt = Prompts.extract(st.subject) + (st.note.trim() ? `\n\n学生的补充说明：${st.note.trim()}` : '');
    const text = await chat([userMsg(prompt, st.images)], { maxTokens: 4000, temperature: 0.2 });
    const pts = tagsAll(text, 'point').map(x => ({ title: tag(x, 'title'), content: tag(x, 'content') })).filter(p => p.title && p.content);
    if (!pts.length) throw new AIError('AI 没有按格式返回知识点，请重试。AI 原话开头：' + text.slice(0, 150));
    extractResultView(st, pts);
  } catch (e) {
    errorView('识别失败', e, () => extract(st), { back: learnNewView });
  }
}

function extractResultView(st, pts) {
  const sel = pts.map(() => true);
  view('确认知识点', `
    <div class="muted small" style="margin-bottom:10px">AI 从照片里提炼了 ${pts.length} 个知识点。点标题可展开看内容，去掉不想学的。</div>
    ${pts.map((p, i) => `<div class="card"><div class="row">
      <input type="checkbox" checked data-i="${i}" style="width:22px;height:22px">
      <details class="grow"><summary><b>${esc(p.title)}</b></summary><div class="rich small mt">${rich(p.content)}</div></details></div></div>`).join('')}
    <button class="btn big block" id="start">开始学习选中的知识点</button>
    <button class="btn gray block mt" id="saveOnly">先保存，稍后再学</button>
  `, { back: learnNewView, focus: true });
  $$('input[type=checkbox]').forEach(c => c.onchange = () => { sel[+c.dataset.i] = c.checked; });
  const save = async () => {
    const chosen = pts.filter((_, i) => sel[i]);
    if (!chosen.length) { toast('至少选一个知识点'); return null; }
    const imageIds = [];
    for (const u of st.images) { const id = uid(); await DB.put('images', { id, data: u }); imageIds.push(id); }
    const ids = [];
    for (const p of chosen) {
      const id = uid(); ids.push(id);
      await DB.put('points', { id, subject: st.subject, title: p.title, content: p.content, imageIds, createdAt: Date.now(),
        status: 'new', stage: 0, due: 0, wrongCount: 0, askedQs: [], history: [] });
    }
    learnNewView.st = null;
    return ids;
  };
  $('#start').onclick = async () => { const ids = await save(); if (ids) runTutor(ids); };
  $('#saveOnly').onclick = async () => { const ids = await save(); if (ids) { toast('已保存到“再练练 / 新内容”'); goTab('home'); } };
}

// ================= 真题模式 =================
function examNewView() {
  const st = examNewView.st || (examNewView.st = { year: '', images: [] });
  const thisYear = new Date().getFullYear();
  const years = ['', ...Array.from({ length: 12 }, (_, i) => String(thisYear - i))];
  view('拍真题', `
    <div class="card"><h3>哪一年的真题</h3>
      <select id="year">${years.map(y => `<option value="${y}" ${y === st.year ? 'selected' : ''}>${y ? y + ' 年' : '不确定'}</option>`).join('')}</select></div>
    <div class="card"><h3>拍下真题</h3><div class="muted small">一次拍 1～2 页，每次最多识别 15 道题。AI 会自动分出每道题的科目和题型，并写出参考答案要点。</div>
      <div class="mt" id="picker"></div><div class="thumbs" id="thumbs"></div></div>
    <div class="muted small" style="margin:0 4px 12px">真题会排在练习列表的最前面。练的时候先直接做原题，不会也没关系，之后 AI 会一步步带你，再出几道同类的变式题。</div>
    <button class="btn big block" id="go">识别真题</button>
  `, { back: () => goTab('home') });
  $('#year').onchange = e => { st.year = e.target.value; };
  const refresh = () => { thumbs($('#thumbs'), st.images, i => { st.images.splice(i, 1); refresh(); }); $('#go').disabled = !st.images.length; };
  photoPicker($('#picker'), u => { st.images.push(u); refresh(); });
  refresh();
  $('#go').onclick = () => extractExam(st);
}

async function extractExam(st) {
  loading('识别中', 'AI 正在逐题识别真题…', { focus: true });
  try {
    const subjects = Settings.get().subjects;
    const text = await chat([userMsg(Prompts.extractExam(subjects, st.year), st.images)], { maxTokens: 6000, temperature: 0.2 });
    const qs = tagsAll(text, 'q').map(x => ({
      no: tag(x, 'no'), type: tag(x, 'type'), subject: tag(x, 'subject'),
      question: tag(x, 'question'), title: tag(x, 'title'), content: tag(x, 'content'),
    })).filter(q => q.question && q.title && q.content);
    for (const q of qs) if (!subjects.includes(q.subject)) q.subject = subjects.find(s => q.subject.includes(s) || s.includes(q.subject)) || subjects[subjects.length - 1];
    if (!qs.length) throw new AIError('AI 没有认出题目，请拍清楚一点再试。AI 原话开头：' + text.slice(0, 150));
    examResultView(st, qs);
  } catch (e) {
    errorView('识别失败', e, () => extractExam(st), { back: examNewView });
  }
}

function examResultView(st, qs) {
  const sel = qs.map(() => true);
  view('确认真题', `
    <div class="muted small" style="margin-bottom:10px">认出了 ${qs.length} 道题。请核对原题有没有认错；点开可以看考点和答案要点。去掉不想练的题。</div>
    ${qs.map((q, i) => `<div class="card"><div class="row" style="align-items:flex-start">
      <input type="checkbox" checked data-i="${i}" style="width:22px;height:22px;margin-top:4px">
      <div class="grow"><div class="small"><span class="chip exam">${esc(q.no)} · ${esc(q.type)}</span> <span class="chip subj">${esc(q.subject)}</span></div>
        <div class="rich mt">${rich(q.question)}</div>
        <details class="mt"><summary class="muted small">考点：${esc(q.title)}（点开看答案要点）</summary><div class="rich small mt">${rich(q.content)}</div></details></div></div></div>`).join('')}
    <button class="btn big block" id="start">开始练选中的真题</button>
    <button class="btn gray block mt" id="saveOnly">先保存，稍后再练</button>
  `, { back: examNewView, focus: true });
  $$('input[type=checkbox]').forEach(c => c.onchange = () => { sel[+c.dataset.i] = c.checked; });
  const save = async () => {
    const chosen = qs.filter((_, i) => sel[i]);
    if (!chosen.length) { toast('至少选一道题'); return null; }
    const imageIds = [];
    for (const u of st.images) { const id = uid(); await DB.put('images', { id, data: u }); imageIds.push(id); }
    const ids = [];
    for (const q of chosen) {
      const id = uid(); ids.push(id);
      await DB.put('points', { id, subject: q.subject, title: q.title, content: q.content, imageIds, createdAt: Date.now(),
        status: 'new', stage: 0, due: 0, wrongCount: 0, askedQs: [], history: [],
        exam: true, examYear: st.year, examType: q.type, examNo: q.no, examQ: q.question });
    }
    examNewView.st = null;
    return ids;
  };
  $('#start').onclick = async () => { const ids = await save(); if (ids) runTutor(ids); };
  $('#saveOnly').onclick = async () => { const ids = await save(); if (ids) { toast('已保存，排在练习列表最前面'); goTab('home'); } };
}

// ================= 作答框（文字 + 手写照片） =================
function answerBox(el) {
  const st = { image: null };
  el.innerHTML = `<textarea id="ans" placeholder="写下你的答案和理由。&#10;可以用键盘上的🎤语音输入，也可以拍下手写的答案。"></textarea>
    <div class="mt" id="apick"></div><div class="thumbs" id="athumb"></div>`;
  const refresh = () => thumbs($('#athumb', el), st.image ? [st.image] : [], () => { st.image = null; refresh(); });
  photoPicker($('#apick', el), u => { st.image = u; refresh(); }, { multiple: false });
  $$('#apick .btn', el).forEach(b => { b.classList.add('sm'); b.textContent = b.dataset.k === 'cam' ? '📷 拍手写答案' : '🖼 选照片'; });
  return { get: () => ({ text: $('#ans', el).value.trim(), image: st.image }), setImage: u => { st.image = u; refresh(); } };
}

// 发给 AI 前，把历史里的旧照片去掉（省钱），只保留最新一条
function trimOldImages(msgs) {
  const lastIdx = msgs.length - 1;
  return msgs.map((m, i) => {
    if (i === lastIdx || !Array.isArray(m.content) || i === 0) return m;
    return { role: m.role, content: m.content.filter(x => x.type === 'text').map(x => x.text).join('') + '\n[附图已省略]' };
  });
}

// ================= 一问一答学习（核心） =================
async function runTutor(queue, idx = 0) {
  const point = await DB.get('points', queue[idx]);
  if (!point) { goTab('home'); return; }
  const S = Settings.get();
  const st = {
    point, queue, idx, maxRounds: Math.max(3, +S.maxRounds || 6),
    msgs: [{ role: 'system', content: Prompts.tutorSystem(point) }],
    round: 0, streak: 0, attempt: 0, q: null, level: 1, hints: [], misconceptions: [], answered: 0,
  };
  const title = queue.length > 1 ? `学习 ${idx + 1}/${queue.length}` : '学习';
  st.title = title;
  st.exit = () => {
    if (st.answered && !confirm('先到这里吗？这个知识点下次接着练。')) return;
    Rest.session = null;
    tutorSaveExit(st).then(() => goTab('home'));
  };

  const ask = async (instruction, images = []) => {
    st.msgs.push(userMsg(instruction, images));
    try {
      const text = await chat(trimOldImages(st.msgs));
      st.msgs.push({ role: 'assistant', content: stripThink(text) });
      return text;
    } catch (e) { st.msgs.pop(); throw e; }
  };
  st.ask = ask;
  Rest.session = st;

  if (point.exam && point.examQ) {
    st.q = point.examQ; st.level = EXAM_LEVEL[point.examType] || 3; st.isOriginal = true;
    st.msgs.push(userMsg(Prompts.firstQuestion), { role: 'assistant', content: `<question level="${st.level}">${point.examQ}</question>` });
    tutorQuestionView(st);
    return;
  }
  const first = async () => {
    loading(title, `正在为「${point.title}」出第一题…`, { back: st.exit, focus: true });
    try {
      const text = await ask(Prompts.firstQuestion);
      const q = tag(text, 'question') || stripThink(text).trim();
      st.q = q; st.level = +tagAttr(text, 'question', 'level') || 1;
      tutorQuestionView(st);
    } catch (e) { errorView(title, e, first, { back: st.exit, focus: true }); }
  };
  first();
}

function tutorHeader(st, judged = false) {
  const p = st.point;
  const qNo = judged ? Math.max(1, st.round) : st.round + 1;
  return `<div class="card" style="padding:12px 16px">
    <div class="row"><span class="chip subj">${esc(p.subject)}</span><b class="grow" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.title)}</b>
    ${p.exam && st.round === 0 ? '' : '<button class="btn gray sm" id="peek">看知识点</button>'}</div>
    <div class="progress"><div style="width:${Math.min(100, st.round / st.maxRounds * 100)}%"></div></div>
    <div class="small muted">第 ${qNo} 题 · 最多 ${st.maxRounds} 题 · 连续答对 ${st.streak}</div>
    <div class="rich small" id="pcontent" hidden style="margin-top:8px;padding-top:8px;border-top:1px solid var(--line)">${rich(p.content)}</div></div>`;
}
function bindPeek() {
  const b = $('#peek'); if (!b) return;
  b.onclick = () => { const c = $('#pcontent'); c.hidden = !c.hidden; b.textContent = c.hidden ? '看知识点' : '收起'; };
}

function tutorQuestionView(st) {
  const orig = st.isOriginal && st.round === 0;
  view(st.title, `${tutorHeader(st)}
    ${orig ? `<div class="muted small" style="margin:0 4px 8px">📝 这是${st.point.examYear ? st.point.examYear + '年' : ''}真题原题。先试试看，不会也没关系，点“不会，看解析”，后面会一步步带你。</div>` : ''}
    <div class="card q"><div class="lvl">${orig ? '真题原题 · ' + esc(st.point.examType || '') : `${st.attempt ? '再答一次 · ' : ''}${st.level} 级 · ${LEVELS[st.level] || ''}`}</div><div class="rich">${rich(st.q)}</div>
      ${st.hints.map(h => `<div class="ok small mt mb0">💡 ${rich(h)}</div>`).join('')}</div>
    <div class="card" id="abox"></div>
    <button class="btn big block" id="submit">提交答案</button>
    <div class="btns"><button class="btn ghost" id="hint">💡 给点提示</button><button class="btn gray" id="giveup">不会，看解析</button></div>
  `, { back: st.exit, focus: true });
  bindPeek();
  restCheck();
  const box = answerBox($('#abox'));
  $('#submit').onclick = () => {
    const a = box.get();
    if (!a.text && !a.image) { toast('先写答案，或拍下手写过程'); return; }
    tutorEvaluate(st, a);
  };
  $('#giveup').onclick = () => tutorEvaluate(st, { text: '（学生表示不会做）', image: null });
  $('#hint').onclick = async () => {
    const b = $('#hint'); b.disabled = true; b.textContent = '思考中…';
    const saved = box.get();
    try {
      const text = await st.ask(Prompts.hint);
      st.hints.push(tag(text, 'hint') || stripThink(text));
      tutorQuestionView(st);
      if (saved.text) $('#ans').value = saved.text;
    } catch (e) { toast(e.message, 4000); b.disabled = false; b.textContent = '💡 给点提示'; }
  };
}

async function tutorEvaluate(st, a) {
  st.attempt += 1;
  const firstTry = st.attempt === 1;
  loading(st.title, 'AI 老师正在判卷…', { focus: true });
  let text;
  try {
    text = await st.ask(Prompts.evaluate(a.text, { retry: !firstTry }), a.image ? [a.image] : []);
  } catch (e) {
    st.attempt -= 1;
    errorView(st.title, e, () => tutorEvaluate(st, a), { back: st.exit, focus: true });
    return;
  }
  let verdict = (tag(text, 'verdict').match(/correct|partial|wrong/i) || ['wrong'])[0].toLowerCase();
  const r = {
    verdict,
    feedback: tag(text, 'feedback'),
    explanation: tag(text, 'explanation'),
    misconception: tag(text, 'misconception'),
    nextQ: tag(text, 'question'),
    nextLevel: +tagAttr(text, 'question', 'level') || Math.min(4, st.level + (verdict === 'correct' ? 1 : 0)),
  };
  if (!r.feedback && !r.explanation) r.feedback = stripThink(text);
  const p = st.point;
  st.answered += 1;
  p.askedQs = [...(p.askedQs || []), st.q].slice(-30);

  if (firstTry) {
    st.round += 1;
    await logAnswer(p, 'learn', verdict);
    if (verdict === 'correct') st.streak += 1; else st.streak = 0;
    if (verdict !== 'correct') {
      if (r.misconception) st.misconceptions.push(r.misconception);
      p.wrongCount = (p.wrongCount || 0) + 1;
      await DB.put('mistakes', { id: uid(), t: Date.now(), pointId: p.id, subject: p.subject, pointTitle: p.title,
        question: st.q, answer: a.text, answerImage: a.image, verdict, feedback: r.feedback, explanation: r.explanation,
        misconception: r.misconception, resolved: false });
    }
  }
  await DB.put('points', p);

  // 掌握判定（由程序决定，AI 说了不算）：首次作答连续答对 2 题且到了“应用”级，或首次就答对“综合”级
  const mastered = firstTry && verdict === 'correct' && ((st.streak >= 2 && st.level >= 3) || st.level >= 4);
  const outOfRounds = st.round >= st.maxRounds;
  const canRetry = firstTry && verdict !== 'correct' && !/不会做/.test(a.text);

  view(st.title, `${tutorHeader(st, true)}
    <div class="verdict ${verdict}"><div class="v">${VERDICT_TEXT[verdict]}${!firstTry ? '（第二次作答）' : ''}</div>
      <div class="rich">${rich(r.feedback)}</div>
      ${r.explanation ? `<details class="exp" ${canRetry ? '' : 'open'}><summary>标准答案与解析</summary><div class="rich mt">${rich(r.explanation)}</div></details>` : ''}
    </div>
    ${mastered ? '<div class="ok">🎉 这一轮过关了！明天会再考你一次——要扛过几轮间隔复习，才算真正掌握。</div>' : ''}
    <div id="acts"></div>
  `, { back: st.exit, focus: true });
  bindPeek();
  const acts = $('#acts');
  if (mastered) {
    acts.innerHTML = '<button class="btn big block green" id="fin">完成这个知识点</button>';
    $('#fin').onclick = () => tutorFinish(st, true);
  } else if (canRetry && !outOfRounds) {
    acts.innerHTML = `<button class="btn big block" id="retry">再答一次</button><button class="btn gray block mt" id="next">看解析，下一题</button>`;
    $('#retry').onclick = () => tutorQuestionView(st);
    $('#next').onclick = () => { $('details.exp')?.setAttribute('open', ''); tutorNext(st, r); };
  } else if (outOfRounds) {
    acts.innerHTML = '<button class="btn big block" id="fin">结束本知识点</button>';
    $('#fin').onclick = () => tutorFinish(st, false);
  } else {
    acts.innerHTML = '<button class="btn big block" id="next">下一题</button>';
    $('#next').onclick = () => tutorNext(st, r);
  }
}

async function tutorNext(st, r) {
  if (st.round >= st.maxRounds) return tutorFinish(st, false);
  st.attempt = 0; st.hints = [];
  if (r.nextQ) {
    st.q = r.nextQ; st.level = Math.max(1, Math.min(4, r.nextLevel));
    return tutorQuestionView(st);
  }
  loading(st.title, '正在出下一题…', { back: st.exit, focus: true });
  try {
    const text = await st.ask('请出下一题。只输出：<question level="级别数字">题目</question>');
    st.q = tag(text, 'question') || stripThink(text).trim();
    st.level = +tagAttr(text, 'question', 'level') || st.level;
    tutorQuestionView(st);
  } catch (e) { errorView(st.title, e, () => tutorNext(st, r), { back: st.exit, focus: true }); }
}

async function tutorSaveExit(st) {
  if (!st.answered) return;
  const p = st.point;
  Schedule.learnedFail(p);
  p.due = Date.now(); // 中途退出：今天就还能接着练
  p.history = [...(p.history || []), { t: Date.now(), kind: 'learn', result: 'exit' }];
  await DB.put('points', p);
}

async function tutorFinish(st, ok) {
  const p = st.point;
  Rest.session = null;
  if (ok) Schedule.learnedOk(p); else Schedule.learnedFail(p);
  p.history = [...(p.history || []), { t: Date.now(), kind: 'learn', result: ok ? 'pass' : 'fail', rounds: st.round }];
  await DB.put('points', p);
  const hasNext = st.idx + 1 < st.queue.length;
  const nextBtn = hasNext ? `<button class="btn big block" id="nextP">下一个知识点（${st.idx + 2}/${st.queue.length}）</button>` : '';

  if (ok) {
    view(st.title, `<div class="card center"><div style="font-size:48px">🎉</div><h2>「${esc(p.title)}」本轮过关</h2>
      <div class="muted">用了 ${st.round} 题。下次复习：<b>${fmtDate(p.due)}</b></div></div>
      ${nextBtn}<button class="btn gray block mt" id="home">回首页</button>`, { focus: !!hasNext });
  } else {
    loading(st.title, '正在总结这一轮的薄弱点…', { focus: true });
    let summary = '';
    try { summary = tag(await st.ask(Prompts.summary), 'summary'); } catch { summary = st.misconceptions.map(x => '- ' + x).join('\n'); }
    p.lastSummary = summary; await DB.put('points', p);
    view(st.title, `<div class="card"><h2>「${esc(p.title)}」今天先练到这里</h2>
      <div class="muted small">这个知识点有点难，很正常。明天会再练一次，先看看老师的小结：</div><div class="rich mt">${rich(summary || '（无）')}</div></div>
      ${nextBtn}<button class="btn ghost block mt" id="again">现在再练一轮</button><button class="btn gray block mt" id="home">回首页</button>`, { focus: !!hasNext });
    $('#again').onclick = () => runTutor([p.id]);
  }
  if (hasNext) $('#nextP').onclick = () => runTutor(st.queue, st.idx + 1);
  $('#home').onclick = () => goTab('home');
}

// ================= 复习 / 混合测验（每个知识点考 1 题） =================
async function startMixedQuiz() {
  const pts = (await DB.all('points')).filter(p => p.status !== 'new');
  // 薄弱的、错得多的、很久没考的，抽中概率更高；不同科目打乱交错
  const weighted = pts.map(p => ({ p, w: Math.random() * (1 + (p.wrongCount || 0) + (p.stage === 0 ? 2 : 0) + (p.exam ? 2 : 0) + Math.min(3, (Date.now() - (p.lastTested || p.createdAt)) / (7 * DAY))) }));
  const pick = weighted.sort((a, b) => b.w - a.w).slice(0, 8).map(x => x.p);
  pick.sort(() => Math.random() - 0.5);
  runQuiz(pick.map(p => p.id), 'quiz');
}

function runQuiz(ids, kind) {
  Rest.session = null;
  const st = { ids, kind, idx: 0, results: [] };
  st.name = kind === 'review' ? '复习' : '混合测验';
  st.exit = () => { if (st.results.length && !confirm('退出吗？已答的题会保存。')) return; goTab('home'); };
  quizAsk(st);
}

async function quizAsk(st) {
  if (st.idx >= st.ids.length) return quizEnd(st);
  const p = await DB.get('points', st.ids[st.idx]);
  if (!p) { st.idx++; return quizAsk(st); }
  const title = `${st.name} ${st.idx + 1}/${st.ids.length}`;
  st.title = title; st.point = p;
  st.msgs = [{ role: 'system', content: Prompts.tutorSystem(p) }, userMsg(Prompts.reviewQuestion(p.askedQs || []))];
  loading(title, `正在出题：${p.title}`, { back: st.exit, focus: true });
  try {
    const text = await chat(st.msgs);
    st.msgs.push({ role: 'assistant', content: stripThink(text) });
    st.q = tag(text, 'question') || stripThink(text).trim();
    st.level = +tagAttr(text, 'question', 'level') || 3;
    quizQuestionView(st);
  } catch (e) { errorView(title, e, () => quizAsk(st), { back: st.exit, focus: true }); }
}

function quizQuestionView(st) {
  const p = st.point;
  view(st.title, `<div class="card" style="padding:12px 16px"><div class="row"><span class="chip subj">${esc(p.subject)}</span>
      <b class="grow" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${st.kind === 'quiz' ? '（混合测验不显示知识点名）' : esc(p.title)}</b></div>
      <div class="progress"><div style="width:${st.idx / st.ids.length * 100}%"></div></div></div>
    <div class="card q"><div class="lvl">${st.level} 级 · ${LEVELS[st.level] || ''}</div><div class="rich">${rich(st.q)}</div></div>
    <div class="card" id="abox"></div>
    <button class="btn big block" id="submit">提交答案</button>
    <button class="btn gray block mt" id="giveup">不会，看解析</button>`, { back: st.exit, focus: true });
  restCheck();
  const box = answerBox($('#abox'));
  $('#submit').onclick = () => { const a = box.get(); if (!a.text && !a.image) { toast('先写答案，或拍下手写过程'); return; } quizEvaluate(st, a); };
  $('#giveup').onclick = () => quizEvaluate(st, { text: '（学生表示不会做）', image: null });
}

async function quizEvaluate(st, a) {
  const p = st.point;
  loading(st.title, 'AI 老师正在判卷…', { focus: true });
  let text;
  try {
    text = await chat([...st.msgs, userMsg(Prompts.evaluate(a.text, { next: false }), a.image ? [a.image] : [])]);
  } catch (e) { errorView(st.title, e, () => quizEvaluate(st, a), { back: st.exit, focus: true }); return; }
  const verdict = (tag(text, 'verdict').match(/correct|partial|wrong/i) || ['wrong'])[0].toLowerCase();
  const feedback = tag(text, 'feedback') || stripThink(text), explanation = tag(text, 'explanation'), misconception = tag(text, 'misconception');
  const before = pointStatus(p).label;
  if (st.kind === 'review') Schedule.reviewed(p, verdict); else Schedule.quizzed(p, verdict);
  p.lastTested = Date.now();
  p.askedQs = [...(p.askedQs || []), st.q].slice(-30);
  p.history = [...(p.history || []), { t: Date.now(), kind: st.kind, result: verdict }];
  await DB.put('points', p);
  await logAnswer(p, st.kind, verdict);
  if (verdict !== 'correct') {
    await DB.put('mistakes', { id: uid(), t: Date.now(), pointId: p.id, subject: p.subject, pointTitle: p.title,
      question: st.q, answer: a.text, answerImage: a.image, verdict, feedback, explanation, misconception, resolved: false });
  }
  st.results.push({ id: p.id, title: p.title, verdict });
  const after = pointStatus(p).label;
  const note = st.kind === 'review'
    ? (verdict === 'correct' ? `下次复习：${fmtDate(p.due)}${p.stage >= MASTER_STAGE ? '（已达到“已掌握”）' : ''}` : verdict === 'partial' ? '明天再考一次' : '放进“再练练”了，回首页随时可以练')
    : (verdict === 'wrong' ? '放进“再练练”了' : '');
  view(st.title, `<div class="card" style="padding:12px 16px"><span class="chip subj">${esc(p.subject)}</span> <b>${esc(p.title)}</b></div>
    <div class="verdict ${verdict}"><div class="v">${VERDICT_TEXT[verdict]}</div><div class="rich">${rich(feedback)}</div>
      ${explanation ? `<details class="exp" ${verdict === 'correct' ? '' : 'open'}><summary>标准答案与解析</summary><div class="rich mt">${rich(explanation)}</div></details>` : ''}</div>
    ${note ? `<div class="muted small center">${esc(note)}${before !== after ? `（${before} → ${after}）` : ''}</div>` : ''}
    <button class="btn big block mt" id="next">${st.idx + 1 < st.ids.length ? '下一题' : '查看结果'}</button>`, { back: st.exit, focus: true });
  $('#next').onclick = () => { st.idx++; quizAsk(st); };
}

function quizEnd(st) {
  const n = st.results.length, ok = st.results.filter(r => r.verdict === 'correct').length;
  const bad = st.results.filter(r => r.verdict !== 'correct');
  view(st.name + '结果', `<div class="card center"><div style="font-size:44px">${ok === n ? '🏆' : '📝'}</div>
    <h2>${n} 题答对 ${ok} 题</h2><div class="muted">正确率 ${n ? Math.round(ok / n * 100) : 0}%</div></div>
    ${bad.length ? `<div class="card"><h3>可以再练练的知识点</h3><div class="list">${bad.map(r => `<div class="item" data-id="${r.id}"><div class="grow t">${esc(r.title)}</div><span class="chip ${r.verdict === 'wrong' ? 'weak' : 'review'}">${r.verdict === 'wrong' ? '还差一点' : '对了一部分'}</span><span class="arrow">›</span></div>`).join('')}</div>
      <button class="btn block mt" id="drill">马上针对性练习这些</button></div>` : ''}
    <button class="btn gray block" id="home">回首页</button>`);
  $$('.list .item').forEach(el => el.onclick = () => runTutor([el.dataset.id]));
  const d = $('#drill'); if (d) d.onclick = () => runTutor(bad.map(r => r.id));
  $('#home').onclick = () => goTab('home');
}

// ================= 全部知识点 / 详情 =================
async function allPointsView(filter = '全部') {
  const points = (await DB.all('points')).sort((a, b) => b.createdAt - a.createdAt);
  const subjects = ['全部', ...new Set(points.map(p => p.subject))];
  const list = points.filter(p => filter === '全部' || p.subject === filter);
  view('全部知识点', `<div class="seg" id="f" style="margin-bottom:12px">${subjects.map(s => `<button class="${s === filter ? 'on' : ''}">${esc(s)}</button>`).join('')}</div>
    <div class="card">${list.length ? `<div class="list">${list.map(p => `<div class="item" data-id="${p.id}"><div class="grow"><div class="t">${esc(p.title)}</div>
      <div class="small muted">${examChip(p)}${esc(p.subject)} · ${chip(p)} ${p.stage >= 1 ? '· 下次复习 ' + fmtDate(p.due) : ''}</div></div><span class="arrow">›</span></div>`).join('')}</div>` : '<div class="muted center">还没有知识点</div>'}</div>`,
    { back: () => goTab('home') });
  $$('#f button').forEach(b => b.onclick = () => allPointsView(b.textContent));
  $$('.list .item').forEach(el => el.onclick = () => pointDetailView(el.dataset.id, () => allPointsView(filter)));
}

async function pointDetailView(id, back) {
  const p = await DB.get('points', id);
  if (!p) return back();
  const imgs = (await Promise.all((p.imageIds || []).map(i => DB.get('images', i)))).filter(Boolean);
  const hist = (p.history || []).slice(-10).reverse();
  view('知识点', `<div class="card"><div class="row"><span class="chip subj">${esc(p.subject)}</span>${chip(p)}</div>
      <h2 class="mt">${esc(p.title)}</h2><div class="muted small">下次复习：${p.stage >= 1 ? fmtDate(p.due) : '—'} · 复习阶段 ${p.stage}/${MASTER_STAGE} · 练过 ${(p.history || []).length} 次</div>
      <div class="rich mt">${rich(p.content)}</div>
      ${imgs.length ? `<div class="thumbs">${imgs.map(x => `<div class="thumb"><img src="${x.data}" data-full></div>`).join('')}</div>` : ''}</div>
    ${p.exam ? `<div class="card"><h3>📝 真题原题 ${examChip(p)}</h3><div class="rich">${rich(p.examQ)}</div></div>` : ''}
    ${p.lastSummary ? `<div class="card"><h3>上次的小结</h3><div class="rich small">${rich(p.lastSummary)}</div></div>` : ''}
    ${hist.length ? `<div class="card history"><h3>最近记录</h3>${hist.map(h => `<div class="h-item">${new Date(h.t).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
      · ${{ learn: '学习', review: '复习', quiz: '测验' }[h.kind] || h.kind} · ${{ pass: '过关', fail: '继续练', exit: '中途休息', correct: '答对', partial: '对了一部分', wrong: '还差一点' }[h.result] || h.result}</div>`).join('')}</div>` : ''}
    <button class="btn big block" id="study">针对性学习这个知识点</button>
    <button class="btn red block mt" id="del">删除这个知识点</button>`, { back });
  $$('img[data-full]').forEach(img => img.onclick = () => { const w = window.open(); if (w) w.document.write(`<img src="${img.src}" style="width:100%">`); });
  $('#study').onclick = () => runTutor([p.id]);
  $('#del').onclick = async () => {
    if (!confirm(`删除「${p.title}」？它的学习记录也会一起删掉，无法恢复。`)) return;
    await DB.del('points', p.id);
    for (const m of await DB.all('mistakes')) if (m.pointId === p.id) await DB.del('mistakes', m.id);
    toast('已删除'); back();
  };
}

// ================= 错题本 =================
async function mistakesView(filter = '全部', showResolved = false) {
  const all = (await DB.all('mistakes')).sort((a, b) => b.t - a.t);
  const subjects = ['全部', ...new Set(all.map(m => m.subject))];
  const list = all.filter(m => (filter === '全部' || m.subject === filter) && (showResolved || !m.resolved));
  view('错题本', `<div class="seg" id="f">${subjects.map(s => `<button class="${s === filter ? 'on' : ''}">${esc(s)}</button>`).join('')}</div>
    <label class="switch muted small"><span>显示已弄懂的题</span><input type="checkbox" id="sr" ${showResolved ? 'checked' : ''}></label>
    ${list.length ? list.map(m => `<div class="card" style="${m.resolved ? 'opacity:.55' : ''}">
      <div class="row small muted"><span class="chip subj">${esc(m.subject)}</span><span class="grow" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(m.pointTitle)}</span><span>${fmtDate(m.t)}</span></div>
      <div class="rich mt">${rich(m.question)}</div>
      ${m.misconception ? `<div class="small" style="color:var(--violet);margin-top:6px">卡在：${rich(m.misconception)}</div>` : ''}
      <details class="exp" style="background:#f8f9fb"><summary>我的答案 / 点评 / 解析</summary>
        <div class="small mt"><b>我的答案：</b>${rich(m.answer || '（只交了照片）')}</div>
        ${m.answerImage ? `<div class="thumbs"><div class="thumb"><img src="${m.answerImage}"></div></div>` : ''}
        <div class="small mt"><b>老师点评：</b>${rich(m.feedback)}</div>
        <div class="small mt"><b>标准答案与解析：</b>${rich(m.explanation)}</div></details>
      <div class="btns"><button class="btn sm gray" data-r="${m.id}">${m.resolved ? '标为没弄懂' : '已弄懂'}</button><button class="btn sm ghost" data-p="${m.pointId}">练这个知识点</button></div>
    </div>`).join('') : `<div class="card muted center">${all.length ? '这里的错题都弄懂了 👍' : '还没有错题。没答全对的题会自动收进来，方便以后回看。'}</div>`}`);
  $$('#f button').forEach(b => b.onclick = () => mistakesView(b.textContent, showResolved));
  $('#sr').onchange = e => mistakesView(filter, e.target.checked);
  $$('[data-r]').forEach(b => b.onclick = async () => {
    const m = all.find(x => x.id === b.dataset.r); m.resolved = !m.resolved; await DB.put('mistakes', m); mistakesView(filter, showResolved);
  });
  $$('[data-p]').forEach(b => b.onclick = async () => {
    if (await DB.get('points', b.dataset.p)) runTutor([b.dataset.p]); else toast('这个知识点已被删除');
  });
}

// ================= 报告 =================
async function reportView() {
  const [points, log] = await Promise.all([DB.all('points'), DB.all('log')]);
  const count = k => points.filter(p => pointStatus(p).key === k).length;
  const days = [...Array(14)].map((_, i) => startOfDay() - (13 - i) * DAY);
  const perDay = days.map(d => { const l = log.filter(x => x.t >= d && x.t < d + DAY); return { d, n: l.length, ok: l.filter(x => x.verdict === 'correct').length }; });
  const maxN = Math.max(1, ...perDay.map(x => x.n));
  const last7 = log.filter(x => x.t >= startOfDay() - 6 * DAY);
  const acc7 = last7.length ? Math.round(last7.filter(x => x.verdict === 'correct').length / last7.length * 100) : null;
  // 本周收获：只增不减的进步记录
  const weekAgo = Date.now() - 7 * DAY;
  const passedWeek = points.filter(p => (p.history || []).some(h => h.t >= weekAgo && (h.result === 'pass' || (h.kind === 'review' && h.result === 'correct')))).length;
  const answeredWeek = last7.length;
  // 以前没答对、后来答对了的知识点
  const turned = points.filter(p => {
    const hs = log.filter(x => x.pointId === p.id).sort((a, b) => a.t - b.t);
    const firstBad = hs.findIndex(x => x.verdict !== 'correct');
    return firstBad >= 0 && hs.slice(firstBad + 1).some(x => x.verdict === 'correct' && x.t >= Date.now() - 14 * DAY);
  });
  const subjects = [...new Set(points.map(p => p.subject))];
  const subjRows = subjects.map(s => {
    const ps = points.filter(p => p.subject === s), ls = log.filter(x => x.subject === s);
    return `<tr><td>${esc(s)}</td><td>${ps.length}</td><td>${ps.filter(p => pointStatus(p).key === 'mastered').length}</td><td>${ps.filter(p => pointStatus(p).key === 'weak').length}</td><td>${ls.length ? Math.round(ls.filter(x => x.verdict === 'correct').length / ls.length * 100) + '%' : '—'}</td></tr>`;
  }).join('');
  const exams = points.filter(p => p.exam);
  const examPassed = exams.filter(p => p.stage >= 1).length;
  const weakest = points.filter(p => (p.wrongCount || 0) > 0).sort((a, b) => b.wrongCount - a.wrongCount).slice(0, 5);
  const usage = JSON.parse(localStorage.getItem('usage') || '{}')[new Date().toISOString().slice(0, 7)] || { calls: 0, input: 0, output: 0 };
  const dueN = points.filter(isDue).length;

  view('学习报告', `
    <div class="card"><div class="stats">
      <div><div class="n" style="color:var(--green)">${count('mastered')}</div><div class="l">已掌握</div></div>
      <div><div class="n" style="color:var(--orange)">${count('review')}</div><div class="l">巩固中</div></div>
      <div><div class="n" style="color:var(--violet)">${count('weak')}</div><div class="l">再练练</div></div>
      <div><div class="n" style="color:var(--sub)">${count('new')}</div><div class="l">新内容</div></div></div>
      <div class="muted small mt">“已掌握”= 隔了 15 天以上复习还能答对。今天待复习 <b>${dueN}</b> 个。${exams.length ? `<br>📝 真题考点 <b>${exams.length}</b> 个，已过关 <b>${examPassed}</b> 个。` : ''}</div></div>
    <div class="card"><h3>🌱 这一周的收获</h3>
      <div class="muted small">这周答了 <b>${answeredWeek}</b> 道题，<b>${passedWeek}</b> 个知识点过关或复习通过${acc7 === null ? '' : `，正确率 <b>${acc7}%</b>`}。</div>
      ${turned.length ? `<div class="small mt"><b>以前没答对、后来答对了：</b></div><div class="small">${turned.slice(0, 8).map(p => '✔︎ ' + esc(p.title)).join('<br>')}</div>` : ''}</div>
    <div class="card"><h3>近 14 天答题数</h3><div class="muted small"><span style="color:var(--green)">■</span> 答对 <span style="color:var(--blue)">■</span> 还差一点</div>
      <div class="bars">${perDay.map(x => `<div class="b" title="${x.n}"><i style="height:${(x.n - x.ok) / maxN * 90}%"></i><i class="c" style="height:${x.ok / maxN * 90}%;border-radius:0"></i><small>${new Date(x.d).getDate()}</small></div>`).join('')}</div></div>
    ${subjects.length ? `<div class="card"><h3>各科情况</h3><table class="t"><tr><th>科目</th><th>知识点</th><th>已掌握</th><th>再练练</th><th>正确率</th></tr>${subjRows}</table></div>` : ''}
    ${weakest.length ? `<div class="card"><h3>多练几次会更稳的知识点</h3><div class="list">${weakest.map(p => `<div class="item" data-id="${p.id}"><div class="grow"><div class="t">${esc(p.title)}</div><div class="small muted">${esc(p.subject)} · ${chip(p)}</div></div><span class="arrow">›</span></div>`).join('')}</div></div>` : ''}
    <div class="card"><h3>本月 AI 用量</h3><div class="muted small">调用 ${usage.calls} 次 · 输入 ${(usage.input / 1000).toFixed(0)}k 字元(token) · 输出 ${(usage.output / 1000).toFixed(0)}k。实际花费以厂商账单为准。</div></div>
  `);
  $$('.list .item').forEach(el => el.onclick = () => pointDetailView(el.dataset.id, reportView));
}

// ================= 设置 =================
function settingsView(msg) {
  const S = Settings.get();
  const pid = S.provider, P = PROVIDERS[pid] || PROVIDERS.custom, C = S.configs[pid] || {};
  const curModel = C.model || P.model || '';
  const customModel = !P.models.some(([id]) => id === curModel);
  const L = Lock.get();
  view('设置', `
    ${msg ? `<div class="${msg.ok ? 'ok' : 'err'}">${esc(msg.text)}</div>` : ''}
    <div class="card"><h2>AI 接口</h2>
      <label class="f">用哪家</label>
      <select id="prov">${Object.entries(PROVIDERS).map(([k, v]) => `<option value="${k}" ${k === pid ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select>
      <div class="muted small mt">${esc(P.note)}${P.keyUrl ? ` 密钥在这里申请：<a href="${P.keyUrl}" target="_blank" rel="noopener">${esc(P.keyUrl.replace(/^https:\/\//, ''))}</a>` : ''}</div>
      <label class="f">API 密钥（只保存在这台手机上）</label><input type="password" id="key" value="${esc(C.key || '')}" placeholder="sk-..." autocomplete="off">
      <label class="f">模型</label>
      <select id="modelSel">${P.models.map(([id, label]) => `<option value="${esc(id)}" ${id === curModel ? 'selected' : ''}>${esc(label)}</option>`).join('')}
        <option value="__custom" ${customModel ? 'selected' : ''}>其他（手动填写模型名）</option></select>
      <input type="text" id="model" value="${esc(customModel ? curModel : '')}" placeholder="填写模型名" autocapitalize="off" autocorrect="off" spellcheck="false" style="margin-top:8px" ${customModel ? '' : 'hidden'}>
      <details ${pid === 'custom' ? 'open' : ''} style="margin-top:10px"><summary class="muted small">高级：接口地址（一般不用改）</summary>
        <input type="text" id="base" value="${esc(C.base || P.base)}" placeholder="https://..." autocapitalize="off" autocorrect="off" spellcheck="false" style="margin-top:8px"></details>
      <label class="switch"><span>深度思考模式<br><span class="muted small">判卷更准，但每题多等 10～30 秒，费用更高</span></span><input type="checkbox" id="think" ${S.thinking ? 'checked' : ''} style="width:22px;height:22px"></label>
      <button class="btn block" id="save">保存</button>
      <div class="btns"><button class="btn ghost" id="test">测试连接</button><button class="btn ghost" id="testImg">测试识图</button></div>
      <input type="file" accept="image/*" class="hidden-input" id="testFile"></div>
    <div class="card"><h2>学习设置</h2>
      <label class="f">每个知识点最多问几题（3～12）</label><input type="number" id="rounds" min="3" max="12" value="${S.maxRounds}">
      <label class="f">怎么称呼你</label><input type="text" id="nickname" value="${esc(S.nickname || '孜然')}">
      <label class="f">报考院校和专业（AI 按这个出题）</label><input type="text" id="major" value="${esc(S.major || '')}">
      <label class="f">科目（用逗号分隔）</label><input type="text" id="subjects" value="${esc(S.subjects.join('，'))}">
      <button class="btn block mt" id="save2">保存</button></div>
    <div class="card"><h2>🔒 面容 ID 锁</h2>
      <div class="muted small">打开后，每次进入 App（或离开超过 3 分钟再回来）都要先刷脸。同时要设一个备用数字密码，面容识别不了时用。</div>
      ${L.enabled ? `<div class="ok mt mb0">已开启${L.credId ? '（面容 ID + 备用密码）' : '（仅备用密码）'}</div>
        <div class="btns"><button class="btn gray" id="lockTest">试一下解锁</button><button class="btn red" id="lockOff">关闭</button></div>`
      : `<button class="btn block mt" id="lockOn">开启面容 ID 锁</button>`}</div>
    <div class="card"><h2>数据备份</h2><div class="muted small">所有记录只存在这台手机上。建议每周导出一次备份，换手机或清理浏览器数据前务必导出。备份里不含 API 密钥。</div>
      <div class="btns"><button class="btn ghost" id="exp">导出备份</button><button class="btn ghost" id="imp">导入备份</button></div>
      <input type="file" accept=".json,application/json" class="hidden-input" id="impFile">
      <button class="btn red block mt" id="wipe">清空所有学习数据</button></div>
    <div class="muted small center">Cumin · 考研问学 v${APP_VERSION}</div>
  `);
  const collect = () => {
    const s = Settings.get();
    const sel = $('#modelSel').value;
    s.configs[pid] = { key: $('#key').value.trim(), model: sel === '__custom' ? $('#model').value.trim() : sel, base: $('#base').value.trim() };
    s.major = $('#major').value.trim();
    s.nickname = $('#nickname').value.trim() || '孜然';
    s.thinking = $('#think').checked;
    s.maxRounds = Math.max(3, Math.min(12, +$('#rounds').value || 6));
    const subs = $('#subjects').value.split(/[,，、\s]+/).map(x => x.trim()).filter(Boolean);
    if (subs.length) s.subjects = [...new Set(subs)];
    Settings.save(s);
  };
  $('#modelSel').onchange = e => { const m = $('#model'); m.hidden = e.target.value !== '__custom'; if (!m.hidden) m.focus(); };
  const lo = $('#lockOn'); if (lo) lo.onclick = () => Lock.setup();
  const lf = $('#lockOff'); if (lf) lf.onclick = async () => { if (await Lock.verify('关闭面容 ID 锁前，先验证一次')) { Lock.disable(); settingsView({ ok: true, text: '已关闭面容 ID 锁' }); } };
  const lt = $('#lockTest'); if (lt) lt.onclick = () => Lock.show();
  $('#prov').onchange = e => { collect(); const s = Settings.get(); s.provider = e.target.value; Settings.save(s); settingsView(); };
  $('#save').onclick = $('#save2').onclick = () => { collect(); toast('已保存'); };
  $('#test').onclick = async () => {
    collect(); const b = $('#test'); b.disabled = true; b.textContent = '测试中…';
    try { const t = await chat([userMsg('请只回复两个字：你好')], { maxTokens: 50 }); settingsView({ ok: true, text: '✅ 连接成功，AI 回复：' + stripThink(t).trim().slice(0, 60) }); }
    catch (e) { settingsView({ ok: false, text: e.message }); }
  };
  $('#testImg').onclick = () => { collect(); $('#testFile').click(); };
  $('#testFile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const b = $('#testImg'); b.disabled = true; b.textContent = '识别中…';
    try {
      const img = await compressImage(f);
      const t = await chat([userMsg('用一两句话说说这张图片里是什么内容。', [img])], { maxTokens: 300 });
      settingsView({ ok: true, text: '✅ 能识图。AI 说：' + stripThink(t).trim().slice(0, 150) });
    } catch (err) { settingsView({ ok: false, text: err.message + '（如果是 400 错误，多半是这个模型不支持看图，请换带 vl / vision 的模型）' }); }
  };
  $('#exp').onclick = exportBackup;
  $('#imp').onclick = () => $('#impFile').click();
  $('#impFile').onchange = e => { const f = e.target.files[0]; if (f) importBackup(f); };
  $('#wipe').onclick = async () => {
    if (!confirm('清空所有知识点、错题和学习记录？此操作无法恢复。建议先导出备份。')) return;
    if (!confirm('再确认一次：真的全部删除？')) return;
    for (const s of DB.STORES) await DB.clear(s);
    toast('已清空'); settingsView();
  };
}

async function exportBackup() {
  const data = { app: 'kaoyan-tutor', version: 1, exportedAt: new Date().toISOString() };
  for (const s of DB.STORES) data[s] = await DB.all(s);
  const s = Settings.get(); data.settings = { ...s, configs: Object.fromEntries(Object.entries(s.configs).map(([k, v]) => [k, { ...v, key: '' }])) };
  const name = `Cumin备份-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([JSON.stringify(data)], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

async function importBackup(file) {
  try {
    const data = JSON.parse(await file.text());
    if (data.app !== 'kaoyan-tutor') throw new Error('不是本 App 的备份文件');
    if (!confirm(`导入 ${data.points?.length || 0} 个知识点、${data.mistakes?.length || 0} 道错题？同一条记录会被备份里的版本覆盖。`)) return;
    for (const s of DB.STORES) for (const x of data[s] || []) await DB.put(s, x);
    if (data.settings) {
      const cur = Settings.get();
      const merged = { ...data.settings, configs: { ...data.settings.configs } };
      for (const k of Object.keys(cur.configs)) merged.configs[k] = { ...(merged.configs[k] || {}), key: cur.configs[k].key };
      Settings.save(merged);
    }
    settingsView({ ok: true, text: '✅ 导入完成' });
  } catch (e) { settingsView({ ok: false, text: '导入失败：' + e.message }); }
}

// ================= 启动 =================
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
goTab(Settings.current().key ? 'home' : 'settings');
Lock.guard();
