/**
 * Quick Service Portal - Restaurant Dashboard Module
 * Manages live incoming order queues, Web Audio loops buzzer alarms, Kitchen Kanban boards,
 * menu customizer modifiers, and emergency closure overlays.
 */

import * as ui from './ui-utils.js?v=56.0';
import { t, getLanguage, setLanguage, initTranslations, subscribeLangChange } from './translations.js?v=49.0';
import { ApiClient, ImageService, Logger } from './core.js?v=44.0';
import { initFCMNotificationService } from './fcm-helper.js?v=45.0';
import { initSignalRNotificationService, stopSignalRConnection } from './signalr-helper.js?v=45.0';
import { renderMerchantOverview, renderMerchantWallet } from './modules/merchant-financial.js?v=51.0';
import { renderSettingsTab } from './modules/restaurant-settings.js?v=1.1';
import { createSchedulesModule } from './modules/restaurant-schedules.js?v=1.2';
import { createBranchesModule } from './modules/restaurant-branches.js?v=1.3';
import { createCategoriesModule } from './modules/restaurant-categories.js?v=1.0';
import { createDiscountsModule } from './modules/restaurant-discounts.js?v=1.0';
import { createOffersModule } from './modules/restaurant-offers.js?v=1.3';
import { createProfileModule } from './modules/restaurant-profile.js?v=1.1';
import { createChatsModule } from './modules/restaurant-chats.js?v=1.0';
import { createMenuModule } from './modules/restaurant-menu.js?v=1.5';
import { createOrdersModule } from './modules/restaurant-orders.js?v=1.6';
console.log('restaurant.js module loaded');

function clearInvalid(inputEl) {
    if (!inputEl) return;
    if (typeof ui.clearInputInvalid === 'function') {
        ui.clearInputInvalid(inputEl);
    } else {
        inputEl.classList.remove('input-invalid');
        const next = inputEl.nextElementSibling;
        if (next && next.classList.contains('validation-error-msg')) next.remove();
    }
}

let activeTab = 'queue';
let myRestaurantId = null;
let restaurantMenu = [];
let orders = [];
let categories = []; // In-memory categories state
let discounts = []; // In-memory discounts state
let offers = []; // In-memory offers state
let branches = []; // In-memory branches state
const { refreshBranches, renderBranchesTab, showAddBranchModal, showEditBranchModal, handleDeleteBranch } = createBranchesModule({ apiFetch, ui, getLanguage, t, getOwnerId: () => myRestaurantId, getBranches: () => branches, setBranches: (v) => { branches = v; }, getActiveTab: () => activeTab, renderActiveTab });
let categoriesLoaded = false;
let discountsLoaded = false;
const { refreshCategories, renderCategoriesTab, showAddCategoryModal, showEditCategoryModal, handleDeleteCategory } = createCategoriesModule({ apiFetch, uploadImage, getImageUrl, ui, getLanguage, t, getOwnerId: () => myRestaurantId, getCategories: () => categories, setCategories: (v) => { categories = v; }, setCategoriesLoaded: (v) => { categoriesLoaded = v; }, getMenu: () => restaurantMenu, setMenu: (v) => { restaurantMenu = v; }, getActiveTab: () => activeTab, renderActiveTab });
const { refreshDiscounts, renderDiscountsTab, showAddDiscountModal, handleDeleteDiscount } = createDiscountsModule({ apiFetch, ui, getLanguage, t, getOwnerId: () => myRestaurantId, getDiscounts: () => discounts, setDiscounts: (v) => { discounts = v; }, setDiscountsLoaded: (v) => { discountsLoaded = v; }, getActiveTab: () => activeTab, renderActiveTab });
let offersLoaded = false;
const { refreshOffers, renderOffersTab, showAddRestOfferModal, showEditRestOfferModal, handleRestDeleteOffer } = createOffersModule({ apiFetch, uploadImage, getImageUrl, clearInvalid, ui, getLanguage, t, getOwnerId: () => myRestaurantId, getOffers: () => offers, setOffers: (v) => { offers = v; }, setOffersLoaded: (v) => { offersLoaded = v; }, getMenu: () => restaurantMenu, getActiveTab: () => activeTab, renderActiveTab });
let branchesLoaded = false;
let profileLoaded = false;
let schedules = [];
const { renderScheduleTab, refreshSchedules, deleteScheduleApi, formatScheduleTime, showScheduleModal, getDayName } = createSchedulesModule({ apiFetch, ui, getLanguage, t, getOwnerId: () => myRestaurantId, getSchedules: () => schedules, setSchedules: (v) => { schedules = v; } });
const { renderProfileTab } = createProfileModule({ apiFetch, uploadImage, getImageUrl, ui, getLanguage, t, parseUserDescription, toggleBusyStatus, updateHeaderVendorName, getSchedules: () => schedules, refreshSchedules, deleteScheduleApi, formatScheduleTime, showScheduleModal, getDayName });
let menuLoaded = false;
const { refreshMenu, renderMenuTab, buildProductDiscountControl, showEditItemModal, showAddRestaurantMenuModal } = createMenuModule({ apiFetch, uploadImage, getImageUrl, parseProductDescription, ui, getLanguage, t, getOwnerId: () => myRestaurantId, getMenu: () => restaurantMenu, setMenu: (v) => { restaurantMenu = v; }, setMenuLoaded: (v) => { menuLoaded = v; }, getCategories: () => categories, getDiscounts: () => discounts, getActiveTab: () => activeTab, renderActiveTab });
const { refreshOrders, updateStatus, renderQueueTab, showAcceptTimeModal, showDeclineReasonModal, renderProgressTab, showOrderDetailModal } = createOrdersModule({ apiFetch, ui, getLanguage, t, getOwnerId: () => myRestaurantId, setOwnerId: (v) => { myRestaurantId = v; }, getMenu: () => restaurantMenu, refreshMenu, getOffers: () => offers, getOrders: () => orders, setOrders: (v) => { orders = v; }, getKnownOrderIds: () => knownOrderIds, setKnownOrderIds: (v) => { knownOrderIds = v; }, mapBackendStatusToLocal, mapLocalStatusToBackend, updateBadges, checkBuzzerAlarm, renderActiveTab });
const { renderChatsTab, renderChatRoom, openDashboardChat, stopChatPolling } = createChatsModule({ apiFetch, getImageUrl, ui, getLanguage });
let schedulesLoaded = false;
let knownOrderIds = null;

// Initialize Core OOP classes
const apiClient = new ApiClient('restaurant');
const imageService = new ImageService(apiClient);

// Production: all requests go directly to the live backend API (no mock branch/user handlers)

// Delegation helpers maintaining backwards compatibility
async function apiFetch(path, options = {}) {
    return apiClient.fetch(path, options);
}

async function uploadImage(file) {
    return imageService.uploadImage(file, 1);
}

function getImageUrl(photo) {
    return imageService.getImageUrl(photo);
}

function logHttp(method, url, reqBody, status, resBody) {
    Logger.logHttp(method, url, reqBody, status, resBody, 'restaurant');
}

// Helper: Parse description for modifiers and custom category
function parseProductDescription(rawDesc) {
    if (rawDesc && rawDesc.includes('__MODS__')) {
        const startIdx = rawDesc.indexOf('{');
        const endIdx = rawDesc.lastIndexOf('}');
        if (startIdx !== -1 && endIdx !== -1 && startIdx < endIdx) {
            try {
                const parsed = JSON.parse(rawDesc.slice(startIdx, endIdx + 1));
                if (parsed.desc && parsed.desc.includes('__MODS__')) {
                    return parseProductDescription(parsed.desc);
                }
                return {
                    desc: parsed.desc || '',
                    category: parsed.category || 'Burgers',
                    mods: parsed.mods || []
                };
            } catch (e) {
                console.error('Failed to parse description JSON', e);
            }
        }
    }
    return {
        desc: rawDesc || '',
        category: 'Burgers',
        mods: []
    };
}

// Helper: Parse user description for settings
function parseUserDescription(rawDesc) {
    if (rawDesc && rawDesc.includes('__SETTINGS__')) {
        const startIdx = rawDesc.indexOf('{');
        const endIdx = rawDesc.lastIndexOf('}');
        if (startIdx !== -1 && endIdx !== -1 && startIdx < endIdx) {
            try {
                const parsed = JSON.parse(rawDesc.slice(startIdx, endIdx + 1));
                if (parsed.description && parsed.description.includes('__SETTINGS__')) {
                    return parseUserDescription(parsed.description);
                }
                return {
                    description: parsed.description || '',
                    days: parsed.days || 'Sat - Thu',
                    hours: parsed.hours || '12:00 PM - 11:30 PM'
                };
            } catch (e) {
                console.error('Failed to parse settings JSON', e);
            }
        }
    }
    return {
        description: rawDesc || '',
        days: 'Sat - Thu',
        hours: '12:00 PM - 11:30 PM'
    };
}

// Helper: Toggle store activity status via API
async function toggleActivityStatus() {
    const profile = JSON.parse(localStorage.getItem('qs_vendor_user') || '{}');
    const userId = parseInt(profile.id);
    if (!userId) throw new Error('No user ID found');
    await apiFetch(`/api/v1/users/toggle-activity/${userId}`, { method: 'PATCH' });
    // Flip active locally: false = closed/inactive, true = active
    profile.active = (profile.active === 0 || profile.active === false) ? true : false;
    profile.status = profile.active ? 1 : 0;
    localStorage.setItem('qs_vendor_user', JSON.stringify(profile));
    return profile.active;
}

// Helper: Toggle store busy status via API (PATCH /api/v1/users/toggle-busy)
async function toggleBusyStatus() {
    const profile = JSON.parse(localStorage.getItem('qs_vendor_user') || '{}');
    await apiFetch('/api/v1/users/toggle-busy', { method: 'PATCH' });
    // Flip busy status locally
    profile.busy = !(profile.busy === true || profile.busy === 1);
    localStorage.setItem('qs_vendor_user', JSON.stringify(profile));
    return profile.busy;
}

// Helper: Update user settings on profile (days/hours/description only)
async function updateUserSettings(days, hours, descriptionText) {
    const profile = JSON.parse(localStorage.getItem('qs_vendor_user') || '{}');
    const isBusy = !!(profile.busy === true || profile.busy === 1);
    const body = {
        name: profile.name || 'Vendor',
        photo: profile.photo || '',
        description: descriptionText,
        busy: isBusy
    };
    if (profile.categoryId) body.categoryId = parseInt(profile.categoryId, 10);
    await apiFetch('/api/v1/users/update-profile', {
        method: 'PUT',
        body: JSON.stringify(body)
    });
    // Update local user object
    profile.description = descriptionText;
    localStorage.setItem('qs_vendor_user', JSON.stringify(profile));
}

// Status Mappings
function mapBackendStatusToLocal(backendStatus) {
    switch (backendStatus) {
        case 0: // Created — new order, needs restaurant accept/decline
            return 'new';
        case 1: // PendingForPayment — online payment pending
            return 'pending_payment';
        case 2: // PendingForDelivery — restaurant accepted (cash), waiting for captain
            return 'waiting_for_driver';
        case 3: // Confirmed — captain accepted, restaurant can start preparing
            return 'confirmed';
        case 4: // Preparing
            return 'preparing';
        case 5: // ReadyForPickup
            return 'ready_for_pickup';
        case 6: // OutForDelivery
            return 'on_the_way';
        case 7: // Delivered
            return 'completed';
        case 8: // Cancelled
        case 9: // Rejected
            return 'declined';
        default:
            return 'new';
    }
}

function mapLocalStatusToBackend(localStatus) {
    switch (localStatus) {
        case 'new': return 0;
        case 'pending_payment': return 1;
        case 'waiting_for_driver': return 2;
        case 'confirmed': return 3;
        case 'preparing': return 4;
        case 'ready_for_pickup': return 5;
        case 'on_the_way': return 6;
        case 'completed': return 7;
        case 'declined': return 8;
        default: return 0;
    }
}

// Refresh Profile from backend
async function refreshProfile() {
    try {
        const profileData = await apiFetch('/api/v1/users', { method: 'GET' });
        if (profileData && profileData.result) {
            // Preserve any locally-saved settings that may not be on the server yet
            const existing = JSON.parse(localStorage.getItem('qs_vendor_user') || '{}');
            const merged = { ...existing, ...profileData.result };
            localStorage.setItem('qs_vendor_user', JSON.stringify(merged));
            myRestaurantId = parseInt(profileData.result.id);
            profileLoaded = true;
            updateHeaderVendorName();
        }
    } catch (e) {
        console.error('Failed to refresh profile:', e);
    }
}

function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

let _notifCount331Warned = false;

async function updateNotificationCount() {
    const badge = document.getElementById('notification-badge');
    if (!badge) return;
    try {
        const res = await apiFetch('/api/v1/users/count-notifications', { method: 'GET' });
        let serverCount = 0;
        if (res && res.success) {
            serverCount = parseInt(res.result || 0);
        }
        const pendingCount = orders.filter(o => o.status === 'confirmed').length;
        const totalCount = Math.max(serverCount, pendingCount);
        if (totalCount > 0) {
            badge.textContent = totalCount;
            badge.style.display = 'flex';
        } else {
            badge.style.display = 'none';
        }
    } catch (e) {
        const isStatus331 = String(e?.message || '').includes('"statusCode":331');
        if (isStatus331) {
            if (!_notifCount331Warned) {
                _notifCount331Warned = true;
                console.warn('[Notifications] Server returned statusCode 331 for count-notifications (account may be pending approval); using local pending orders count.');
            }
        } else {
            console.error('Failed to fetch notification count:', e);
        }
        const pendingCount = orders.filter(o => o.status === 'confirmed').length;
        if (pendingCount > 0) {
            badge.textContent = pendingCount;
            badge.style.display = 'flex';
        } else {
            badge.style.display = 'none';
        }
    }
}

let _notifCurrentPage = 1;
const NOTIF_PAGE_SIZE = 10;

async function loadNotificationsList(page = 1) {
    const list = document.getElementById('notifications-list');
    if (!list) return;

    _notifCurrentPage = Math.max(1, Number(page) || 1);
    const isAr = getLanguage() === 'ar';
    list.innerHTML = `<div class="notifications-empty">${isAr ? 'جارٍ التحميل...' : 'Loading...'}</div>`;

    try {
        const res = await apiFetch(`/api/v1/users/notifications?pageNumber=${_notifCurrentPage}&pageSize=${NOTIF_PAGE_SIZE}&enablePagination=true&orderBeforPagination=true&orderDirection=1`, { method: 'GET' });
        const rawItems = Array.isArray(res?.result) ? res.result : (Array.isArray(res?.result?.items) ? res.result.items : []);
        const totalPages = Number(res?.totalPages || res?.result?.totalPages || 0);
        const hasNext = totalPages > 0 ? (_notifCurrentPage < totalPages) : (rawItems.length >= NOTIF_PAGE_SIZE);

        if (res && res.success !== false) {
            const items = rawItems;
            list.innerHTML = '';
            if (items.length === 0 && _notifCurrentPage === 1) {
                list.innerHTML = `<div class="notifications-empty" data-i18n="notifications_empty">${t('notifications_empty')}</div>`;
                return;
            }

            items.forEach(item => {
                const itemEl = document.createElement('div');
                itemEl.className = 'notification-item' + (!item.read ? ' unread' : '');
                itemEl.setAttribute('data-id', item.id);

                const pick = (...vals) => vals.find(v => typeof v === 'string' && v.trim().length > 0)?.trim() || '';
                const entityType = Number(item.entityType ?? 0);
                const rawContent = pick(item.content, item.body);
                const recMsg = pick(isAr ? item.recipientMessage?.ar : item.recipientMessage?.en, item.recipientMessage?.ar, item.recipientMessage?.en);
                const creMsg = pick(isAr ? item.creatorMessage?.ar : item.creatorMessage?.en, item.creatorMessage?.ar, item.creatorMessage?.en);
                const explicitTitle = pick(item.title);

                let notifTitle = '';
                let notifBody = '';
                if (entityType === 1) {
                    notifTitle = explicitTitle || recMsg || (isAr ? 'طلب' : 'Order');
                    notifBody = rawContent || recMsg || creMsg;
                } else if (entityType === 3) {
                    notifTitle = explicitTitle || (isAr ? 'المحفظة' : 'Wallet');
                    notifBody = recMsg || rawContent || creMsg;
                } else {
                    if (explicitTitle) {
                        notifTitle = explicitTitle;
                        notifBody = rawContent || recMsg || creMsg;
                    } else if (recMsg && rawContent && recMsg !== rawContent) {
                        notifTitle = recMsg.length <= rawContent.length ? recMsg : rawContent;
                        notifBody = recMsg.length <= rawContent.length ? rawContent : recMsg;
                    } else {
                        notifTitle = isAr ? 'إشعار' : 'Notification';
                        notifBody = recMsg || rawContent || creMsg;
                    }
                }

                const timeText = new Date(item.createdOn).toLocaleString(isAr ? 'ar-EG' : 'en-US', {
                    month: 'short',
                    day: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit'
                });

                itemEl.innerHTML = `
                    <div class="notification-title" style="font-weight: 700; font-size: 0.85rem; color: var(--brand-teal, #033E3B); margin-bottom: 2px;">${escapeHtml(notifTitle)}</div>
                    <div class="notification-text">${escapeHtml(notifBody)}</div>
                    <div class="notification-time">${timeText}</div>
                `;

                itemEl.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    if (!item.read) {
                        try {
                            await apiFetch(`/api/v1/users/read-notifications/${item.id}`, { method: 'GET' });
                            itemEl.classList.remove('unread');
                            item.read = true;
                            await updateNotificationCount();
                        } catch (err) {
                            console.error('Failed to read notification:', err);
                        }
                    }
                });

                list.appendChild(itemEl);
            });

            if (_notifCurrentPage > 1 || hasNext) {
                const pager = document.createElement('div');
                pager.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-top:1px solid var(--border-color);background:var(--surface-2);';

                const prevBtn = document.createElement('button');
                prevBtn.type = 'button';
                prevBtn.className = 'btn btn-secondary btn-xs';
                prevBtn.textContent = isAr ? 'السابق' : 'Prev';
                prevBtn.disabled = _notifCurrentPage <= 1;
                prevBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (_notifCurrentPage > 1) loadNotificationsList(_notifCurrentPage - 1);
                });

                const pageInfo = document.createElement('span');
                pageInfo.className = 'num';
                pageInfo.style.cssText = 'font-size:12px;font-weight:600;color:var(--text-secondary);';
                pageInfo.textContent = totalPages > 0
                    ? (isAr ? `صفحة ${_notifCurrentPage} من ${totalPages}` : `Page ${_notifCurrentPage} / ${totalPages}`)
                    : (isAr ? `صفحة ${_notifCurrentPage}` : `Page ${_notifCurrentPage}`);

                const nextBtn = document.createElement('button');
                nextBtn.type = 'button';
                nextBtn.className = 'btn btn-secondary btn-xs';
                nextBtn.textContent = isAr ? 'التالي' : 'Next';
                nextBtn.disabled = !hasNext;
                nextBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (hasNext) loadNotificationsList(_notifCurrentPage + 1);
                });

                pager.appendChild(prevBtn);
                pager.appendChild(pageInfo);
                pager.appendChild(nextBtn);
                list.appendChild(pager);
            }
        } else {
            list.innerHTML = `<div class="notifications-empty">${isAr ? 'فشل تحميل الإشعارات' : 'Failed to load notifications'}</div>`;
        }
    } catch (e) {
        console.error('Failed to load notifications list:', e);
        list.innerHTML = `<div class="notifications-empty">${isAr ? 'حدث خطأ أثناء تحميل الإشعارات' : 'An error occurred loading notifications'}</div>`;
    }
}

async function initNotificationsSystem() {
    const btn = document.getElementById('btn-notifications');
    const dropdown = document.getElementById('notifications-dropdown');
    const markAllBtn = document.getElementById('btn-mark-all-read');

    if (!btn || !dropdown) return;

    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        dropdown.classList.toggle('hidden');
        if (!dropdown.classList.contains('hidden')) {
            loadNotificationsList();
        }
    });

    document.addEventListener('click', (e) => {
        if (!dropdown.classList.contains('hidden') && !dropdown.contains(e.target) && e.target !== btn) {
            dropdown.classList.add('hidden');
        }
    });

    if (markAllBtn) {
        markAllBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const unreadItems = document.querySelectorAll('#notifications-list .notification-item.unread');
            if (unreadItems.length === 0) return;

            markAllBtn.disabled = true;
            const promises = [];
            unreadItems.forEach(item => {
                const id = item.getAttribute('data-id');
                promises.push(apiFetch(`/api/v1/users/read-notifications/${id}`, { method: 'GET' }));
            });
            try {
                await Promise.all(promises);
                await loadNotificationsList();
                await updateNotificationCount();
            } catch (err) {
                console.error('Failed to mark notifications as read:', err);
            } finally {
                markAllBtn.disabled = false;
            }
        });
    }

    await updateNotificationCount();
    // Fallback heartbeat every 90s (real-time updates handled instantly by FCM push)
    setInterval(updateNotificationCount, 15000);
}

const DEFAULT_STORE_AVATAR = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg"width="80"height="80"viewBox="0 0 24 24"fill="%23004D40"><path d="M19 6h-2c0-2.76-2.24-5-5-5S7 3.24 7 6H5c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-7-3c1.66 0 3 1.34 3 3H9c0-1.66 1.34-3 3-3zm7 17H5V8h14v12z"/></svg>`;

function updateHeaderVendorName() {
    const headerEl = document.getElementById('header-vendor-name');
    const avatarEl = document.getElementById('header-vendor-avatar');
    const profile = JSON.parse(localStorage.getItem('qs_vendor_user') || '{}');

    if (headerEl) {
        const name = profile.name || profile.storeName || (getLanguage() === 'ar' ? 'المطعم' : 'Restaurant');
        headerEl.textContent = name;
    }

    if (avatarEl) {
        const photoKey = profile.avatar || profile.photo || profile.featuredPhoto || profile.photoUrl || '';
        avatarEl.onerror = () => {
            avatarEl.src = DEFAULT_STORE_AVATAR;
        };
        if (photoKey) {
            avatarEl.src = getImageUrl(photoKey);
        } else {
            avatarEl.src = DEFAULT_STORE_AVATAR;
        }
    }
}

export async function initRestaurant() {
    if (window.__qsAuthBlocked || !localStorage.getItem('qs_vendor_token')) return;
    ui.initTheme();
    initTranslations();
    const cachedUserJson = localStorage.getItem('qs_vendor_user');
    if (cachedUserJson) {
        try {
            const u = JSON.parse(cachedUserJson);
            if (u && u.id) myRestaurantId = parseInt(u.id, 10);
        } catch (_) { }
    }
    updateHeaderVendorName();
    setupSidebarNavigation();
    initNotificationsSystem();

    // Initialize Firebase Cloud Messaging Push Notifications
    initFCMNotificationService(apiClient, async () => {
        await refreshOrders();
        updateBadges();
        checkBuzzerAlarm();
        if (activeTab === 'queue' || activeTab === 'progress') {
            renderActiveTab();
        }
    });

    // Initialize SignalR Real-Time Notifications
    initSignalRNotificationService(apiClient, async (notification) => {
        await refreshOrders();
        updateBadges();
        checkBuzzerAlarm();
        if (activeTab === 'queue' || activeTab === 'progress') {
            renderActiveTab();
        }
    });

    // Wire logout button in header
    const logoutBtn = document.getElementById('btn-logout');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            await stopSignalRConnection();
            localStorage.removeItem('qs_vendor_token');
            localStorage.removeItem('qs_vendor_user');
            window.location.replace('login.html');
        });
    }

    // Wire language switcher in header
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
            updateLangBtnText();
            renderActiveTab();
        });
    }

    // Wire dismissed button in global footer alarm banner
    const dismissBtn = document.getElementById('btn-dismiss-alarm');
    if (dismissBtn) {
        dismissBtn.addEventListener('click', () => {
            ui.stopAlarmSound();
        });
    }

    // Fetch initial profile
    const userJson = localStorage.getItem('qs_vendor_user');
    if (userJson) {
        try {
            const u = JSON.parse(userJson);
            myRestaurantId = parseInt(u.id);
        } catch (e) { }
    }

    try {
        const profileData = await apiFetch('/api/v1/users', { method: 'GET' });
        if (profileData && profileData.result) {
            localStorage.setItem('qs_vendor_user', JSON.stringify(profileData.result));
            myRestaurantId = parseInt(profileData.result.id);
            profileLoaded = true;
            updateHeaderVendorName();
        }
    } catch (e) {
        console.error('Failed to refresh profile on load:', e);
    }

    // Subscribe to external language switches
    subscribeLangChange(() => {
        initTranslations();
        updateHeaderVendorName();
        if (document.getElementById('notifications-dropdown') && !document.getElementById('notifications-dropdown').classList.contains('hidden')) {
            loadNotificationsList();
        }
        renderActiveTab();
    });

    // Load initial data and render
    try {
        const container = document.getElementById('rest-tab-container');
        if (container) ui.renderShimmerGrid(container);
        await refreshCategories();
        await Promise.all([
            refreshMenu(),
            refreshOrders(),
            refreshDiscounts(),
            refreshOffers(),
            refreshBranches()
        ]);
    } catch (err) {
        console.error('Failed to load initial data:', err);
    }
    updateBadges();
    checkBuzzerAlarm();
    renderActiveTab();

    // Fallback heartbeat every 60s (real-time updates handled instantly by FCM push)
    setInterval(async () => {
        try {
            const hasOrderChanges = await refreshOrders();
            updateBadges();
            checkBuzzerAlarm();
            if (hasOrderChanges && (activeTab === 'queue' || activeTab === 'progress' || activeTab === 'overview')) {
                renderActiveTab();
            }
        } catch (e) {
            console.error('Error in fallback order sync:', e);
        }
    }, 5000);
}

// Track orders that have already triggered the approval alarm so it only rings once per order when first needing approval
const ALERTED_ORDERS_KEY = 'qs_rest_alerted_order_ids';
const alertedPendingOrderIds = new Set((() => {
    try { return JSON.parse(sessionStorage.getItem(ALERTED_ORDERS_KEY) || '[]'); } catch (_) { return []; }
})());
function persistAlertedOrders() {
    try { sessionStorage.setItem(ALERTED_ORDERS_KEY, JSON.stringify(Array.from(alertedPendingOrderIds).slice(-200))); } catch (_) {}
}

// Check if there is a brand-new order awaiting approval for the first time
function checkBuzzerAlarm() {
    const pendingOrders = orders.filter(o => o.status === 'confirmed');
    if (pendingOrders.length === 0) {
        ui.stopAlarmSound();
        return;
    }
    const newPending = pendingOrders.filter(o => !alertedPendingOrderIds.has(String(o.id)));
    if (newPending.length > 0) {
        newPending.forEach(o => alertedPendingOrderIds.add(String(o.id)));
        persistAlertedOrders();
        ui.startAlarmSound();
    }
}

// ─── Navigation & Headers ─────────────────────────────────────────────────────
function updateBadges() {
    const qBadge = document.getElementById('rest-badge-queue') || document.getElementById('rest-badge-incoming');
    const pBadge = document.getElementById('rest-badge-progress');

    const countQueue = orders.filter(o => o.status === 'confirmed').length;
    const countProgress = orders.filter(o => o.status === 'preparing' || o.status === 'ready_for_pickup').length;

    if (qBadge) {
        qBadge.textContent = countQueue;
        qBadge.style.display = countQueue > 0 ? 'inline-flex' : 'none';
    }
    if (pBadge) {
        pBadge.textContent = countProgress;
        pBadge.style.display = countProgress > 0 ? 'inline-flex' : 'none';
    }
    updateNotificationCount();
}

function setupSidebarNavigation() {
    const TAB_STORAGE_KEY = 'qs_restaurant_active_tab';
    const links = Array.from(document.querySelectorAll('.sidebar-link[data-tab]'));

    const applySavedOrHashTab = () => {
        const hashTab = window.location.hash.replace(/^#/, '').trim();
        const savedTab = sessionStorage.getItem(TAB_STORAGE_KEY) || '';
        const candidate = hashTab || savedTab;
        const matched = candidate ? links.find(l => l.dataset.tab === candidate) : null;
        if (matched) {
            links.forEach(l => l.classList.remove('active'));
            matched.classList.add('active');
            activeTab = candidate;
            sessionStorage.setItem(TAB_STORAGE_KEY, activeTab);
            updateHeaders();
        }
    };

    applySavedOrHashTab();

    links.forEach(link => {
        link.addEventListener('click', (e) => {
            const tab = e.currentTarget.dataset.tab;
            if (!tab) return;
            links.forEach(l => l.classList.remove('active'));
            e.currentTarget.classList.add('active');

            stopChatPolling();

            activeTab = tab;
            sessionStorage.setItem(TAB_STORAGE_KEY, activeTab);
            if (window.location.hash !== `#${activeTab}`) {
                history.replaceState(null, '', `#${activeTab}`);
            }
            updateHeaders();
            renderActiveTab();
        });
    });

    window.addEventListener('hashchange', () => {
        const prev = activeTab;
        applySavedOrHashTab();
        if (activeTab !== prev) {
            renderActiveTab();
        }
    });
}

function updateHeaders() {
    const title = document.getElementById('rest-section-title');
    const subtitle = document.getElementById('rest-section-subtitle');
    if (title && subtitle) {
        title.textContent = t(`rest_section_${activeTab}_title`);
        subtitle.textContent = t(`rest_section_${activeTab}_sub`);
    }
}

function renderActiveTab() {
    updateHeaders();
    const container = document.getElementById('rest-tab-container');
    container.replaceChildren();

    // Check if store is inactive to display closed banner
    const userJson = localStorage.getItem('qs_vendor_user');
    const u = JSON.parse(userJson || '{}');
    const isStoreClosed = (u.active === 0 || u.active === false);

    if (isStoreClosed) {
        const closedBanner = ui.createElementWithText('div', t('rest_closed_banner'), ['store-closed-banner']);
        container.appendChild(closedBanner);
    }

    if (activeTab === 'queue') {
        renderQueueTab(container);
    } else if (activeTab === 'progress') {
        renderProgressTab(container);
    } else if (activeTab === 'menu') {
        const render = () => {
            container.replaceChildren();
            if (isStoreClosed) {
                const closedBanner = ui.createElementWithText('div', t('rest_closed_banner'), ['store-closed-banner']);
                container.appendChild(closedBanner);
            }
            renderMenuTab(container);
        };
        if (restaurantMenu.length > 0 || menuLoaded) {
            render();
            refreshMenu().then(() => {
                if (activeTab === 'menu') render();
            });
        } else {
            ui.renderShimmerGrid(container);
            refreshMenu().then(() => {
                if (activeTab === 'menu') render();
            });
        }
    } else if (activeTab === 'schedule') {
        renderScheduleTab(container);
    } else if (activeTab === 'categories') {
        const render = () => {
            container.replaceChildren();
            if (isStoreClosed) {
                const closedBanner = ui.createElementWithText('div', t('rest_closed_banner'), ['store-closed-banner']);
                container.appendChild(closedBanner);
            }
            renderCategoriesTab(container);
        };
        if (categories.length > 0 || categoriesLoaded) {
            render();
            refreshCategories().then(() => {
                if (activeTab === 'categories') render();
            });
        } else {
            ui.renderShimmerList(container);
            refreshCategories().then(() => {
                if (activeTab === 'categories') render();
            });
        }
    } else if (activeTab === 'discounts') {
        const render = () => {
            container.replaceChildren();
            if (isStoreClosed) {
                const closedBanner = ui.createElementWithText('div', t('rest_closed_banner'), ['store-closed-banner']);
                container.appendChild(closedBanner);
            }
            renderDiscountsTab(container);
        };
        if (discounts.length > 0 || discountsLoaded) {
            render();
            refreshDiscounts().then(() => {
                if (activeTab === 'discounts') render();
            });
        } else {
            ui.renderShimmerList(container);
            refreshDiscounts().then(() => {
                if (activeTab === 'discounts') render();
            });
        }
    } else if (activeTab === 'offers') {
        const render = () => {
            container.replaceChildren();
            if (isStoreClosed) {
                const closedBanner = ui.createElementWithText('div', t('rest_closed_banner'), ['store-closed-banner']);
                container.appendChild(closedBanner);
            }
            renderOffersTab(container);
        };
        if (offers.length > 0 || offersLoaded) {
            render();
            refreshOffers().then(() => {
                if (activeTab === 'offers') render();
            });
        } else {
            ui.renderShimmerGrid(container);
            refreshOffers().then(() => {
                if (activeTab === 'offers') render();
            });
        }
    } else if (activeTab === 'branches') {
        const render = () => {
            container.replaceChildren();
            if (isStoreClosed) {
                const closedBanner = ui.createElementWithText('div', t('rest_closed_banner'), ['store-closed-banner']);
                container.appendChild(closedBanner);
            }
            renderBranchesTab(container);
        };
        if (branches.length > 0 || branchesLoaded) {
            render();
            refreshBranches().then(() => {
                if (activeTab === 'branches') render();
            });
        } else {
            ui.renderShimmerGrid(container);
            refreshBranches().then(() => {
                if (activeTab === 'branches') render();
            });
        }
    } else if (activeTab === 'profile') {
        const render = () => {
            container.replaceChildren();
            if (isStoreClosed) {
                const closedBanner = ui.createElementWithText('div', t('rest_closed_banner'), ['store-closed-banner']);
                container.appendChild(closedBanner);
            }
            renderProfileTab(container);
        };
        if (profileLoaded) {
            render();
            refreshProfile().then(() => {
                if (activeTab === 'profile') render();
            });
        } else {
            ui.renderShimmerList(container);
            refreshProfile().then(() => {
                if (activeTab === 'profile') render();
            });
        }
    } else if (activeTab === 'chats') {
        renderChatsTab(container);
    } else if (activeTab === 'overview') {
        renderMerchantOverview(container, apiClient, myRestaurantId);
    } else if (activeTab === 'wallet') {
        renderMerchantWallet(container, apiClient, myRestaurantId);
    } else if (activeTab === 'settings') {
        renderSettingsTab(container, { ui, getLanguage, setLanguage, toggleTheme: ui.toggleTheme, renderActiveTab });
    }
}

/* ==========================================================================
   Tab 10: Store & App Settings
   ========================================================================== */

// Orders & Kitchen Progress tabs extracted to modules/restaurant-orders.js

// Menu tab extracted to modules/restaurant-menu.js

// Categories & Discounts tabs extracted to modules/restaurant-categories.js & modules/restaurant-discounts.js

// Offers tab extracted to modules/restaurant-offers.js

// Profile & Chats tabs extracted to modules/restaurant-profile.js & modules/restaurant-chats.js

// Autostart on standalone load
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        try { initRestaurant(); }
        catch (e) { console.error('initRestaurant error:', e); }
    });
} else {
    try { initRestaurant(); }
    catch (e) { console.error('initRestaurant error:', e); }
}
