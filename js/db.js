// 本地数据库：所有学习记录都存在手机上（IndexedDB）
const DB = (() => {
  let dbp;
  const STORES = ['points', 'mistakes', 'images', 'log', 'exams'];
  function open() {
    if (!dbp) {
      dbp = new Promise((resolve, reject) => {
        const r = indexedDB.open('kaoyan-tutor', 2); // v2：新增模拟卷 exams
        r.onupgradeneeded = () => {
          const d = r.result;
          for (const s of STORES) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' });
        };
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
    }
    return dbp;
  }
  async function run(store, mode, fn) {
    const d = await open();
    return new Promise((resolve, reject) => {
      const t = d.transaction(store, mode);
      const req = fn(t.objectStore(store));
      let out;
      if (req) req.onsuccess = () => { out = req.result; };
      t.oncomplete = () => resolve(out);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  }
  return {
    STORES,
    get: (s, id) => run(s, 'readonly', st => st.get(id)),
    all: (s) => run(s, 'readonly', st => st.getAll()),
    put: (s, v) => run(s, 'readwrite', st => st.put(v)),
    del: (s, id) => run(s, 'readwrite', st => st.delete(id)),
    clear: (s) => run(s, 'readwrite', st => st.clear()),
  };
})();

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// ---------- 间隔复习规则 ----------
// stage 0 = 还没学会；学会后进入 stage 1，之后每次复习答对就升一级
// 第 1、2、4、7、15、30 天后再考；stage ≥ 5（扛过 15 天间隔）才算“已掌握”
const INTERVALS = [0, 1, 2, 4, 7, 15, 30, 60];
const MASTER_STAGE = 5;
const DAY = 86400000;

function startOfDay(t = Date.now()) {
  const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime();
}
function dueAfterDays(n) {
  // 到期时间设为 n 天后的凌晨 4 点，避免“晚上学完、第二天早上还没到期”
  return startOfDay() + n * DAY + 4 * 3600000;
}
function pointStatus(p) {
  if (p.status === 'new') return { key: 'new', label: '新内容' };
  if (p.status === 'weak' || p.stage === 0) return { key: 'weak', label: '再练练' };
  if (p.stage >= MASTER_STAGE) return { key: 'mastered', label: '已掌握' };
  return { key: 'review', label: '巩固中' };
}
function isDue(p) {
  return p.status !== 'new' && p.stage >= 1 && p.due <= Date.now();
}

const Schedule = {
  // 新学一轮后通过
  learnedOk(p) { p.stage = 1; p.status = 'review'; p.due = dueAfterDays(INTERVALS[1]); },
  // 新学一轮没吃透
  learnedFail(p) { p.stage = 0; p.status = 'weak'; p.due = dueAfterDays(1); },
  // 复习结果
  reviewed(p, verdict) {
    if (verdict === 'correct') {
      p.stage = Math.min(p.stage + 1, INTERVALS.length - 1);
      p.status = 'review';
      p.due = dueAfterDays(INTERVALS[p.stage]);
    } else if (verdict === 'partial') {
      p.due = dueAfterDays(1);
    } else {
      p.stage = 0; p.status = 'weak'; p.due = dueAfterDays(1);
      p.wrongCount = (p.wrongCount || 0) + 1;
    }
  },
  // 混合测验：答对不升级（防止刷分），答错回到“再练练”
  quizzed(p, verdict) {
    if (verdict === 'wrong') { p.stage = 0; p.status = 'weak'; p.due = dueAfterDays(1); p.wrongCount = (p.wrongCount || 0) + 1; }
  },
};

async function logAnswer(point, kind, verdict) {
  await DB.put('log', { id: uid(), t: Date.now(), pointId: point.id, subject: point.subject, kind, verdict });
}
