// AI 接口：所有厂商都用兼容 OpenAI 的格式，切换只需改设置
const PROVIDERS = {
  qwen: {
    name: '通义千问（阿里百炼）', base: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-vl-max',
    models: [['qwen-vl-max', '通义千问 VL Max（推荐，最准）'], ['qwen-vl-plus', '通义千问 VL Plus（更便宜）']],
    keyUrl: 'https://bailian.console.aliyun.com/',
    note: '需在百炼控制台开通服务后创建 API-KEY。',
    thinking: on => (on ? { enable_thinking: true } : null),
  },
  deepseek: {
    name: 'DeepSeek', base: 'https://api.deepseek.com', model: 'deepseek-flash',
    models: [['deepseek-flash', 'DeepSeek Flash（推荐，能看图）']],
    keyUrl: 'https://platform.deepseek.com/api_keys',
    note: '在 DeepSeek 开放平台充值后创建 API Key。',
    thinking: on => ({ thinking: { type: on ? 'enabled' : 'disabled' } }),
  },
  doubao: {
    name: '豆包（火山方舟）', base: 'https://ark.cn-beijing.volces.com/api/v3', model: '',
    models: [],
    keyUrl: 'https://console.volcengine.com/ark',
    note: '模型名填方舟控制台里支持视觉的“模型 ID”（或 ep- 开头的接入点 ID）。',
    thinking: on => ({ thinking: { type: on ? 'enabled' : 'disabled' } }),
  },
  kimi: {
    name: 'Kimi（月之暗面）', base: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-32k-vision-preview',
    models: [['moonshot-v1-32k-vision-preview', 'Kimi 视觉 32k（推荐）'], ['moonshot-v1-8k-vision-preview', 'Kimi 视觉 8k（更便宜）'], ['moonshot-v1-128k-vision-preview', 'Kimi 视觉 128k']],
    keyUrl: 'https://platform.moonshot.cn/console/api-keys',
    note: '在 Kimi 开放平台创建 API Key。',
    thinking: null,
  },
  zhipu: {
    name: '智谱 GLM', base: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4v-plus',
    models: [['glm-4v-plus', 'GLM-4V Plus'], ['glm-4v-flash', 'GLM-4V Flash（免费）']],
    keyUrl: 'https://open.bigmodel.cn/usercenter/apikeys',
    note: '⚠️ 测试发现智谱接口可能不允许手机网页直接调用，如果“测试连接”失败，请换其他家。',
    thinking: null,
  },
  custom: {
    name: '其他（兼容 OpenAI 格式）', base: '', model: '', models: [],
    keyUrl: '', note: '填写接口地址（一般以 /v1 结尾）和模型名。', thinking: null,
  },
};

const DEFAULT_SETTINGS = {
  provider: 'qwen',
  configs: {}, // 每家各自保存 {base, key, model}
  thinking: false,
  maxRounds: 6,
  major: '广州大学应用心理专硕（初试：政治、英语二、347 心理学专业综合）',
  nickname: '孜然',
  subjects: ['政治', '英语二', '普通心理学', '西方心理学史', '心理与教育研究方法', '心理统计学'],
};
const OLD_DEFAULT_SUBJECTS = ['政治,英语,数学,专业课', '政治,英语,普通心理学,发展心理学,社会心理学,实验心理学,心理统计与测量,教育心理学'];
const OLD_DEFAULT_MAJOR = ['应用心理学'];

const Settings = {
  get() {
    try {
      const s = JSON.parse(localStorage.getItem('settings') || '{}');
      if (s.subjects && OLD_DEFAULT_SUBJECTS.includes(s.subjects.join(','))) delete s.subjects; // 旧默认科目换成新的
      if (OLD_DEFAULT_MAJOR.includes(s.major)) delete s.major;
      return { ...DEFAULT_SETTINGS, ...s, configs: { ...(s.configs || {}) } };
    } catch { return { ...DEFAULT_SETTINGS }; }
  },
  save(s) { localStorage.setItem('settings', JSON.stringify(s)); },
  current() {
    const s = this.get();
    const p = PROVIDERS[s.provider] || PROVIDERS.custom;
    const c = s.configs[s.provider] || {};
    return { id: s.provider, p, base: (c.base || p.base || '').trim(), key: (c.key || '').trim(), model: (c.model || p.model || '').trim(), thinking: s.thinking };
  },
};

// 用量统计（按月）
function addUsage(u) {
  if (!u) return;
  const m = new Date().toISOString().slice(0, 7);
  const all = JSON.parse(localStorage.getItem('usage') || '{}');
  const x = all[m] || { calls: 0, input: 0, output: 0 };
  x.calls += 1; x.input += u.prompt_tokens || 0; x.output += u.completion_tokens || 0;
  all[m] = x;
  localStorage.setItem('usage', JSON.stringify(all));
}

class AIError extends Error {}

async function chat(messages, { maxTokens = 2000, temperature = 0.4 } = {}) {
  const c = Settings.current();
  if (!c.key) throw new AIError('还没有填写 API 密钥，请先到“设置”里填写。');
  if (!c.base || !c.model) throw new AIError('接口地址或模型名为空，请到“设置”里补全。');
  const url = c.base.replace(/\/+$/, '') + '/chat/completions';
  const body = { model: c.model, messages, max_tokens: maxTokens, temperature };
  const extra = c.p.thinking ? c.p.thinking(c.thinking) : null;

  const send = async (withExtra) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 180000);
    try {
      return await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + c.key },
        body: JSON.stringify(withExtra && extra ? { ...body, ...extra } : body),
        signal: ctrl.signal,
      });
    } catch (e) {
      if (e.name === 'AbortError') throw new AIError('AI 回复超时（3 分钟），请检查网络后重试。');
      throw new AIError('连不上 AI 接口：请检查网络；如果网络正常，可能是接口地址填错，或这家接口不允许手机网页直接调用。');
    } finally { clearTimeout(timer); }
  };

  let res = await send(true);
  // 有的模型不认“思考模式”参数，去掉再试一次
  if (res.status === 400 && extra) {
    const txt = await res.clone().text();
    if (/thinking|enable_thinking|parameter|参数/i.test(txt)) res = await send(false);
  }
  if (!res.ok) {
    let msg = '';
    try { const j = await res.json(); msg = j.error?.message || j.message || JSON.stringify(j); } catch { msg = await res.text().catch(() => ''); }
    const hint = res.status === 401 ? '（密钥不对或已失效）'
      : res.status === 402 || /balance|余额|insufficient|quota|欠费/i.test(msg) ? '（账户余额不足，请去该厂商网站充值）'
      : res.status === 404 ? '（模型名或接口地址不对）'
      : res.status === 429 ? '（请求太频繁或额度用完，稍等再试）' : '';
    throw new AIError(`AI 接口报错 ${res.status}${hint}：${String(msg).slice(0, 300)}`);
  }
  const data = await res.json();
  addUsage(data.usage);
  const content = data.choices?.[0]?.message?.content;
  const text = Array.isArray(content) ? content.map(x => x.text || '').join('') : (content || '');
  if (!text.trim()) throw new AIError('AI 返回了空内容，请重试。');
  return text;
}

function userMsg(text, images = []) {
  if (!images.length) return { role: 'user', content: text };
  return { role: 'user', content: [{ type: 'text', text }, ...images.map(url => ({ type: 'image_url', image_url: { url } }))] };
}

// ---------- 解析 AI 输出的标签 ----------
function stripThink(t) { return String(t || '').replace(/<think>[\s\S]*?<\/think>/gi, ''); }
function tag(text, name) {
  const m = stripThink(text).match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1].trim() : '';
}
function tagAttr(text, name, attr) {
  const m = stripThink(text).match(new RegExp(`<${name}\\s[^>]*${attr}\\s*=\\s*["']?(\\d+)`, 'i'));
  return m ? m[1] : '';
}
function tagsAll(text, name) {
  const re = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'gi');
  return [...stripThink(text).matchAll(re)].map(m => m[1]);
}

// ---------- 提示词 ----------
// 各科考研常见题型，让出题贴近真题
// 参考：广州大学应用心理专硕 347 心理学专业综合（满分 300），2026 年题型为单选、名词解释、简答、论述、研究设计
function subjectStyle(subject) {
  if (/政治/.test(subject)) return '考研政治常考：单选、多选（概念辨析、原理判断）和材料分析题（用原理分析材料）。';
  if (/英语/.test(subject)) return '考研英语（二）常考：词汇在语境中的含义、长难句结构与翻译（英译汉）、阅读理解（细节、推断、主旨、态度）、作文句型。';
  if (/史/.test(subject)) return '347 中西方心理学史常考：单选（心理学家与学派的观点）、论述（理论内容 + 评价 + 联系实际应用）。重点是各心理学家理论的准确内容和实际应用。';
  if (/方法|实验|研究/.test(subject)) return '347 中心理与教育研究方法常考：单选、名词解释、简答、论述，以及分值很高的研究设计题（分小问，要求写出具体方案：研究问题与假设、被试、自变量与因变量及其操作定义、无关变量控制、设计类型、数据分析方法）。';
  if (/统计|测量/.test(subject)) return '347 中心理统计学常考：单选、名词解释、简答（原理、公式含义与适用条件）、论述，以及统计计算与统计推理（要求写出过程），也会要求结合示意图说明原理（如两类错误的关系）。';
  if (/心理/.test(subject)) return '347 中普通心理学常考：单选（提问灵活）、名词解释、简答（分点作答），涉及较多生理机制类知识点（如长时程增强）。';
  return '';
}
function nick() { return (Settings.get().nickname || '孜然').trim() || '孜然'; }
function examLine(subject) {
  const major = (Settings.get().major || '').trim();
  return `${major ? `学生报考${major}专业的硕士研究生。` : ''}${subjectStyle(subject)}`;
}

const Prompts = {
  extract(subject) {
    return `你是一位经验丰富的考研辅导老师。学生拍了学习资料的照片（科目：${subject}）。${examLine(subject)}请识别照片内容，提炼出 2～6 个适合考查的核心知识点。

要求：
1. 每个知识点写清楚标题（15 字以内）和内容。内容要忠实于原图，把定义、公式、条件、结论、易错点写全，作为后面出题和判卷的依据，150～500 字。
2. 如果照片是题目或试卷，就提炼题目背后考查的知识点，并把原题完整写进内容里。
3. 英语资料：知识点可以是重点词汇/词组的用法、长难句结构、语法点、阅读题的解题依据。心理学资料：知识点可以是核心概念、理论观点、代表人物、经典实验（目的、方法、结果、结论）、易混概念对比。
4. 数学公式用 LaTeX：行内用 $...$，独立成行用 $$...$$。
5. 照片看不清的地方注明“（原图不清）”，不要编造原图没有的内容。

严格按下面的格式输出，不要输出任何其他内容：
<point><title>标题</title><content>内容</content></point>
<point><title>标题</title><content>内容</content></point>`;
  },

  extractExam(subjects, year) {
    const major = (Settings.get().major || '').trim();
    return `你是一位熟悉考研心理学的辅导老师。${major ? `学生报考${major}。` : ''}学生拍了${year ? year + '年的' : ''}考研真题照片。请把照片里的每一道题分别识别出来（最多 15 道）。

每道题输出：
- no：题号（照片上的，没有就按顺序编号）
- type：题型，只能是 单选、多选、名词解释、简答、论述、研究设计、计算、其他 之一
- subject：所属科目，只能从这些里选一个：${subjects.join('、')}
- question：原题完整照抄，选择题把选项也写全；看不清的地方写“（原图不清）”，整道看不清就跳过这道题
- title：这道题考的知识点（15 字以内）
- content：这个知识点的相关知识，作为后面出变式题和判卷的依据：定义、核心要点、这道原题的答案要点（选择题写出正确选项和理由）、易错点，150～400 字

数学公式用 LaTeX（$...$）。严格按下面的格式输出，不要输出任何其他内容：
<q><no>题号</no><type>题型</type><subject>科目</subject><question>原题</question><title>知识点</title><content>相关知识</content></q>`;
  },

  tutorSystem(point) {
    const exam = point.exam ? `
【真题】这个知识点来自${point.examYear ? point.examYear + '年' : ''}考研真题（${point.examType || '题型未知'}）。原题：
${point.examQ}
- 第 1 题直接用原题。
- 之后围绕同一考点出同类的变式题：同题型，换情境或换问法，难度接近原题。学生答错时可以先降一级把基础补上，再回到真题难度。
` : '';
    return `你是一位严格又耐心的考研${point.subject}辅导老师，用一问一答的方式帮学生彻底掌握下面这个知识点。

【知识点】${point.title}
${point.content}

【考试】${examLine(point.subject)}
${exam}
【出题规则】
- 题目分 4 级：1 级=记忆（定义、公式、条件）；2 级=理解（解释为什么、辨析易混概念、判断正误并说明理由）；3 级=应用（用到具体题目、计算、材料或语境中）；4 级=综合（接近考研真题难度，可结合相关知识点或出变式）。
- 每次只出一道题，题型尽量贴近上面说的考试题型。题目要具体，有明确的评判标准。不要出“请复述某段内容”这种题。
- 多出需要写理由或过程的题；如果出选择题，必须要求学生说明理由。
- 学生答对，下一题提高一级；答错或部分对，下一题针对错因，同级或降一级换个角度考。
- 不要重复已经问过的题。

【判卷规则】
- 按考研阅卷标准严格判断：correct = 完全正确且理由充分；partial = 方向对，但有遗漏、不严谨或小错误；wrong = 错误、空白、答非所问，或要求写理由却只有结论。答案蒙对但理由错，算 wrong。
- feedback 里具体指出哪里对、哪里错，错因属于哪类（概念混淆、要点遗漏、计算失误、审题错误等）。只说缺了哪一类要点（例如“没写研究方法”），绝不能说出要点的具体内容（例如不能写“研究方法是节省法”），要留给学生自己再想。
- 完整的标准答案和解析写在 explanation 里。
- 如果学生附了手写照片，以照片内容为准判卷；照片看不清就在 feedback 里说明。

【语气：判卷严格，说话温和】
- 学生叫“${nick()}”，点评时可以自然地称呼她，但不要每句都叫。
- 先说她答对或想到的地方（哪怕只有一点），再说“还差哪些要点”。
- 不要用“不得分”“完全错误”“基本不会”“太差”这类否定整个人或整个答案的话；也不要说教、不要空洞地夸。
- 对错标准不放松：verdict 照样按考研阅卷标准判。
- 语气像一位信任她、耐心的老师，平和、具体、简短。

【表达】公式用 LaTeX（$...$ 或 $$...$$）。只输出要求的标签，不要输出其他任何内容。`;
  },

  firstQuestion: `请出第 1 题（1 级或 2 级）。只输出：
<question level="级别数字">题目</question>`,

  evaluate(answer, { retry = false, next = true } = {}) {
    const head = retry ? '这是学生对同一道题的第二次作答' : '学生对上一题的作答如下';
    return `${head}（如附有照片，照片是学生的手写作答）：
${answer || '（学生只交了照片，没有写文字）'}

请判卷${next ? '，并出下一题（必须是一道新题，不能和已经出过的题相同或只是换个说法）' : ''}。只输出：
<verdict>correct 或 partial 或 wrong</verdict>
<feedback>点评</feedback>
<explanation>这道题的标准答案与解析</explanation>
<misconception>如果没有全对，用一句话概括错因；全对则留空</misconception>${next ? '\n<question level="级别数字">下一题</question>' : ''}`;
  },

  hint: `学生请求提示。给一个启发性的提示，点拨思路或提醒相关概念，但绝对不要给出答案。只输出：
<hint>提示内容</hint>`,

  reviewQuestion(prevQs) {
    const prev = prevQs.length ? `\n已经问过的题（不要重复，换角度考）：\n${prevQs.slice(-8).map((q, i) => `${i + 1}. ${q.slice(0, 120)}`).join('\n')}` : '';
    return `这是间隔复习。学生之前已经学过这个知识点，现在检验是否还记得、会不会用。请出 1 道 3 级或 4 级的题（应用或综合，接近考研真题的题型和难度）。${prev}

只输出：
<question level="级别数字">题目</question>`;
  },

  summary: `学生这一轮还没完全掌握这个知识点。请根据上面的问答，用温和、具体、简短的话写一段小结：先肯定她已经掌握的部分，再说主要卡在哪里、正确的理解是什么、下次复习抓住哪一两个关键点。不要用否定她的词。只输出：
<summary>总结</summary>`,
};
