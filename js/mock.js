// ================= 模拟卷 =================
// 按广州大学应用心理专硕 2026 年 347 真题的结构出原创模拟题（满分 300）
// 单选 50×2 · 名词解释 8×5 · 简答 5×12 · 论述 3×20 · 研究设计 1×40

const MOCK_SUBJ = {
  普: { name: '普通心理学', book: '彭聃龄、陈宝国《普通心理学》第6版' },
  西: { name: '西方心理学史', book: '叶浩生《西方心理学的历史与体系》第2版' },
  研: { name: '心理与教育研究方法', book: '董奇《心理与教育研究方法》，并涉及实验心理学、心理测量学' },
  统: { name: '心理统计学', book: '张厚粲、徐建平《现代心理与教育统计学》' },
};
const MOCK_PRESETS = {
  quick: { name: '小测', desc: '42 分 · 约 30 分钟', parts: [['单选', 2, { 普: 4, 西: 1, 研: 2, 统: 3 }], ['名词解释', 5, { 普: 1, 研: 1 }], ['简答', 12, { 统: 1 }]] },
  mc: { name: '单选专练', desc: '20 道单选 · 40 分 · 约 20 分钟', parts: [['单选', 2, { 普: 8, 西: 2, 研: 5, 统: 5 }]] },
  design: { name: '研究设计专练', desc: '1 道 · 40 分 · 约 30 分钟', parts: [['研究设计', 40, { 研: 1 }]] },
  half: { name: '半套卷', desc: '154 分 · 约 1.5 小时', parts: [['单选', 2, { 普: 10, 西: 2, 研: 6, 统: 7 }], ['名词解释', 5, { 普: 2, 研: 1, 统: 1 }], ['简答', 12, { 普: 1, 统: 1 }], ['论述', 20, { 西: 1 }], ['研究设计', 40, { 研: 1 }]] },
  full: { name: '整套模拟卷', desc: '300 分 · 约 3 小时 · 可以分几次做完', parts: [['单选', 2, { 普: 20, 西: 4, 研: 12, 统: 14 }], ['名词解释', 5, { 普: 4, 研: 2, 统: 2 }], ['简答', 12, { 普: 2, 研: 1, 统: 2 }], ['论述', 20, { 西: 1, 研: 1, 统: 1 }], ['研究设计', 40, { 研: 1 }]] },
};
const MOCK_ORDER = ['quick', 'mc', 'design', 'half', 'full'];

// ---------- 提示词 ----------
function mockStudied(subjName) {
  return (mockStudied.cache || []).filter(p => p.subject === subjName || subjName.includes(p.subject) || p.subject.includes(subjName)).map(p => p.title).slice(0, 12);
}
function mockGenMC(key, n, part, parts) {
  const S = MOCK_SUBJ[key], st = mockStudied(S.name);
  return `你是广州大学应用心理专硕 347 心理学专业综合的命题老师。请出 ${n} 道【${S.name}】单项选择题（每题 2 分，四选一）。
参考教材：${S.book}。
要求：
- 难度接近考研真题，以基础知识的识记与理解为主，但提问方式要灵活。
- ${parts > 1 ? `这是第 ${part} 组（共 ${parts} 组），请侧重该科第 ${part}/${parts} 部分的章节，` : ''}覆盖不同章节，不要集中在同一个知识点。
- 干扰项要有迷惑性；正确答案在 A、B、C、D 中分布均匀。
- 必须是你原创的题，不要照抄任何真题或辅导书原题。${st.length ? `\n- 可以适当（不必全部）涉及学生学过的这些知识点：${st.join('、')}。` : ''}
公式用 LaTeX（$...$）。严格按下面的格式输出 ${n} 道，不要输出其他内容：
<mc><stem>题干</stem><a>选项A</a><b>选项B</b><c>选项C</c><d>选项D</d><key>正确选项字母</key><why>简短解析：为什么选它、其他选项错在哪</why><topic>考点（15 字以内）</topic></mc>`;
}
function mockGenSQ(key, type, n, score) {
  const S = MOCK_SUBJ[key], st = mockStudied(S.name);
  const extra = {
    名词解释: '名词解释要选该科的核心概念，评分要点写清楚 2～4 个采分点。',
    简答: '简答题要求分点作答，评分要点列出各要点及分值。',
    论述: '论述题要求“理论内容 + 评价 + 联系实际应用”，评分要点分层列出。',
    研究设计: '研究设计题给出一个具体的研究情境，并分 4～6 个小问提出明确要求（如研究假设、设计类型及理由、自变量与因变量及操作定义、无关变量控制、数据分析方法、预期结果），评分要点按小问分配分值。',
  }[type] || '';
  return `你是广州大学应用心理专硕 347 心理学专业综合的命题老师。请出 ${n} 道【${S.name}】${type}题（每题 ${score} 分）。
参考教材：${S.book}。
要求：难度接近考研真题；${extra}必须是你原创的题，不要照抄任何真题或辅导书原题。${n > 1 ? '各题考不同章节。' : ''}${st.length ? `可以适当涉及学生学过的这些知识点：${st.join('、')}。` : ''}
公式用 LaTeX（$...$）。严格按下面的格式输出 ${n} 道，不要输出其他内容：
<sq><stem>题目</stem><rubric>评分要点及分值分配（合计 ${score} 分）</rubric><answer>参考答案</answer><topic>考点（15 字以内）</topic></sq>`;
}
function mockGradeSystem(subject) {
  return `你是广州大学应用心理专硕 347 心理学专业综合的阅卷老师，科目：${subject}。${examLine(subject)}
【判分】严格按评分要点逐点给分，可以给半分；没写到的要点不给分；只有结论、没有展开的，按要点酌情扣分。
【点评语气】学生叫“${nick()}”。先说她拿到分的地方，再说还差哪些要点（只说缺了哪一类，例如“没写操作定义”）。不要用“不得分”“完全错误”“太差”这类否定整个人或整个答案的话，平和、具体、简短。
只输出要求的标签。`;
}
function mockGradeUser(it) {
  return `题型：${it.type}（满分 ${it.score} 分）
题目：${it.stem}
评分要点：${it.rubric}
参考答案：${it.answer}

学生作答（如附有照片，照片是学生的手写作答，以照片为准）：
${it.resp?.text || '（只交了照片）'}

只输出：
<score>得分数字</score>
<feedback>点评</feedback>`;
}

// ---------- 工具 ----------
async function pool(tasks, limit, onDone) {
  const out = new Array(tasks.length); let i = 0, done = 0;
  const worker = async () => { while (i < tasks.length) { const k = i++; out[k] = await tasks[k](); onDone && onDone(++done, tasks.length); } };
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return out;
}
function fmtDur(ms) { const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60; return m >= 60 ? `${Math.floor(m / 60)} 小时 ${m % 60} 分` : `${m} 分 ${String(s).padStart(2, '0')} 秒`; }
function mockMax(ex) { return ex.items.reduce((a, it) => a + it.score, 0); }
function answered(it) { return it.type === '单选' ? !!it.resp?.choice : !!(it.resp?.text || it.resp?.image); }
async function mockSave(ex) { await DB.put('exams', ex); }

// ---------- 首页 ----------
async function mockHomeView() {
  const exams = (await DB.all('exams')).sort((a, b) => b.createdAt - a.createdAt);
  const doing = exams.find(e => e.status === 'doing');
  const done = exams.filter(e => e.status === 'done');
  view('模拟卷', `
    ${doing ? `<div class="card"><h2>📄 上次没做完的${esc(doing.title)}</h2><div class="muted small">已答 ${doing.items.filter(answered).length}/${doing.items.length} 题 · 用时 ${fmtDur(doing.elapsed || 0)}</div>
      <div class="btns"><button class="btn" id="resume">接着做</button><button class="btn gray" id="drop">不要了</button></div></div>` : ''}
    <div class="muted small" style="margin:0 4px 10px">按广州大学 347 心理学专业综合 2026 年真题的题型和分值比例出题。题目由 AI 原创，不是原题。可以随时退出，进度自动保存。</div>
    ${MOCK_ORDER.map(k => `<div class="card mock-pick" data-k="${k}"><div class="row"><div class="grow"><b>${MOCK_PRESETS[k].name}</b><div class="muted small">${MOCK_PRESETS[k].desc}</div></div><span class="arrow">›</span></div></div>`).join('')}
    ${done.length ? `<div class="card"><h3>做过的模拟卷</h3><div class="list">${done.slice(0, 20).map(e => `<div class="item" data-id="${e.id}"><div class="grow"><div class="t">${esc(e.title)}</div><div class="small muted">${fmtDate(e.createdAt)} · 用时 ${fmtDur(e.elapsed || 0)}</div></div><b>${e.got}/${mockMax(e)}</b><span class="arrow">›</span></div>`).join('')}</div></div>` : ''}
  `, { back: () => goTab('home') });
  $$('.mock-pick').forEach(el => el.onclick = () => {
    if (doing && !confirm('还有一份没做完的模拟卷，开始新的会把它丢掉。确定吗？')) return;
    if (doing) DB.del('exams', doing.id);
    mockGenerate(el.dataset.k);
  });
  if (doing) {
    $('#resume').onclick = () => mockExamView(doing, doing.cur || 0);
    $('#drop').onclick = async () => { if (confirm('丢掉这份没做完的模拟卷？')) { await DB.del('exams', doing.id); mockHomeView(); } };
  }
  $$('.list .item').forEach(el => el.onclick = async () => mockResultView(await DB.get('exams', el.dataset.id)));
}

// ---------- 出题 ----------
async function mockGenerate(presetKey) {
  const P = MOCK_PRESETS[presetKey];
  mockStudied.cache = await DB.all('points');
  const tasks = [];
  const slots = []; // 记录每个任务对应的位置，保证题目顺序和真题一致
  P.parts.forEach(([type, score, dist], pi) => {
    for (const [key, n] of Object.entries(dist)) {
      if (type === '单选') {
        const groups = Math.ceil(n / 8);
        for (let g = 1; g <= groups; g++) {
          const m = Math.round(n / groups * g) - Math.round(n / groups * (g - 1));
          slots.push({ pi, key, type, score, n: m });
          tasks.push(() => mockCall(mockGenMC(key, m, g, groups), 5000));
        }
      } else {
        slots.push({ pi, key, type, score, n });
        tasks.push(() => mockCall(mockGenSQ(key, type, n, score), type === '研究设计' || type === '论述' ? 5000 : 3500));
      }
    }
  });
  view('出题中', `<div class="card loading"><div class="spinner"></div><div>AI 正在出${esc(P.name)}…</div><div class="small" id="prog">0/${tasks.length} 组</div><div class="small muted mt">整套卷大约需要 1 分钟</div></div>`, { focus: true });
  const results = await pool(tasks, 5, (d, t) => { const e = $('#prog'); if (e) e.textContent = `${d}/${t} 组`; });
  const items = [];
  let failed = 0;
  slots.forEach((sl, i) => {
    const text = results[i];
    if (!text) { failed++; return; }
    if (sl.type === '单选') {
      for (const x of tagsAll(text, 'mc').slice(0, sl.n)) {
        const key = (tag(x, 'key').match(/[ABCD]/i) || [''])[0].toUpperCase();
        const options = { A: tag(x, 'a'), B: tag(x, 'b'), C: tag(x, 'c'), D: tag(x, 'd') };
        if (!key || !tag(x, 'stem') || Object.values(options).some(v => !v)) continue;
        // 打乱选项顺序，避免 AI 出的答案扎堆在某个字母上（解析里提到的字母一起换掉）
        const letters = ['A', 'B', 'C', 'D'], perm = [...letters].sort(() => Math.random() - 0.5);
        const shuffled = {}; letters.forEach((L, i) => { shuffled[L] = options[perm[i]]; });
        const newOf = old => letters[perm.indexOf(old)];
        const why = tag(x, 'why').replace(/(?<![A-Za-z])([ABCD])(?=[项选.、．\s,，。；;）)]|$)/g, m => newOf(m));
        items.push({ pi: sl.pi, type: '单选', subject: MOCK_SUBJ[sl.key].name, score: sl.score, stem: tag(x, 'stem'), options: shuffled, key: newOf(key), why, topic: tag(x, 'topic') });
      }
    } else {
      for (const x of tagsAll(text, 'sq').slice(0, sl.n)) {
        if (!tag(x, 'stem')) continue;
        items.push({ pi: sl.pi, type: sl.type, subject: MOCK_SUBJ[sl.key].name, score: sl.score, stem: tag(x, 'stem'), rubric: tag(x, 'rubric'), answer: tag(x, 'answer'), topic: tag(x, 'topic') });
      }
    }
  });
  items.sort((a, b) => a.pi - b.pi);
  if (!items.length) {
    errorView('出题失败', new AIError('AI 没能出好题目，可能是网络或接口问题，请稍后重试。'), () => mockGenerate(presetKey), { back: mockHomeView });
    return;
  }
  const ex = { id: uid(), preset: presetKey, title: P.name, status: 'doing', createdAt: Date.now(), elapsed: 0, cur: 0, items };
  await mockSave(ex);
  if (failed) toast(`有 ${failed} 组题没出成功，这份卷子少了几道题`, 3500);
  mockExamView(ex, 0);
}
async function mockCall(prompt, maxTokens) {
  for (let t = 0; t < 2; t++) {
    try { return await chat([userMsg(prompt)], { maxTokens, temperature: 0.7 }); } catch (e) { if (t === 1) return null; }
  }
}

// ---------- 答题 ----------
let mockTick = null;
function mockExamView(ex, idx) {
  idx = Math.max(0, Math.min(ex.items.length - 1, idx));
  ex.cur = idx;
  const it = ex.items[idx];
  const n = ex.items.length, nDone = ex.items.filter(answered).length;
  view(ex.title, `
    <div class="card" style="padding:10px 14px"><div class="row small"><span class="grow">已答 <b>${nDone}</b>/${n}</span><span>⏱ <span id="mockTimer">${fmtDur(ex.elapsed || 0)}</span></span>
      <button class="btn sm green" id="hand">交卷</button></div>
      <details class="mt"><summary class="muted small">题目列表（点题号跳转）</summary><div class="qgrid">${ex.items.map((x, i) => `<button data-i="${i}" class="${i === idx ? 'cur' : ''} ${answered(x) ? 'done' : ''}">${i + 1}</button>`).join('')}</div></details></div>
    <div class="card q"><div class="lvl">第 ${idx + 1} 题 · ${esc(it.type)} · ${it.score} 分 · ${esc(it.subject)}</div><div class="rich">${rich(it.stem)}</div></div>
    ${it.type === '单选'
      ? `<div class="opts">${['A', 'B', 'C', 'D'].map(k => `<button class="opt ${it.resp?.choice === k ? 'on' : ''}" data-k="${k}"><b>${k}</b><span class="rich">${rich(it.options[k])}</span></button>`).join('')}</div>`
      : '<div class="card" id="abox"></div>'}
    <div class="btns"><button class="btn gray" id="prev" ${idx === 0 ? 'disabled' : ''}>上一题</button><button class="btn" id="next">${idx === n - 1 ? '检查一遍' : '下一题'}</button></div>
    <button class="btn ghost block mt" id="pause">先存着，下次接着做</button>
  `, { back: () => pause(), focus: true });

  let box = null;
  if (it.type !== '单选') {
    box = answerBox($('#abox'));
    if (it.resp?.text) $('#ans').value = it.resp.text;
    if (it.resp?.image) box.setImage(it.resp.image);
  }
  const collect = () => { if (box) { const a = box.get(); it.resp = (a.text || a.image) ? a : null; } };
  const go = async i => { collect(); await mockSave(ex); mockExamView(ex, i); };
  const pause = async () => { collect(); await mockSave(ex); clearInterval(mockTick); goTab('home'); toast('已保存，下次在“模拟卷”里接着做'); };

  $$('.opt').forEach(b => b.onclick = async () => {
    it.resp = { choice: b.dataset.k }; await mockSave(ex);
    $$('.opt').forEach(x => x.classList.toggle('on', x === b));
    if (idx < n - 1) setTimeout(() => mockExamView(ex, idx + 1), 250);
  });
  $('#prev').onclick = () => go(idx - 1);
  $('#next').onclick = () => (idx === n - 1 ? (collect(), mockSave(ex).then(() => mockCheckView(ex))) : go(idx + 1));
  $('#pause').onclick = pause;
  $$('.qgrid button').forEach(b => b.onclick = () => go(+b.dataset.i));
  $('#hand').onclick = () => { collect(); mockSave(ex).then(() => mockCheckView(ex)); };

  clearInterval(mockTick);
  let last = Date.now();
  mockTick = setInterval(() => {
    const el = $('#mockTimer');
    if (!el) { clearInterval(mockTick); return; }
    const now = Date.now();
    if (!document.hidden) ex.elapsed = (ex.elapsed || 0) + (now - last);
    last = now;
    el.textContent = fmtDur(ex.elapsed);
    if (Math.round(ex.elapsed / 1000) % 30 === 0) mockSave(ex);
  }, 1000);
}

function mockCheckView(ex) {
  clearInterval(mockTick);
  const left = ex.items.map((x, i) => [x, i]).filter(([x]) => !answered(x));
  view('交卷', `<div class="card center"><h2>${left.length ? `还有 ${left.length} 道没答` : '全部答完了 👍'}</h2>
      <div class="muted small">${left.length ? '没答的题按 0 分算。也可以先存着，以后再做。' : `用时 ${fmtDur(ex.elapsed || 0)}`}</div>
      ${left.length ? `<div class="qgrid mt">${left.map(([, i]) => `<button data-i="${i}">${i + 1}</button>`).join('')}</div>` : ''}</div>
    <button class="btn big block green" id="submit">交卷，开始判分</button>
    <button class="btn gray block mt" id="back">回去再看看</button>`, { back: () => mockExamView(ex, ex.cur), focus: true });
  $$('.qgrid button').forEach(b => b.onclick = () => mockExamView(ex, +b.dataset.i));
  $('#back').onclick = () => mockExamView(ex, ex.cur);
  $('#submit').onclick = () => mockGrade(ex);
}

// ---------- 判分 ----------
async function mockGrade(ex) {
  const subj = ex.items.filter(it => it.type !== '单选');
  for (const it of ex.items) if (it.type === '单选') it.got = it.resp?.choice === it.key ? it.score : 0;
  const todo = subj.filter(it => answered(it) && it.got == null);
  for (const it of subj) if (!answered(it)) { it.got = 0; it.feedback = '这道题没有作答。'; }
  view('判分中', `<div class="card loading"><div class="spinner"></div><div>AI 老师正在批改主观题…</div><div class="small" id="prog">0/${todo.length}</div></div>`, { focus: true });
  let fail = 0;
  await pool(todo.map(it => async () => {
    try {
      const text = await chat([{ role: 'system', content: mockGradeSystem(it.subject) }, userMsg(mockGradeUser(it), it.resp.image ? [it.resp.image] : [])], { maxTokens: 1500, temperature: 0.2 });
      const sc = parseFloat((tag(text, 'score').match(/[\d.]+/) || ['0'])[0]);
      it.got = Math.max(0, Math.min(it.score, isNaN(sc) ? 0 : Math.round(sc * 2) / 2));
      it.feedback = tag(text, 'feedback') || stripThink(text);
    } catch (e) { fail++; }
  }), 4, (d, t) => { const e = $('#prog'); if (e) e.textContent = `${d}/${t}`; });
  if (fail) {
    await mockSave(ex);
    errorView('判分没完成', new AIError(`有 ${fail} 道主观题没判完（网络或接口问题）。已判的分数都保存了，点“重试”接着判。`), () => mockGrade(ex), { back: mockHomeView, focus: true });
    return;
  }
  ex.got = ex.items.reduce((a, it) => a + (it.got || 0), 0);
  ex.status = 'done'; ex.doneAt = Date.now();
  await mockSave(ex);
  mockResultView(ex);
}

// ---------- 结果 ----------
function mockResultView(ex) {
  const max = mockMax(ex);
  const group = keyFn => {
    const m = new Map();
    for (const it of ex.items) { const k = keyFn(it); const g = m.get(k) || { got: 0, max: 0 }; g.got += it.got || 0; g.max += it.score; m.set(k, g); }
    return [...m.entries()];
  };
  const bySec = group(it => it.type), bySub = group(it => it.subject);
  const best = bySub.filter(([, g]) => g.max >= 10).sort((a, b) => b[1].got / b[1].max - a[1].got / a[1].max)[0];
  const lost = ex.items.filter(it => (it.got || 0) < it.score * 0.6);
  const pct = g => Math.round(g.got / g.max * 100);
  view(ex.title + '结果', `
    <div class="card center"><div class="muted small">${fmtDate(ex.createdAt)} · 用时 ${fmtDur(ex.elapsed || 0)}</div>
      <div style="font-size:44px;font-weight:700;color:var(--blue)">${ex.got}<span style="font-size:20px;color:var(--sub)"> / ${max}</span></div>
      ${best ? `<div class="small">${esc(best[0])}得分率最高（${pct(best[1])}%）👍</div>` : ''}</div>
    <div class="card"><h3>各题型</h3><table class="t"><tr><th>题型</th><th>得分</th><th>得分率</th></tr>${bySec.map(([k, g]) => `<tr><td>${esc(k)}</td><td>${g.got}/${g.max}</td><td>${pct(g)}%</td></tr>`).join('')}</table></div>
    <div class="card"><h3>各科</h3><table class="t"><tr><th>科目</th><th>得分</th><th>得分率</th></tr>${bySub.map(([k, g]) => `<tr><td>${esc(k)}</td><td>${g.got}/${g.max}</td><td>${pct(g)}%</td></tr>`).join('')}</table></div>
    ${lost.length && !ex.addedLost ? `<button class="btn big block" id="addLost">把 ${lost.length} 个丢分的考点加入“再练练”</button><div class="muted small center" style="margin:6px 0 12px">会一起收进错题本，之后一问一答练透</div>` : ''}
    ${ex.addedLost ? '<div class="ok">丢分的考点已经加入“再练练”了</div>' : ''}
    <div class="card"><h3>逐题回看</h3>${ex.items.map((it, i) => `<details class="exp" style="background:#f8f9fb">
      <summary>${i + 1}. ${esc(it.type)} · ${it.got || 0}/${it.score} 分 ${(it.got || 0) >= it.score ? '✅' : (it.got || 0) > 0 ? '🟡' : '💪'}</summary>
      <div class="rich small mt">${rich(it.stem)}</div>
      ${it.type === '单选'
        ? `<div class="small mt">${['A', 'B', 'C', 'D'].map(k => `${k === it.key ? '✅' : k === it.resp?.choice ? '🔸' : '　'} ${k}. ${rich(it.options[k])}`).join('<br>')}</div>
           <div class="small mt"><b>你的选择：</b>${esc(it.resp?.choice || '没选')} · <b>答案：</b>${it.key}</div><div class="rich small mt">${rich(it.why)}</div>`
        : `<div class="small mt"><b>你的答案：</b>${rich(it.resp?.text || (it.resp?.image ? '（手写照片）' : '没有作答'))}</div>
           ${it.resp?.image ? `<div class="thumbs"><div class="thumb"><img src="${it.resp.image}"></div></div>` : ''}
           <div class="small mt"><b>老师点评：</b>${rich(it.feedback || '')}</div>
           <div class="small mt"><b>评分要点：</b>${rich(it.rubric)}</div>
           <div class="small mt"><b>参考答案：</b>${rich(it.answer)}</div>`}
    </details>`).join('')}</div>
    <button class="btn gray block" id="home">回到模拟卷</button>
  `, { back: mockHomeView });
  $('#home').onclick = mockHomeView;
  const al = $('#addLost');
  if (al) al.onclick = async () => {
    al.disabled = true;
    const points = await DB.all('points');
    let added = 0;
    for (const it of lost) {
      const title = it.topic || it.stem.slice(0, 15);
      let p = points.find(x => x.title === title && x.subject === it.subject);
      const content = it.type === '单选'
        ? `${it.stem}\nA. ${it.options.A}\nB. ${it.options.B}\nC. ${it.options.C}\nD. ${it.options.D}\n答案：${it.key}。${it.why}`
        : `${it.stem}\n\n评分要点：${it.rubric}\n\n参考答案：${it.answer}`;
      if (!p) {
        p = { id: uid(), subject: it.subject, title, content, imageIds: [], createdAt: Date.now(), status: 'weak', stage: 0, due: dueAfterDays(0), wrongCount: 1, askedQs: [it.stem], history: [], fromMock: true };
        points.push(p); added++;
      } else { p.status = 'weak'; p.stage = 0; p.wrongCount = (p.wrongCount || 0) + 1; }
      await DB.put('points', p);
      await DB.put('mistakes', { id: uid(), t: Date.now(), pointId: p.id, subject: it.subject, pointTitle: title,
        question: it.type === '单选' ? `${it.stem}\nA. ${it.options.A}\nB. ${it.options.B}\nC. ${it.options.C}\nD. ${it.options.D}` : it.stem,
        answer: it.type === '单选' ? (it.resp?.choice ? '选了 ' + it.resp.choice : '没选') : (it.resp?.text || ''), answerImage: it.resp?.image || null,
        verdict: (it.got || 0) > 0 ? 'partial' : 'wrong', feedback: it.feedback || '', explanation: it.type === '单选' ? `答案：${it.key}。${it.why}` : `${it.answer}`,
        misconception: '', resolved: false });
    }
    ex.addedLost = true; await mockSave(ex);
    toast(`已加入 ${lost.length} 个考点（新建 ${added} 个）`);
    mockResultView(ex);
  };
}
