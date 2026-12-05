// 面容 ID 锁：用 iPhone 的面容 ID / 触控 ID（WebAuthn 通行密钥）解锁，另设一个备用数字密码
// 说明：这是“门锁”，挡住拿到手机的其他人；数据本身仍存在手机上，没有加密。
const Lock = (() => {
  const KEY = 'lock';
  const RELOCK_MS = 3 * 60 * 1000;
  let unlocked = false, hiddenAt = 0, pending = null;

  const get = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
  const save = v => localStorage.setItem(KEY, JSON.stringify(v));
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  async function hash(pin, salt) {
    const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin));
    return b64(d);
  }
  async function faceAvailable() {
    try { return !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); }
    catch { return false; }
  }
  async function faceRegister() {
    const cred = await navigator.credentials.create({ publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: 'Cumin' },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'Cumin', displayName: 'Cumin' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
      timeout: 60000, attestation: 'none',
    } });
    return b64(cred.rawId);
  }
  async function faceCheck(credId) {
    await navigator.credentials.get({ publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      allowCredentials: [{ type: 'public-key', id: unb64(credId) }],
      userVerification: 'required', timeout: 60000,
    } });
    return true;
  }

  function overlay(html) {
    let el = document.getElementById('lock');
    if (!el) { el = document.createElement('div'); el.id = 'lock'; document.body.appendChild(el); }
    el.innerHTML = `<div class="lock-box">${html}</div>`;
    el.hidden = false;
    return el;
  }
  function close() { const el = document.getElementById('lock'); if (el) { el.hidden = true; el.innerHTML = ''; } }

  // 显示锁屏；reason 有值时是“验证一次”（可取消）
  function show(reason) {
    const L = get();
    return new Promise(resolve => {
      pending = resolve;
      const el = overlay(`<div style="font-size:52px">🔒</div><h2>${reason ? esc(reason) : 'Cumin 已上锁'}</h2>
        ${L.credId ? '<button class="btn big block" id="lkFace">用面容 ID 解锁</button><div class="muted small" style="margin:14px 0 6px">或输入备用密码</div>' : '<div class="muted small" style="margin:8px 0">输入备用密码</div>'}
        <input type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" id="lkPin" placeholder="备用密码" style="text-align:center;font-size:22px;letter-spacing:6px">
        <button class="btn ghost block mt" id="lkPinGo">用密码解锁</button>
        <div class="err small mt" id="lkErr" hidden></div>
        ${reason ? '<button class="btn gray block mt" id="lkCancel">取消</button>' : '<div class="muted small mt">忘记备用密码？请找家长。</div>'}`);
      const done = ok => { close(); pending = null; if (ok) unlocked = true; resolve(ok); };
      const err = m => { const e = $('#lkErr', el); e.textContent = m; e.hidden = false; };
      const fb = $('#lkFace', el);
      if (fb) fb.onclick = async () => {
        try { await faceCheck(L.credId); done(true); }
        catch (e) { err(e.name === 'NotAllowedError' ? '没有识别成功，可以再试一次，或用备用密码。' : '面容 ID 不可用：' + e.message); }
      };
      $('#lkPinGo', el).onclick = async () => {
        const st = get();
        if ((st.waitUntil || 0) > Date.now()) return err(`错误次数太多，请 ${Math.ceil((st.waitUntil - Date.now()) / 1000)} 秒后再试`);
        if (await hash($('#lkPin', el).value, st.salt) === st.pinHash) { st.fails = 0; save(st); done(true); }
        else {
          st.fails = (st.fails || 0) + 1;
          if (st.fails >= 5) { st.waitUntil = Date.now() + 30000; st.fails = 0; }
          save(st); $('#lkPin', el).value = ''; err('密码不对');
        }
      };
      $('#lkPin', el).onkeydown = e => { if (e.key === 'Enter') $('#lkPinGo', el).click(); };
      const c = $('#lkCancel', el); if (c) c.onclick = () => done(false);
    });
  }

  // 开启：先设备用密码，再登记面容 ID
  function setup() {
    const el = overlay(`<div style="font-size:44px">🔐</div><h2>设置备用密码</h2>
      <div class="muted small">4～6 位数字。面容 ID 识别不了时用它解锁，<b>家长请记下来</b>。</div>
      <input type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" id="p1" placeholder="输入密码" class="mt" style="text-align:center;font-size:22px;letter-spacing:6px">
      <input type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" id="p2" placeholder="再输一次" class="mt" style="text-align:center;font-size:22px;letter-spacing:6px">
      <div class="err small mt" id="sErr" hidden></div>
      <button class="btn big block mt" id="sGo">下一步：登记面容 ID</button>
      <button class="btn gray block mt" id="sCancel">取消</button>`);
    const err = m => { const e = $('#sErr', el); e.innerHTML = m; e.hidden = false; };
    $('#sCancel', el).onclick = close;
    $('#sGo', el).onclick = async () => {
      const a = $('#p1', el).value, b = $('#p2', el).value;
      if (!/^\d{4,6}$/.test(a)) return err('请输入 4～6 位数字');
      if (a !== b) return err('两次输入不一样');
      const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
      const L = { enabled: true, salt, pinHash: await hash(a, salt), credId: '' };
      let note = '';
      if (await faceAvailable()) {
        try { L.credId = await faceRegister(); }
        catch (e) { note = '面容 ID 登记没有成功（' + (e.name === 'NotAllowedError' ? '已取消或超时' : e.message) + '），先只用备用密码。以后可以关掉再重新开启。'; }
      } else note = '这台设备不支持在网页里用面容 ID，先只用备用密码。';
      save(L); unlocked = true; close();
      settingsView({ ok: !note, text: note || '✅ 面容 ID 锁已开启。下次打开 App 时需要刷脸。' });
    };
  }

  function disable() { localStorage.removeItem(KEY); }
  const verify = reason => (get().enabled ? show(reason) : Promise.resolve(true));

  // 启动时和从后台回来超过 3 分钟时上锁
  async function guard() { if (get().enabled && !unlocked && !pending) await show(); }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (get().enabled && hiddenAt && Date.now() - hiddenAt > RELOCK_MS) { unlocked = false; guard(); }
  });

  return { get, setup, show, verify, disable, guard };
})();
