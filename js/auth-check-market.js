(function() {
    const renderAuthDialog = () => {
        window.__qsAuthBlocked = true;
        if (document.getElementById('auth-check-dialog-overlay')) return;
        const overlay = document.createElement('div');
        overlay.id = 'auth-check-dialog-overlay';
        overlay.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100vw;
            height: 100vh;
            background: rgba(10, 25, 27, 0.94);
            backdrop-filter: blur(10px);
            -webkit-backdrop-filter: blur(10px);
            z-index: 999999;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 1.5rem;
            box-sizing: border-box;
            font-family: 'Cairo', sans-serif;
        `;

        overlay.innerHTML = `
            <div role="dialog" aria-modal="true" aria-labelledby="auth-dialog-title" style="
                background: #ffffff;
                border-radius: 16px;
                max-width: 460px;
                width: 100%;
                padding: 2.25rem 1.75rem;
                text-align: center;
                box-shadow: 0 20px 50px rgba(0,0,0,0.4);
                border: 2px solid #FF9800;
                direction: rtl;
            ">
                <h2 id="auth-dialog-title" style="font-size: 1.35rem; font-weight: 800; color: #004D40; margin: 0 0 0.75rem 0;">تسجيل الدخول مطلوب!</h2>
                <p style="font-size: 0.95rem; color: #5f6f72; line-height: 1.6; margin: 0 0 1.75rem 0;">
                    عفواً، انتهت صلاحية الجلسة الحالية أو لم يتم تسجيل الدخول بعد. يرجى التوجه لصفحة الدخول وتسجيل الدخول بحساب الماركت للمتابعة.
                </p>
                <button id="btn-clear-cache-redirect"style="
                    width: 100%;
                    padding: 1rem 1.25rem;
                    background: linear-gradient(135deg, #004D40 0%, #00796B 100%);
                    color: #ffffff;
                    border: none;
                    border-radius: 10px;
                    font-size: 0.98rem;
                    font-weight: 800;
                    font-family: 'Cairo', sans-serif;
                    cursor: pointer;
                    box-shadow: 0 4px 14px rgba(0,77,64,0.35);
                "> التوجيه لصفحة الدخول</button>
            </div>
        `;

        document.body.appendChild(overlay);

        const btn = overlay.querySelector('#btn-clear-cache-redirect');
        if (btn) {
            btn.onclick = () => {
                localStorage.removeItem('qs_vendor_token');
                localStorage.removeItem('qs_vendor_user');
                sessionStorage.clear();
                window.location.replace('login.html');
            };
            btn.focus();
            overlay.addEventListener('keydown', (e) => {
                if (e.key === 'Tab') {
                    e.preventDefault();
                    btn.focus();
                }
            });
        }
    };

    window.showAuthRequiredDialog = renderAuthDialog;

    let token = localStorage.getItem('qs_vendor_token');
    let userJson = localStorage.getItem('qs_vendor_user');
    let isValid = false;

    if (token && userJson) {
        try {
            const parts = token.split('.');
            if (parts.length === 3) {
                const payload = JSON.parse(atob(parts[1]));
                if (payload.exp && (payload.exp * 1000) < Date.now()) {
                    console.warn(' [AuthCheck] Token has expired.');
                    localStorage.removeItem('qs_vendor_token');
                    localStorage.removeItem('qs_vendor_user');
                    token = null;
                }
            }
        } catch (_) {}

        if (token) {
            try {
                const u = JSON.parse(userJson);
                const r = u.type ?? u.role ?? u.userType;
                const s = typeof r === 'string' ? r.toLowerCase() : '';
                // Partner portal: Market (1) only; redirect Restaurant (0) to restaurant.html; block everyone else (including Admin 4)
                if (r === 1 || Number(r) === 1 || s.includes('market')) {
                    isValid = true;
                } else if (r === 0 || Number(r) === 0 || s.includes('rest')) {
                    window.location.replace('restaurant.html' + (window.location.search || ''));
                    return;
                }
            } catch (_) {}
        }
    }

    if (!isValid) {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', renderAuthDialog);
        } else {
            renderAuthDialog();
        }
    }
})();
