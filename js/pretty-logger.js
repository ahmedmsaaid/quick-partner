// Lightweight pretty logger — safe in production, full verbose debugging on demand.
// Enable debugging in DevTools: window.__qsDebug(true)  (or add ?debug=1 to URL)
// Disable debugging:            window.__qsDebug(false)
(function () {
  const cssBase = 'background:#111;color:#fff;padding:4px 8px;border-radius:4px;font-weight:700';
  const cssInfo = 'background:linear-gradient(90deg,#06b6d4,#7c3aed);color:#fff;padding:3px 8px;border-radius:4px';
  const cssWarn = 'background:orange;color:#111;padding:3px 8px;border-radius:4px';
  const cssErr = 'background:#ef4444;color:#fff;padding:3px 8px;border-radius:4px';

  const SENSITIVE_KEY_RE = /^(authorization|password|confirmedpassword|confirmpassword|token|accesstoken|refreshtoken|otp|secret)$/i;

  function isDebugEnabled() {
    try {
      if (localStorage.getItem('qs_debug') === '1' || sessionStorage.getItem('qs_debug') === '1') {
        return true;
      }
      const d = (new URLSearchParams(window.location.search).get('debug') || '').toLowerCase();
      return d === '1' || d === 'true';
    } catch (_) {
      return false;
    }
  }

  function redact(value, depth = 0) {
    if (depth > 4 || value == null) return value;
    if (typeof value === 'string') {
      return value.replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer ***REDACTED***');
    }
    if (Array.isArray(value)) {
      return value.map((v) => redact(v, depth + 1));
    }
    if (typeof value === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(value)) {
        out[k] = SENSITIVE_KEY_RE.test(k) ? '***REDACTED***' : redact(v, depth + 1);
      }
      return out;
    }
    return value;
  }

  function fmtLabel(level) {
    return `%c[APP] %c${level}`;
  }

  const debugOn = isDebugEnabled();

  const Logger = {
    isDebug: () => isDebugEnabled(),
    info: (...args) => { if (isDebugEnabled()) console.log(fmtLabel('INFO'), cssBase, cssInfo, ...args.map((a) => redact(a))); },
    log: (...args) => { if (isDebugEnabled()) console.log(fmtLabel('LOG'), cssBase, cssInfo, ...args.map((a) => redact(a))); },
    warn: (...args) => { if (isDebugEnabled()) console.warn(fmtLabel('WARN'), cssBase, cssWarn, ...args.map((a) => redact(a))); },
    error: (...args) => console.error(fmtLabel('ERROR'), cssBase, cssErr, ...args.map((a) => redact(a))),
    event: (name, payload) => { if (isDebugEnabled()) console.log(fmtLabel('EVENT'), cssBase, cssInfo, name, redact(payload)); },
    setRemote: () => {}
  };

  window.__prettyLogger = Logger;
  window.__qsDebug = function (enable = true) {
    try {
      if (enable) {
        localStorage.setItem('qs_debug', '1');
        console.info('%c[DEBUG] Enabled. Reloading...', cssInfo);
      } else {
        localStorage.removeItem('qs_debug');
        sessionStorage.removeItem('qs_debug');
        console.info('%c[DEBUG] Disabled. Reloading...', cssWarn);
      }
      window.location.reload();
    } catch (_) {}
  };

  window.addEventListener('error', (ev) => {
    try { Logger.error('Uncaught error', ev.message || ev.error || ev); } catch (_) {}
  });

  window.addEventListener('unhandledrejection', (ev) => {
    try { Logger.error('UnhandledPromiseRejection', ev.reason); } catch (_) {}
  });

  // Only intercept fetch/XHR when Debug Mode is explicitly enabled
  if (!debugOn) return;

  if (window.fetch) {
    const _fetch = window.fetch;
    window.fetch = function (resource, init) {
      try {
        const safeInit = init ? { method: init.method || 'GET', headers: redact(init.headers), body: redact(init.body) } : undefined;
        Logger.event('fetch.req', { resource, init: safeInit });
      } catch (_) {}
      return _fetch.apply(this, arguments).then(async (res) => {
        try {
          const clone = res.clone();
          let text = '';
          try { text = await clone.text(); } catch (_) { text = '[body unreadable]'; }
          Logger.event('fetch.res', { url: res.url, status: res.status, bodyPreview: redact(text.slice(0, 512)) });
        } catch (e) { Logger.warn('fetch logging failed', e); }
        return res;
      }).catch((err) => {
        Logger.error('fetch.error', err);
        throw err;
      });
    };
  }

  (function () {
    const X = window.XMLHttpRequest;
    if (!X) return;
    function Wrapped() {
      const xhr = new X();
      const open = xhr.open;
      xhr.open = function (method, url) {
        this._log_method = method; this._log_url = url;
        return open.apply(this, arguments);
      };
      xhr.addEventListener('loadend', function () {
        try { Logger.event('xhr', { method: this._log_method, url: this._log_url, status: this.status }); } catch (_) {}
      });
      return xhr;
    }
    try { window.XMLHttpRequest = Wrapped; } catch (_) {}
  })();
})();
