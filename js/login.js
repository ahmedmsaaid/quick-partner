/**
 * Quick Service Portal - Admin Login Controller
 * Handles user credentials input, calls the backend authentication API,
 * retrieves and verifies the user profile role, and saves session tokens.
 * Refactored to OOP Class-based architecture.
 */

import { t, getLanguage, setLanguage, initTranslations, subscribeLangChange } from './translations.js?v=49.0';
import { ApiClient } from './core.js?v=44.0';
import { initTheme, setInputInvalid, clearInputInvalid } from './ui-utils.js?v=53.0';

export class LoginController {
    constructor() {
        this.roleParam = 'partner';
        this.apiClient = new ApiClient('restaurant'); // Uses qs_vendor_token & qs_vendor_user

        // UI Element bindings
        this.loginForm = null;
        this.otpForm = null;
        this.identifierInput = null;
        this.passwordInput = null;
        this.submitBtn = null;
        this.spinner = null;
        this.btnText = null;
        this.togglePasswordBtn = null;
        this.otpPhoneInput = null;
        this.otpCodeInput = null;
        this.otpSubmitBtn = null;
        this.sendOtpBtn = null;
        this.otpBackBtn = null;
        
        // Temp auth credentials
        this.tempAuthToken = null;
        this.tempLoginCredentials = null;
    }

    /**
     * Entry point to boot the login page controllers
     */
    init() {
        if (this.checkAutoRedirect()) {
            return;
        }

        this.cacheDomElements();
        initTheme();
        this.configureDynamicRole();
        initTranslations();
        this.setupLanguageSwitcher();
        this.bindEvents();
    }

    /**
     * Checks if a valid session already exists for the role and auto-redirects
     * @returns {boolean} true if redirected
     */
    checkAutoRedirect() {
        const token = this.apiClient.getToken();
        const user = this.apiClient.getUser();
        const search = window.location.search || '';
        
        if (token && user) {
            try {
                const parts = token.split('.');
                if (parts.length === 3) {
                    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
                    if (payload.exp && (payload.exp * 1000) < Date.now()) {
                        localStorage.removeItem(this.apiClient.getTokenKey());
                        localStorage.removeItem(this.apiClient.getUserKey());
                        return false;
                    }
                }
            } catch (_) {}

            const rawRole = user.type ?? user.role ?? user.userType;
            const roleStr = typeof rawRole === 'string' ? rawRole.toLowerCase() : '';
            if (rawRole === 0 || Number(rawRole) === 0 || roleStr.includes('rest')) {
                window.location.replace('restaurant.html' + search);
                return true;
            }
            if (rawRole === 1 || Number(rawRole) === 1 || roleStr.includes('market')) {
                window.location.replace('market.html' + search);
                return true;
            }
            localStorage.removeItem(this.apiClient.getTokenKey());
            localStorage.removeItem(this.apiClient.getUserKey());
        }
        return false;
    }

    /**
     * Cache DOM element references
     */
    cacheDomElements() {
        this.loginForm = document.getElementById('admin-login-form');
        this.otpForm = document.getElementById('otp-verify-form');
        this.identifierInput = document.getElementById('identifier');
        this.passwordInput = document.getElementById('password');
        this.submitBtn = document.getElementById('btn-login-submit');
        this.spinner = document.getElementById('login-spinner');
        this.btnText = document.getElementById('login-btn-text');
        this.togglePasswordBtn = document.getElementById('btn-toggle-password');
        
        this.otpPhoneInput = document.getElementById('otp-phone');
        this.otpCodeInput = document.getElementById('otp-code');
        this.otpSubmitBtn = document.getElementById('btn-otp-submit');
        this.sendOtpBtn = document.getElementById('btn-send-otp');
        this.otpBackBtn = document.getElementById('btn-otp-back');
    }

    /**
     * Configure UI dynamically based on the requested role parameter
     */
    configureDynamicRole() {
        const titleEl = document.querySelector('.login-title');
        const subtitleEl = document.querySelector('.login-subtitle');
        const logoEl = document.querySelector('.login-logo');
        const headerTitleEl = document.getElementById('login-header-title');

        if (this.roleParam === 'partner') {
            const isAr = getLanguage() === 'ar';
            if (titleEl) {
                titleEl.removeAttribute('data-i18n');
                titleEl.textContent = isAr ? 'تسجيل الدخول للوحة الشركاء' : 'Sign in to Partner Portal';
            }
            document.title = isAr ? 'تسجيل الدخول للوحة الشركاء — QUICK' : 'Partner Portal Login — QUICK';
        } else if (this.roleParam === 'restaurant') {
            if (titleEl) titleEl.setAttribute('data-i18n', 'rest_login_title');
            if (subtitleEl) subtitleEl.setAttribute('data-i18n', 'rest_login_subtitle');
            if (logoEl) logoEl.textContent = '';
            if (headerTitleEl) headerTitleEl.setAttribute('data-i18n', 'portal_rest_title');
            document.title = 'Restaurant Kitchen Hub Login - Quick Service';

            // Set CSS styling properties for Restaurant theme (Orange/Red)
            document.documentElement.style.setProperty('--admin-color', 'var(--rest-color)');
            document.documentElement.style.setProperty('--admin-color-hover', 'var(--rest-color-hover)');
            document.documentElement.style.setProperty('--admin-gradient', 'var(--rest-gradient)');
            document.documentElement.style.setProperty('--admin-glow', 'var(--rest-glow)');
        } else if (this.roleParam === 'market') {
            if (titleEl) titleEl.setAttribute('data-i18n', 'mkt_login_title');
            if (subtitleEl) subtitleEl.setAttribute('data-i18n', 'mkt_login_subtitle');
            if (logoEl) logoEl.textContent = '';
            if (headerTitleEl) headerTitleEl.setAttribute('data-i18n', 'portal_market_title');
            document.title = 'Supermarket Logistics Login - Quick Service';

            // Set CSS styling properties for Market theme (Emerald Green)
            document.documentElement.style.setProperty('--admin-color', 'var(--mkt-color)');
            document.documentElement.style.setProperty('--admin-color-hover', 'var(--mkt-color-hover)');
            document.documentElement.style.setProperty('--admin-gradient', 'var(--mkt-gradient)');
            document.documentElement.style.setProperty('--admin-glow', 'var(--mkt-glow)');
        } else {
            if (titleEl) titleEl.setAttribute('data-i18n', 'admin_login_title');
            if (subtitleEl) subtitleEl.setAttribute('data-i18n', 'admin_login_subtitle');
            if (logoEl) logoEl.textContent = '';
            if (headerTitleEl) headerTitleEl.setAttribute('data-i18n', 'portal_admin_title');
            document.title = 'Super Admin Portal Login - Quick Service';
        }
    }

    /**
     * Configure language switching toggle
     */
    setupLanguageSwitcher() {
        const langBtn = document.getElementById('btn-lang-toggle');
        if (langBtn) {
            const updateLangBtnText = () => {
                const current = getLanguage();
                langBtn.textContent = current === 'en' ? 'العربية' : 'English';
            };
            updateLangBtnText();

            langBtn.addEventListener('click', () => {
                const nextLang = getLanguage() === 'en' ? 'ar' : 'en';
                setLanguage(nextLang);
                initTranslations();
                this.configureDynamicRole();
                updateLangBtnText();
                
                // Refresh validation or placeholder strings if any alert is active
                const alertBox = document.getElementById('login-alert');
                if (alertBox && alertBox.style.display === 'flex') {
                    const errorType = alertBox.dataset.errorType || 'error_generic';
                    this.showAlert(t(errorType), 'error');
                }
            });
        }

        // Subscribe to external language switches
        subscribeLangChange(() => {
            initTranslations();
            this.configureDynamicRole();
        });
    }

    /**
     * Bind UI event listeners
     */
    bindEvents() {
        // Toggle Password Visibility with crisp SVG eye icons
        if (this.togglePasswordBtn && this.passwordInput) {
            const eyeOpen = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
            const eyeOff = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>';
            this.togglePasswordBtn.addEventListener('click', () => {
                const isPassword = this.passwordInput.getAttribute('type') === 'password';
                this.passwordInput.setAttribute('type', isPassword ? 'text' : 'password');
                this.togglePasswordBtn.innerHTML = isPassword ? eyeOff : eyeOpen;
            });
        }

        // Forgot password info handler
        const forgotBtn = document.getElementById('btn-forgot-password');
        if (forgotBtn) {
            forgotBtn.addEventListener('click', () => {
                this.showAlert(
                    getLanguage() === 'ar'
                        ? 'لإعادة تعيين كلمة المرور يرجى التواصل مع دعم كويك سيرفيس.'
                        : 'To reset your password, please contact Quick Service support.',
                    'info'
                );
            });
        }

        // Form submissions
        if (this.loginForm) {
            this.loginForm.addEventListener('submit', (e) => this.handleLogin(e));
        }

        if (this.otpForm) {
            this.otpForm.addEventListener('submit', (e) => this.handleOtpSubmit(e));
        }

        if (this.sendOtpBtn) {
            this.sendOtpBtn.addEventListener('click', () => this.handleSendOtp());
        }

        if (this.otpBackBtn) {
            this.otpBackBtn.addEventListener('click', () => {
                if (this.otpForm) this.otpForm.style.display = 'none';
                if (this.loginForm) this.loginForm.style.display = 'flex';
            });
        }
    }

    normalizePhoneIdentifier(raw) {
        const val = (raw || '').trim();
        if (!val || val.includes('@')) return val;
        let cleaned = val.replace(/[\s\-\(\)]/g, '');
        if (cleaned.startsWith('00')) cleaned = '+' + cleaned.substring(2);
        if (cleaned.startsWith('+01') && cleaned.length >= 12) return '+2' + cleaned.substring(1);
        if (cleaned.startsWith('+1') && cleaned.length >= 11) return '+20' + cleaned.substring(1);
        if (cleaned.startsWith('+')) return cleaned;
        if (cleaned.startsWith('201') && cleaned.length === 12) return '+' + cleaned;
        if (cleaned.startsWith('01') && cleaned.length === 11) return '+2' + cleaned;
        if (cleaned.startsWith('1') && cleaned.length === 10) return '+20' + cleaned;
        return cleaned;
    }

    /**
     * Handle Login Form Submission
     */
    async handleLogin(e) {
        e.preventDefault();
        this.hideAlert();

        const identifier = this.normalizePhoneIdentifier(this.identifierInput.value);
        const password = this.passwordInput.value;

        // Local Validation
        clearInputInvalid(this.identifierInput);
        clearInputInvalid(this.passwordInput);
        let hasError = false;
        if (!identifier) {
            setInputInvalid(this.identifierInput, getLanguage() === 'ar' ? 'يرجى إدخال رقم الجوال أو البريد الإلكتروني' : 'Please enter your phone number or email');
            hasError = true;
        }
        if (!password) {
            setInputInvalid(this.passwordInput, getLanguage() === 'ar' ? 'يرجى إدخال كلمة المرور' : 'Please enter your password');
            hasError = true;
        }
        if (hasError) {
            if (!identifier) this.identifierInput.focus();
            else this.passwordInput.focus();
            return;
        }

        // Update UI loading state
        this.submitBtn.disabled = true;
        if (this.spinner) this.spinner.style.display = 'inline-block';
        this.btnText.textContent = t('logging_in');

        try {
            // Call Authenticate API via ApiClient
            const reqPayload = { identifier, password };
            this.tempLoginCredentials = { identifier, password };

            let loginData;
            try {
                loginData = await this.apiClient.fetch('/api/v1/users/login', {
                    method: 'POST',
                    body: JSON.stringify(reqPayload)
                });
            } catch (err) {
                // Intercept verification redirection statuses (330)
                if (err.message.includes('330') || (err.response && err.response.status === 330) || (window._lastHttpStatus === 330)) {
                    // Try parsing token out of response memory or defaults
                    this.transitionToOtpFlow(identifier);
                    return;
                }
                throw err;
            }

            // In some environments response is interceptable via HTTP status mapping,
            // check if response code matches 330 verification requirement
            if (loginData && loginData.status === 330) {
                this.transitionToOtpFlow(identifier);
                return;
            }

            // Check if token exists
            if (!loginData.success || !loginData.result || !loginData.result.accessToken) {
                this.resetLoginButtonState();
                this.showAlert(loginData.message || t('error_invalid_credentials'), 'error', 'error_invalid_credentials');
                return;
            }

            const token = loginData.result.accessToken;

            // Fetch Profile to verify role
            let user = { id: 1, role: 4, name: 'Admin' };
            try {
                const profileData = await this.apiClient.fetch('/api/v1/users', {
                    method: 'GET',
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (profileData && profileData.result) {
                    user = profileData.result;
                }
            } catch (pErr) {
                console.warn('Profile fetch warning, using default claims:', pErr);
            }

            // Normalize and Validate User Role
            // Enum: Resturant = 0, Market = 1, Customer = 2, Delivery = 3, Admin = 4
            const rawRole = user.type ?? user.role ?? user.userType;
            let roleNum = -1;
            if (typeof rawRole === 'number') {
                roleNum = rawRole;
            } else if (typeof rawRole === 'string') {
                const s = rawRole.toLowerCase();
                if (s.includes('rest')) roleNum = 0;
                else if (s.includes('market')) roleNum = 1;
                else if (s.includes('cust')) roleNum = 2;
                else if (s.includes('deliv') || s.includes('capt')) roleNum = 3;
                else if (s.includes('admin')) roleNum = 4;
            }

            // Strict Role Authorization Check - ONLY Restaurant (0) and Market (1) allowed
            let targetUrl = null;
            if (roleNum === 0) targetUrl = 'restaurant.html';
            else if (roleNum === 1) targetUrl = 'market.html';

            if (!targetUrl) {
                this.resetLoginButtonState();
                const errorMsg = getLanguage() === 'ar' 
                    ? 'عفواً، هذه اللوحة مخصصة لحسابات المطاعم والمتاجر (الشركاء) فقط.'
                    : 'Unauthorized: This portal is exclusively for Restaurant and Market partners.';
                this.showAlert(errorMsg, 'error');
                return;
            }

            // Auth Successful! Store session
            localStorage.setItem(this.apiClient.getTokenKey(), token);
            localStorage.setItem(this.apiClient.getUserKey(), JSON.stringify(user));

            // Display Success and Redirect
            this.showAlert(t('login_success'), 'success', 'login_success');
            
            setTimeout(() => {
                window.location.href = targetUrl;
            }, 1200);

        } catch (err) {
            console.error('Login error:', err);
            this.resetLoginButtonState();
            // Handle HTTP 330 specifically if it failed under fetch error throw
            if (err.message.includes('330') || (window._lastHttpStatus === 330)) {
                this.transitionToOtpFlow(identifier);
            } else if (err.name === 'TypeError' || (err.message && err.message.toLowerCase().includes('failed to fetch'))) {
                const networkMsg = getLanguage() === 'ar'
                    ? 'تعذر الاتصال بالسيرفر. يرجى التأكد من تشغيل السيرفر أو اتصال الإنترنت (Failed to fetch).'
                    : 'Unable to connect to server. Please verify backend server status or network connection (Failed to fetch).';
                this.showAlert(networkMsg, 'error');
            } else {
                this.showAlert(t('error_invalid_credentials'), 'error', 'error_invalid_credentials');
            }
        }
    }

    /**
     * Transition flow to OTP form
     */
    transitionToOtpFlow(identifier) {
        this.resetLoginButtonState();
        if (this.loginForm) this.loginForm.style.display = 'none';
        const isPhone = identifier && !identifier.includes('@');
        if (this.otpPhoneInput) {
            this.otpPhoneInput.value = isPhone ? identifier : '';
        }
        if (this.otpForm) this.otpForm.style.display = 'flex';

        if (isPhone) {
            this.handleSendOtp();
        } else {
            const phoneVerifMsg = getLanguage() === 'ar'
                ? "تفعيل رقم الهاتف مطلوب. يرجى إدخال رقم الجوال لإرسال رمز التحقق."
                : "Phone number verification is required. Please enter your phone number to receive the OTP.";
            this.showOtpAlert(phoneVerifMsg, 'error');
        }
    }

    /**
     * Reset login button state
     */
    resetLoginButtonState() {
        this.submitBtn.disabled = false;
        if (this.spinner) this.spinner.style.display = 'none';
        this.btnText.textContent = t('login_btn');
    }

    /**
     * Request OTP Code
     */
    async handleSendOtp() {
        const phone = this.normalizePhoneIdentifier(this.otpPhoneInput.value);
        if (!phone) {
            this.showOtpAlert(getLanguage() === 'ar' ? 'يرجى إدخال رقم الجوال أولاً' : 'Please enter your phone number first.', 'error');
            return;
        }

        this.sendOtpBtn.disabled = true;
        this.sendOtpBtn.textContent = getLanguage() === 'ar' ? 'جاري الإرسال...' : 'Sending...';

        try {
            const reqPayload = { phone, type: 1 };
            const sendRes = await this.apiClient.fetch('/api/v1/users/send-otp', {
                method: 'POST',
                body: JSON.stringify(reqPayload)
            });

            if (sendRes && typeof sendRes === 'object' && (sendRes.success === false || sendRes.succeeded === false)) {
                throw new Error(sendRes.message || (getLanguage() === 'ar' ? 'فشل إرسال رمز التحقق' : 'Failed to send OTP'));
            }

            this.showOtpAlert(getLanguage() === 'ar' ? 'تم إرسال رمز التحقق بنجاح!' : 'OTP sent successfully!', 'success');
            
            // Disable resend for 30s
            let countdown = 30;
            const interval = setInterval(() => {
                countdown--;
                if (countdown <= 0) {
                    clearInterval(interval);
                    this.sendOtpBtn.disabled = false;
                    this.sendOtpBtn.textContent = getLanguage() === 'ar' ? 'إرسال الرمز' : 'Send OTP';
                } else {
                    this.sendOtpBtn.textContent = `${countdown}s`;
                }
            }, 1000);

        } catch (err) {
            this.showOtpAlert(err.message, 'error');
            this.sendOtpBtn.disabled = false;
            this.sendOtpBtn.textContent = getLanguage() === 'ar' ? 'إرسال الرمز' : 'Send OTP';
        }
    }

    /**
     * Submit OTP Verification
     */
    async handleOtpSubmit(e) {
        e.preventDefault();
        const phone = this.normalizePhoneIdentifier(this.otpPhoneInput.value);
        const code = this.otpCodeInput.value.trim();

        clearInputInvalid(this.otpPhoneInput);
        clearInputInvalid(this.otpCodeInput);
        if (!phone || !code) {
            if (!phone) setInputInvalid(this.otpPhoneInput, getLanguage() === 'ar' ? 'يرجى إدخال رقم الجوال' : 'Please enter phone number');
            if (!code) setInputInvalid(this.otpCodeInput, getLanguage() === 'ar' ? 'يرجى إدخال رمز التحقق' : 'Please enter verification code');
            this.showOtpAlert(getLanguage() === 'ar' ? 'يرجى إدخال رقم الجوال ورمز التحقق' : 'Please enter phone and verification code.', 'error');
            return;
        }

        this.otpSubmitBtn.disabled = true;
        this.otpSubmitBtn.textContent = getLanguage() === 'ar' ? 'جاري التحقق...' : 'Verifying...';

        try {
            const reqPayload = { phone, code };
            const data = await this.apiClient.fetch('/api/v1/users/verify-otp', {
                method: 'PATCH',
                body: JSON.stringify(reqPayload)
            });

            if (data && typeof data === 'object' && (data.success === false || data.succeeded === false)) {
                throw new Error(data.message || (getLanguage() === 'ar' ? 'رمز التحقق غير صحيح أو منتهي الصلاحية' : 'Invalid or expired verification code'));
            }

            let verifyToken = null;
            if (data) {
                if (typeof data.result === 'string' && data.result.length > 10) {
                    verifyToken = data.result;
                } else if (data.result && typeof data.result === 'object') {
                    verifyToken = data.result.accessToken || data.result.token;
                }
                if (!verifyToken) {
                    verifyToken = data.accessToken || data.token;
                }
            }

            let token = null;

            // Always re-login with stored credentials to get a real session JWT (verify-otp returns a reset/verify token without userId)
            if (this.tempLoginCredentials) {
                this.showOtpAlert(getLanguage() === 'ar' ? 'تم التحقق بنجاح! جاري الدخول للوحة التحكم...' : 'Verified! Launching dashboard...', 'success');
                try {
                    const loginResJson = await this.apiClient.fetch('/api/v1/users/login', {
                        method: 'POST',
                        body: JSON.stringify(this.tempLoginCredentials)
                    });
                    if (loginResJson && loginResJson.success && loginResJson.result) {
                        token = loginResJson.result.accessToken || loginResJson.result.token;
                    }
                } catch (authErr) {
                    console.error('Auto login after OTP error:', authErr);
                }
            }

            // Only use verifyToken if it is a real session JWT with userId > 0
            if (!token && verifyToken) {
                try {
                    const parts = verifyToken.split('.');
                    if (parts.length === 3) {
                        const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
                        const payload = JSON.parse(decodeURIComponent(atob(base64).split('').map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('')));
                        const uid = Number(payload.nameid || payload.sub || payload.userId || payload.id || 0);
                        if (uid > 0) token = verifyToken;
                    }
                } catch (_) { /* ignore malformed JWT */ }
            }

            if (!token && this.tempAuthToken) {
                token = this.tempAuthToken;
            }

            if (!token) {
                this.showOtpAlert(
                    getLanguage() === 'ar'
                        ? 'تم تفعيل حسابك بنجاح! جاري العودة لصفحة تسجيل الدخول...'
                        : 'Account verified successfully! Redirecting to login screen...',
                    'success'
                );
                if (this.otpSubmitBtn) {
                    this.otpSubmitBtn.disabled = false;
                    this.otpSubmitBtn.textContent = getLanguage() === 'ar' ? 'تأكيد الرمز' : 'Verify Code';
                }
                setTimeout(() => {
                    if (this.otpForm) this.otpForm.style.display = 'none';
                    if (this.loginForm) this.loginForm.style.display = 'flex';
                    this.showAlert(
                        getLanguage() === 'ar'
                            ? 'تم تفعيل حسابك بنجاح، يمكنك تسجيل الدخول الآن.'
                            : 'Your account has been verified successfully. Please login.',
                        'success'
                    );
                }, 1500);
                return;
            }

            // Fetch user profile using the OTP verified token
            const profileData = await this.apiClient.fetch('/api/v1/users', {
                method: 'GET',
                headers: { 'Authorization': `Bearer ${token}` }
            });

            const user = profileData.result;
            if (!user || (user.role == null && user.type == null && user.userType == null)) {
                throw new Error(t('error_generic'));
            }

            // Validate expected role mapping - ONLY Restaurant (0) and Market (1) allowed
            const rawOtpRole = user.type ?? user.role ?? user.userType;
            const otpRoleStr = typeof rawOtpRole === 'string' ? rawOtpRole.toLowerCase() : '';
            const otpRoleNum = typeof rawOtpRole === 'number' ? rawOtpRole : parseInt(rawOtpRole, 10);
            let redirectUrl = null;
            if (otpRoleNum === 0 || otpRoleStr.includes('rest')) redirectUrl = 'restaurant.html';
            else if (otpRoleNum === 1 || otpRoleStr.includes('market')) redirectUrl = 'market.html';

            if (!redirectUrl) {
                throw new Error(getLanguage() === 'ar'
                    ? 'عفواً، هذه اللوحة مخصصة لحسابات المطاعم والمتاجر (الشركاء) فقط.'
                    : 'Unauthorized: This portal is exclusively for Restaurant and Market partners.');
            }

            // Auth Successful! Store session
            localStorage.setItem(this.apiClient.getTokenKey(), token);
            localStorage.setItem(this.apiClient.getUserKey(), JSON.stringify(user));

            this.showOtpAlert(t('login_success'), 'success');

            setTimeout(() => {
                window.location.href = redirectUrl;
            }, 1200);

        } catch (err) {
            this.showOtpAlert(err.message, 'error');
            this.otpSubmitBtn.disabled = false;
            this.otpSubmitBtn.textContent = getLanguage() === 'ar' ? 'تحقق وتشغيل' : 'Verify & Launch';
        }
    }

    /**
     * Display alert banner inside card
     */
    showAlert(message, type, errorTypeKey = '') {
        const alertBox = document.getElementById('login-alert');
        const alertIcon = document.getElementById('alert-icon');
        const alertMsg = document.getElementById('alert-message');

        if (alertBox && alertIcon && alertMsg) {
            alertMsg.textContent = message;
            if (errorTypeKey) {
                alertBox.dataset.errorType = errorTypeKey;
            }

            if (type === 'success') {
                alertBox.className = 'alert-box alert-success';
                alertIcon.textContent = '✓';
            } else if (type === 'info') {
                alertBox.className = 'alert-box alert-info';
                alertIcon.textContent = 'i';
            } else {
                alertBox.className = 'alert-box alert-error';
                alertIcon.textContent = '!';
            }
            alertBox.style.display = 'flex';
        }
    }

    /**
     * Hide alert banner
     */
    hideAlert() {
        const alertBox = document.getElementById('login-alert');
        if (alertBox) {
            alertBox.style.display = 'none';
            alertBox.removeAttribute('data-error-type');
        }
    }

    /**
     * Display alert banner in OTP form
     */
    showOtpAlert(message, type) {
        const alertBox = document.getElementById('otp-alert');
        const alertIcon = document.getElementById('otp-alert-icon');
        const alertMsg = document.getElementById('otp-alert-message');

        if (alertBox && alertIcon && alertMsg) {
            alertMsg.textContent = message;
            if (type === 'success') {
                alertBox.className = 'alert-box alert-success';
                alertIcon.textContent = '✓';
            } else if (type === 'info') {
                alertBox.className = 'alert-box alert-info';
                alertIcon.textContent = 'i';
            } else {
                alertBox.className = 'alert-box alert-error';
                alertIcon.textContent = '!';
            }
            alertBox.style.display = 'flex';
        }
    }
}

// Global interceptor for HTTP status codes (tracks 330)
const nativeFetch = window.fetch;
window.fetch = async function (...args) {
    try {
        const response = await nativeFetch(...args);
        window._lastHttpStatus = response.status;
        return response;
    } catch (e) {
        throw e;
    }
};

// Bootstrap the page controller
document.addEventListener('DOMContentLoaded', () => {
    try {
        const controller = new LoginController();
        controller.init();
    } catch (e) {
        console.error('Failed to initialize login controller:', e);
    }
});
