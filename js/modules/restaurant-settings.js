/**
 * Extracted from restaurant.js (Refactor Phase D2)
 */
export function renderSettingsTab(parent, deps) {
    const { ui, getLanguage, setLanguage, toggleTheme, renderActiveTab } = deps;
    const isAr = getLanguage() === 'ar';

    const settingsGrid = ui.createElement('div', ['settings-grid'], {
        style: 'display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 1.5rem; width: 100%; align-items: start;'
    });

    const prefsPanel = ui.createElement('div', ['glass-panel'], {
        style: 'padding: 1.8rem; display: flex; flex-direction: column; gap: 1.2rem;'
    });

    const prefsHeader = ui.createElement('div', []);
    prefsHeader.appendChild(ui.createElementWithText('h3', isAr ? '⚙️ تفضيلات اللوحة والحساب' : '⚙️ Dashboard & Account Settings', [], { style: 'margin: 0 0 0.4rem 0; color: var(--text-primary); font-size: 1.2rem;' }));
    prefsHeader.appendChild(ui.createElementWithText('p', isAr ? 'التحكم في لغة اللوحة، المظهر الفاتح/الليلي، وتسجيل الخروج' : 'Manage interface language, display theme mode, and session logout', [], { style: 'margin: 0; color: var(--text-secondary); font-size: 0.85rem;' }));
    prefsPanel.appendChild(prefsHeader);

    // Language Option
    const currentLang = getLanguage();
    const langRow = ui.createElement('div', [], {
        style: 'display: flex; align-items: center; justify-content: space-between; padding: 1rem; background: var(--bg-card, rgba(255,255,255,0.05)); border: 1px solid var(--border-color); border-radius: 12px;'
    });
    const langTextGroup = ui.createElement('div', []);
    langTextGroup.appendChild(ui.createElementWithText('div', isAr ? '🌐 لغة اللوحة (Language)' : '🌐 Interface Language', [], { style: 'font-weight: 700; color: var(--text-primary);' }));
    langTextGroup.appendChild(ui.createElementWithText('div', currentLang === 'ar' ? 'اللغة الحالية: العربية 🇪🇬' : 'Current Language: English 🇬🇧', [], { style: 'font-size: 0.8rem; color: var(--text-secondary); margin-top: 2px;' }));
    langRow.appendChild(langTextGroup);

    const langBtn = ui.createElementWithText('button', currentLang === 'ar' ? 'English' : 'العربية', ['btn', 'btn-secondary', 'btn-sm'], {
        style: 'border-radius: 8px; padding: 0.5rem 1rem; font-weight: 700; cursor: pointer;'
    });
    langBtn.addEventListener('click', () => {
        setLanguage(currentLang === 'ar' ? 'en' : 'ar');
    });
    langRow.appendChild(langBtn);
    prefsPanel.appendChild(langRow);

    // Theme Option
    const isDark = (localStorage.getItem('qs_theme') || 'light') === 'dark';
    const themeRow = ui.createElement('div', [], {
        style: 'display: flex; align-items: center; justify-content: space-between; padding: 1rem; background: var(--bg-card, rgba(255,255,255,0.05)); border: 1px solid var(--border-color); border-radius: 12px;'
    });
    const themeTextGroup = ui.createElement('div', []);
    themeTextGroup.appendChild(ui.createElementWithText('div', isAr ? '🌙 مظهر اللوحة (Theme)' : '🌙 Display Theme', [], { style: 'font-weight: 700; color: var(--text-primary);' }));
    themeTextGroup.appendChild(ui.createElementWithText('div', isDark ? (isAr ? 'الوضع الحالي: الداكن (Dark Mode)' : 'Current: Dark Mode') : (isAr ? 'الوضع الحالي: الفاتح (Light Mode)' : 'Current: Light Mode'), [], { style: 'font-size: 0.8rem; color: var(--text-secondary); margin-top: 2px;' }));
    themeRow.appendChild(themeTextGroup);

    const themeBtn = ui.createElementWithText('button', isDark ? '☀️ Light' : '🌙 Dark', ['btn', 'btn-secondary', 'btn-sm'], {
        style: 'border-radius: 8px; padding: 0.5rem 1rem; font-weight: 700; cursor: pointer;'
    });
    themeBtn.addEventListener('click', () => {
        toggleTheme();
        renderActiveTab();
    });
    themeRow.appendChild(themeBtn);
    prefsPanel.appendChild(themeRow);

    // Logout Section
    const logoutRow = ui.createElement('div', [], {
        style: 'display: flex; align-items: center; justify-content: space-between; padding: 1rem; background: rgba(255, 71, 87, 0.08); border: 1px solid rgba(255, 71, 87, 0.3); border-radius: 12px; margin-top: 0.5rem;'
    });
    const logoutTextGroup = ui.createElement('div', []);
    logoutTextGroup.appendChild(ui.createElementWithText('div', isAr ? '🚪 تسجيل الخروج' : '🚪 Account Logout', [], { style: 'font-weight: 700; color: #ff4757;' }));
    logoutTextGroup.appendChild(ui.createElementWithText('div', isAr ? 'إنهاء الجلسة الحالية والعودة لصفحة الدخول' : 'End current session and return to login screen', [], { style: 'font-size: 0.8rem; color: var(--text-secondary); margin-top: 2px;' }));
    logoutRow.appendChild(logoutTextGroup);

    const logoutBtn = ui.createElementWithText('button', isAr ? 'خروج' : 'Logout', ['btn', 'btn-danger', 'btn-sm'], {
        style: 'border-radius: 8px; padding: 0.5rem 1.2rem; font-weight: 700; cursor: pointer;'
    });
    logoutBtn.addEventListener('click', () => {
        const desktopLogout = document.getElementById('btn-logout');
        if (desktopLogout) {
            desktopLogout.click();
        } else {
            localStorage.removeItem('qs_vendor_token');
            localStorage.removeItem('qs_vendor_user');
            window.location.replace('login.html');
        }
    });
    logoutRow.appendChild(logoutBtn);
    prefsPanel.appendChild(logoutRow);

    settingsGrid.appendChild(prefsPanel);
    parent.appendChild(settingsGrid);
}
