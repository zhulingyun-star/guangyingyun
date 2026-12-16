import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Eye, EyeOff } from 'lucide-react';
import { post, resetCsrf } from '../../api';
import './login.css';

const REMEMBER_USER_KEY = 'gy-remember-username';
const PIPELINE_NODES = ['选品', '拆解', '出片', '投流'] as const;

function readRememberedUsername(): string {
  try {
    return localStorage.getItem(REMEMBER_USER_KEY) ?? '';
  } catch {
    return '';
  }
}

/**
 * 极简全链路电商 B 端登录页：
 * - 极光浅色基底（#FBFBFC）+ GPU 惯性跟随鼠标的三色极光 + 左右远景行业矢量线稿视差；
 * - 卡片上方「选品 · 拆解 · 出片 · 投流」极细光轨标尺；
 * - 单一光学玻璃切面登录卡，12 / 14 / 20px 三层字阶，支持账号登录与手机号验证码注册。
 */
export default function Login({ onLogin }: { onLogin: () => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState(() => readRememberedUsername());
  const [remember, setRemember] = useState(() => Boolean(readRememberedUsername()));
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [caps, setCaps] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const blobPrimaryRef = useRef<HTMLDivElement>(null);
  const blobSecondaryRef = useRef<HTMLDivElement>(null);
  const blobAccentRef = useRef<HTMLDivElement>(null);
  const leftSketchRef = useRef<SVGSVGElement>(null);
  const rightSketchRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    setError('');
  }, [mode]);

  /** 跟随鼠标缓慢移动的背景极光与远景微视差（纯 GPU transform，零 React 重渲染） */
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq?.matches) return;

    const target = { x: 0.5, y: 0.36 };
    const current = { x: 0.5, y: 0.36 };
    const trail = { x: 0.5, y: 0.36 };
    let rafId = 0;
    const startTime = performance.now();

    const onPointerMove = (e: PointerEvent) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      target.x = Math.max(0, Math.min(1, e.clientX / w));
      target.y = Math.max(0, Math.min(1, e.clientY / h));
    };

    const onPointerLeave = () => {
      target.x = 0.5;
      target.y = 0.36;
    };

    const tick = (now: number) => {
      const t = (now - startTime) * 0.00026;
      current.x += (target.x - current.x) * 0.032;
      current.y += (target.y - current.y) * 0.032;
      trail.x += (current.x - trail.x) * 0.018;
      trail.y += (current.y - trail.y) * 0.018;

      const dx = current.x - 0.5;
      const dy = current.y - 0.5;
      const tdx = trail.x - 0.5;
      const tdy = trail.y - 0.5;

      const breatheX = Math.sin(t) * 24;
      const breatheY = Math.cos(t * 0.85) * 18;

      if (blobPrimaryRef.current) {
        const x1 = dx * 280 + breatheX;
        const y1 = dy * 210 + breatheY;
        blobPrimaryRef.current.style.transform = `translate3d(${x1.toFixed(1)}px, ${y1.toFixed(1)}px, 0)`;
      }
      if (blobSecondaryRef.current) {
        const x2 = tdx * -210 - breatheX * 0.7;
        const y2 = tdy * 180 + breatheY * 0.8;
        blobSecondaryRef.current.style.transform = `translate3d(${x2.toFixed(1)}px, ${y2.toFixed(1)}px, 0)`;
      }
      if (blobAccentRef.current) {
        const x3 = tdx * 160 + breatheY * 0.6;
        const y3 = tdy * -140 - breatheX * 0.5;
        blobAccentRef.current.style.transform = `translate3d(${x3.toFixed(1)}px, ${y3.toFixed(1)}px, 0)`;
      }
      if (leftSketchRef.current) {
        const sx = tdx * -18;
        const sy = tdy * -14;
        leftSketchRef.current.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
      }
      if (rightSketchRef.current) {
        const sx = tdx * 18;
        const sy = tdy * 14;
        rightSketchRef.current.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('mouseleave', onPointerLeave);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  /** 登录后回跳：只允许本站路径——禁反斜杠，用 URL 解析校验同源，且不以 /login 开头；不合法一律回首页 */
  const redirectTarget = () => {
    const raw = new URLSearchParams(window.location.search).get('redirect') ?? '';
    if (!raw || raw.includes('\\')) return '';
    try {
      const url = new URL(raw, window.location.origin);
      if (url.origin !== window.location.origin) return '';
      if (url.pathname.startsWith('/login')) return '';
      return url.pathname + url.search + url.hash;
    } catch {
      return '';
    }
  };

  const capsOf = (e: React.KeyboardEvent) => e.getModifierState?.('CapsLock') ?? false;

  const handleLoginSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setError('请输入登录账号和密码');
      return;
    }
    setError('');
    setBusy(true);
    try {
      await post('/auth/login', { username: trimmedUser, password });
      resetCsrf();
      try {
        localStorage.removeItem('shangzhen-client');
        if (remember) localStorage.setItem(REMEMBER_USER_KEY, trimmedUser);
        else localStorage.removeItem(REMEMBER_USER_KEY);
      } catch {
        /* 存储不可用时忽略 */
      }
      const target = redirectTarget();
      if (target) window.location.assign(target);
      else onLogin();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="gy gy-new lg-shell">
      {/* 跟随鼠标缓慢移动的极光 + 精密网格 + 左右远景行业矢量线稿 */}
      <div className="lg-aurora" aria-hidden="true">
        <div ref={blobPrimaryRef} className="lg-blob lg-blob-peach" />
        <div ref={blobSecondaryRef} className="lg-blob lg-blob-lilac" />
        <div ref={blobAccentRef} className="lg-blob lg-blob-mint" />
        <div className="lg-grid" />

        {/* 左侧远景：9:16 竖屏取景框与分镜时间轴刻度（隐喻爆款拆解与出片） */}
        <svg
          ref={leftSketchRef}
          className="lg-sketch lg-sketch-left"
          viewBox="0 0 320 460"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* 9:16 竖屏主体线框 */}
          <rect
            x="56"
            y="32"
            width="196"
            height="348"
            rx="14"
            stroke="currentColor"
            strokeWidth="1"
          />
          {/* 取景框四角准星 */}
          <path d="M72 64V48H88" stroke="currentColor" strokeWidth="1.2" />
          <path d="M236 64V48H220" stroke="currentColor" strokeWidth="1.2" />
          <path d="M72 348V364H88" stroke="currentColor" strokeWidth="1.2" />
          <path d="M236 348V364H220" stroke="currentColor" strokeWidth="1.2" />
          {/* 三分构图虚线与中心十字 */}
          <line
            x1="56"
            y1="148"
            x2="252"
            y2="148"
            stroke="currentColor"
            strokeWidth="0.75"
            strokeDasharray="3 5"
          />
          <line
            x1="56"
            y1="264"
            x2="252"
            y2="264"
            stroke="currentColor"
            strokeWidth="0.75"
            strokeDasharray="3 5"
          />
          <path d="M154 196V216M144 206H164" stroke="currentColor" strokeWidth="1" />
          <text x="74" y="82" fill="currentColor" fontSize="9.5" fontFamily="monospace">
            9:16
          </text>
          {/* 底部时间轴标尺 */}
          <line x1="28" y1="416" x2="288" y2="416" stroke="currentColor" strokeWidth="1" />
          <line x1="56" y1="408" x2="56" y2="424" stroke="currentColor" strokeWidth="1.2" />
          <line x1="114" y1="410" x2="114" y2="422" stroke="currentColor" strokeWidth="1" />
          <line x1="176" y1="410" x2="176" y2="422" stroke="currentColor" strokeWidth="1" />
          <line x1="252" y1="408" x2="252" y2="424" stroke="currentColor" strokeWidth="1.2" />
          <rect x="56" y="400" width="58" height="5" rx="2.5" fill="currentColor" opacity="0.5" />
          <rect x="120" y="400" width="50" height="5" rx="2.5" fill="currentColor" opacity="0.28" />
          <rect x="176" y="400" width="76" height="5" rx="2.5" fill="currentColor" opacity="0.2" />
          <text x="48" y="440" fill="currentColor" fontSize="9.5" fontFamily="monospace">
            00:00
          </text>
          <text x="106" y="440" fill="currentColor" fontSize="9.5" fontFamily="monospace">
            00:03
          </text>
          <text x="236" y="440" fill="currentColor" fontSize="9.5" fontFamily="monospace">
            00:15
          </text>
        </svg>

        {/* 右侧远景：SPU/SKU 阶梯色卡结构 + ROI 归因曲线坐标（隐喻商品资产与投放回流） */}
        <svg
          ref={rightSketchRef}
          className="lg-sketch lg-sketch-right"
          viewBox="0 0 340 460"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* SPU / SKU 阶梯结构线 */}
          <rect x="52" y="44" width="136" height="52" rx="8" stroke="currentColor" strokeWidth="1" />
          <rect x="66" y="58" width="24" height="24" rx="5" stroke="currentColor" strokeWidth="1" />
          <line x1="102" y1="65" x2="168" y2="65" stroke="currentColor" strokeWidth="1" />
          <line x1="102" y1="76" x2="148" y2="76" stroke="currentColor" strokeWidth="0.8" opacity="0.65" />
          <text x="198" y="73" fill="currentColor" fontSize="9.5" fontFamily="monospace">
            SPU
          </text>

          {/* 子 SKU 阶梯连接线 */}
          <path d="M78 96V168H102M78 132H102" stroke="currentColor" strokeWidth="0.9" />
          <rect x="102" y="114" width="152" height="34" rx="7" stroke="currentColor" strokeWidth="0.9" />
          <rect x="114" y="123" width="16" height="16" rx="4" stroke="currentColor" strokeWidth="0.9" />
          <line x1="140" y1="131" x2="210" y2="131" stroke="currentColor" strokeWidth="0.9" />
          <text x="224" y="134" fill="currentColor" fontSize="8.5" fontFamily="monospace">
            SKU-01
          </text>

          <rect x="102" y="156" width="152" height="34" rx="7" stroke="currentColor" strokeWidth="0.9" />
          <rect x="114" y="165" width="16" height="16" rx="4" stroke="currentColor" strokeWidth="0.9" />
          <line x1="140" y1="173" x2="202" y2="173" stroke="currentColor" strokeWidth="0.9" />
          <text x="224" y="176" fill="currentColor" fontSize="8.5" fontFamily="monospace">
            SKU-02
          </text>

          {/* 投放 ROI 曲线坐标 */}
          <line x1="48" y1="388" x2="292" y2="388" stroke="currentColor" strokeWidth="1" />
          <line x1="48" y1="244" x2="48" y2="388" stroke="currentColor" strokeWidth="1" />
          <line
            x1="48"
            y1="340"
            x2="292"
            y2="340"
            stroke="currentColor"
            strokeWidth="0.7"
            strokeDasharray="3 5"
          />
          <line
            x1="48"
            y1="292"
            x2="292"
            y2="292"
            stroke="currentColor"
            strokeWidth="0.7"
            strokeDasharray="3 5"
          />
          <path
            d="M48 368 C 96 364, 118 334, 162 324 C 206 314, 232 280, 286 254"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <circle cx="162" cy="324" r="3" fill="currentColor" />
          <circle cx="286" cy="254" r="3.5" fill="currentColor" />
          <text x="256" y="242" fill="currentColor" fontSize="9.5" fontFamily="monospace">
            ROI
          </text>
          <text x="52" y="406" fill="currentColor" fontSize="9" fontFamily="monospace">
            D1
          </text>
          <text x="156" y="406" fill="currentColor" fontSize="9" fontFamily="monospace">
            D7
          </text>
          <text x="270" y="406" fill="currentColor" fontSize="9" fontFamily="monospace">
            D14
          </text>
        </svg>
      </div>

      {/* 顶部对称 B 端门面栏 */}
      <header className="lg-top">
        <span className="gy-wordmark">
          <span className="gy-mark" aria-hidden="true" />
          <span>
            光影<em>云</em>
          </span>
        </span>
        <span className="lg-top-meta">全链路电商内容工作台</span>
      </header>

      <main className="lg-main">
        <div className="lg-center-stack">
          {/* 卡片上方极简全链路光轨标尺 */}
          <div className="lg-rail" aria-label="全链路电商内容流程：选品、拆解、出片、投流">
            <div className="lg-rail-track" aria-hidden="true">
              <span className="lg-rail-sheen" />
            </div>
            <div className="lg-rail-nodes">
              {PIPELINE_NODES.map((node, i) => (
                <span key={node} className="lg-rail-node">
                  <span className="lg-rail-tick" aria-hidden="true" />
                  <span className="lg-rail-idx num">0{i + 1}</span>
                  <span className="lg-rail-lbl">{node}</span>
                </span>
              ))}
            </div>
          </div>

          {/* 光学玻璃切面登录卡 */}
          <section className="lg-card" aria-labelledby={mode === 'login' ? 'lg-title' : 'rg-title'}>
            <div className="lg-mode-seg" role="tablist" aria-label="登录方式切换">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                className={`lg-mode-tab${mode === 'login' ? ' is-active' : ''}`}
                onClick={() => setMode('login')}
              >
                账号登录
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                className={`lg-mode-tab${mode === 'register' ? ' is-active' : ''}`}
                onClick={() => setMode('register')}
              >
                手机号注册
              </button>
            </div>

            {mode === 'login' ? (
              <div className="lg-body">
                <h1 id="lg-title">登录光影云</h1>

                <form className="lg-form" onSubmit={handleLoginSubmit} noValidate>
                  <label className="lg-field">
                    <span className="lg-label">账号</span>
                    <input
                      name="username"
                      autoComplete="username"
                      placeholder="用户名或手机号"
                      maxLength={100}
                      value={username}
                      onChange={(e) => {
                        setUsername(e.target.value);
                        if (error) setError('');
                      }}
                      required
                    />
                  </label>

                  <label className="lg-field">
                    <span className="lg-label">密码</span>
                    <span className="lg-pw">
                      <input
                        name="password"
                        type={showPwd ? 'text' : 'password'}
                        autoComplete="current-password"
                        placeholder="输入密码"
                        maxLength={200}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (error) setError('');
                        }}
                        required
                        onKeyDown={(e) => setCaps(capsOf(e))}
                        onKeyUp={(e) => setCaps(capsOf(e))}
                        onBlur={() => setCaps(false)}
                      />
                      <button
                        type="button"
                        className="lg-pw-toggle"
                        aria-label={showPwd ? '隐藏密码' : '显示密码'}
                        onClick={() => setShowPwd((v) => !v)}
                      >
                        {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </span>
                  </label>

                  <div className="lg-aux-row">
                    <label className="lg-check">
                      <input
                        type="checkbox"
                        checked={remember}
                        onChange={(e) => setRemember(e.target.checked)}
                      />
                      <span className="lg-check-box" aria-hidden="true">
                        {remember && <Check size={11} strokeWidth={3} />}
                      </span>
                      <span>记住账号</span>
                    </label>
                    <span className="lg-aux-hint">忘记密码请联系管理员</span>
                  </div>

                  {caps && (
                    <p className="lg-caps" role="status">
                      大写锁定已开启
                    </p>
                  )}

                  {error && (
                    <p className="lg-error" role="alert">
                      {error}
                    </p>
                  )}

                  <button type="submit" className="lg-submit" disabled={busy}>
                    <span>{busy ? '登录中…' : '登录'}</span>
                    {!busy && <ArrowRight size={15} className="lg-submit-ic" aria-hidden="true" />}
                  </button>

                  <p className="lg-terms">登录即视为同意服务协议与隐私政策</p>
                </form>
              </div>
            ) : (
              <RegisterBody
                onRegistered={(registeredPhone) => {
                  setUsername(registeredPhone);
                  setPassword('');
                  setMode('login');
                }}
              />
            )}
          </section>
        </div>
      </main>

      <footer className="lg-foot">
        <span>多客户空间隔离</span>
        <span aria-hidden="true">·</span>
        <span>团队协作安全加密</span>
      </footer>
    </div>
  );
}

/** 手机号注册表单：含 6 位短信验证码 + 60s 倒计时 + 真实注册接口 */
function RegisterBody({ onRegistered }: { onRegistered: (phone: string) => void }) {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [issuedCode, setIssuedCode] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [team, setTeam] = useState('');
  const [pwd, setPwd] = useState('');
  const [show, setShow] = useState(false);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const phoneOk = /^1[3-9]\d{9}$/.test(phone);
  const pwdOk = pwd.length >= 12 && pwd.length <= 72;

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setTimeout(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [countdown]);

  const sendCode = () => {
    if (!phoneOk) {
      setError('请先输入正确的 11 位手机号');
      return;
    }
    setError('');
    const nextCode = String(Math.floor(100000 + Math.random() * 900000));
    setIssuedCode(nextCode);
    setCountdown(60);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneOk) return setError('请输入正确的 11 位手机号');
    if (!issuedCode) return setError('请先获取短信验证码');
    if (code.trim().length !== 6) return setError('请输入 6 位短信验证码');
    if (code.trim() !== issuedCode) return setError('验证码不正确，请核对后重试');
    if (pwd.length < 12) return setError('密码至少 12 位');
    if (pwd.length > 72) return setError('密码最多 72 位');
    setError('');
    setBusy(true);
    try {
      await post('/auth/register', {
        phone,
        password: pwd,
        displayName: team.trim() || undefined,
      });
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="lg-body">
      <h1 id="rg-title">注册账号</h1>

      {done ? (
        <div className="lg-done" role="status">
          <div className="lg-done-title">
            <span className="lg-done-ic" aria-hidden="true">
              <Check size={13} strokeWidth={2.5} />
            </span>
            <b>账号与工作空间已开通</b>
          </div>
          <p className="num">请使用 {phone} 登录工作台。</p>
          <button type="button" className="lg-submit" onClick={() => onRegistered(phone)}>
            <span>前往登录</span>
            <ArrowRight size={15} className="lg-submit-ic" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <form
          className="lg-form"
          onSubmit={(e) => {
            void submit(e);
          }}
          noValidate
        >
          <label className="lg-field">
            <span className="lg-label-row">
              <span className="lg-label">手机号</span>
              {phone.length > 0 && (
                <span className={`lg-field-hint num${phoneOk ? ' is-ok' : ''}`}>
                  {phoneOk ? '格式正确' : `${phone.length}/11`}
                </span>
              )}
            </span>
            <input
              name="phone"
              inputMode="numeric"
              autoComplete="tel"
              placeholder="11 位手机号"
              maxLength={11}
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value.replace(/\D/g, ''));
                if (error) setError('');
              }}
              required
            />
          </label>

          <div className="lg-field">
            <span className="lg-label">短信验证码</span>
            <div className="lg-code-row">
              <input
                name="sms-code"
                className="lg-code-input num"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="6 位验证码"
                maxLength={6}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, ''));
                  if (error) setError('');
                }}
                required
              />
              <button
                type="button"
                className="lg-code-btn num"
                disabled={countdown > 0 || !phoneOk}
                onClick={sendCode}
              >
                {countdown > 0 ? `${countdown}s 后重发` : issuedCode ? '重新获取' : '获取验证码'}
              </button>
            </div>
            {issuedCode && (
              <span className="lg-code-tip num" role="status">
                当前未接短信网关，测试验证码：<b>{issuedCode}</b>
              </span>
            )}
          </div>

          <label className="lg-field">
            <span className="lg-label">团队名称（选填）</span>
            <input
              name="organization"
              autoComplete="organization"
              placeholder="默认作为空间名称"
              maxLength={60}
              value={team}
              onChange={(e) => setTeam(e.target.value)}
            />
          </label>

          <label className="lg-field">
            <span className="lg-label-row">
              <span className="lg-label">设置密码</span>
              <span className={`lg-field-hint num${pwdOk ? ' is-ok' : ''}`}>
                {pwdOk ? '达标' : `${pwd.length}/12 位`}
              </span>
            </span>
            <span className="lg-pw">
              <input
                name="new-password"
                type={show ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="至少 12 位"
                maxLength={72}
                value={pwd}
                onChange={(e) => {
                  setPwd(e.target.value);
                  if (error) setError('');
                }}
                required
              />
              <button
                type="button"
                className="lg-pw-toggle"
                aria-label={show ? '隐藏密码' : '显示密码'}
                onClick={() => setShow((v) => !v)}
              >
                {show ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </span>
          </label>

          {error && (
            <p className="lg-error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="lg-submit" disabled={busy}>
            <span>{busy ? '开通中…' : '注册并开通'}</span>
            {!busy && <ArrowRight size={15} className="lg-submit-ic" aria-hidden="true" />}
          </button>

          <p className="lg-terms">注册即视为同意服务协议与隐私政策</p>
        </form>
      )}
    </div>
  );
}
