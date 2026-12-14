/**
 * Restaurant Dashboard — Orders Queue & Kitchen Kanban Progress Module
 * Manages incoming order queue, kitchen Kanban board, status updates, and order modals.
 */

export function createOrdersModule({
    apiFetch,
    ui,
    getLanguage,
    t,
    getOwnerId,
    setOwnerId,
    getMenu,
    refreshMenu,
    getOffers,
    getOrders,
    setOrders,
    getKnownOrderIds,
    setKnownOrderIds,
    mapBackendStatusToLocal,
    mapLocalStatusToBackend,
    updateBadges,
    checkBuzzerAlarm,
    renderActiveTab
}) {
    // Prevents stale 5s polling responses from reverting a just-accepted order back to 'confirmed' and re-triggering the buzzer
    const recentlyUpdatedStatuses = new Map();
    async function refreshOrders() {
        let myRestaurantId = getOwnerId();
        if (!myRestaurantId) {
            const userJson = localStorage.getItem('qs_vendor_user') || localStorage.getItem('qs_user') || localStorage.getItem('user');
            if (userJson) {
                try {
                    myRestaurantId = parseInt(JSON.parse(userJson).id);
                    setOwnerId(myRestaurantId);
                } catch (_) { }
            }
        }
        if (!myRestaurantId) return;
        try {
            let restaurantMenu = getMenu();
            if (restaurantMenu.length === 0) {
                await refreshMenu();
                restaurantMenu = getMenu();
            }
            const myProductIds = new Set(restaurantMenu.map(p => parseInt(p.id)));
            const offers = getOffers();

            const data = await apiFetch('/api/v1/orders', {
                method: 'PATCH',
                body: JSON.stringify({
                    pageNumber: 1,
                    pageSize: 1000,
                    enablePagination: false,
                    includesPath: ["OrderProducts.Product", "Creator", "User"],
                    filters: { UserId: parseInt(myRestaurantId) }
                })
            });
            if (data && data.result) {
                const orders = getOrders();
                const knownOrderIds = getKnownOrderIds();
                const fetchedOrders = data.result.filter(ord => {
                    const ordVendorId = ord.userId || (ord.user && ord.user.id) || (ord.userLocation && ord.userLocation.creatorId);
                    let belongs = false;
                    if (ordVendorId && parseInt(ordVendorId) === parseInt(myRestaurantId)) belongs = true;
                    else if (ord.offerId && (offers || []).some(of => parseInt(of.id) === parseInt(ord.offerId))) belongs = true;
                    else {
                        const checkProds = ord.products || ord.orderProducts || ord.OrderProducts || [];
                        if (checkProds.length > 0 && checkProds.some(p => myProductIds.has(parseInt(p.productId || (p.product && p.product.id) || (p.Product && p.Product.id))))) belongs = true;
                        else if (ord.products && ord.products.length > 0 && ord.products.some(p => myProductIds.has(p.productId))) belongs = true;
                    }
                    if (!belongs) return false;

                    const rawSt = typeof ord.status === 'string' ? parseInt(ord.status, 10) : ord.status;
                    if (rawSt === 0 || rawSt === 1 || rawSt === 2) {
                        return false;
                    }
                    return true;
                }).map(ord => {
                    const isArLang = (typeof getLanguage === 'function' ? getLanguage() : 'ar') === 'ar';
                    const rawProducts = ord.products || ord.orderProducts || ord.OrderProducts || [];
                    const items = rawProducts.map(p => {
                        const menuItem = restaurantMenu.find(m => m.id === (p.productId || '').toString());
                        const mods = menuItem ? menuItem.modifiers.map(m => m.name) : [];
                        let prodName = p.productName || (menuItem ? menuItem.name : '') || (p.product ? (p.product.name || p.product.productName) : '') || (p.Product ? (p.Product.name || p.Product.productName) : '');
                        if (!prodName) {
                            prodName = isArLang ? 'وجبة' : 'Dish';
                        }
                        return {
                            name: prodName,
                            qty: parseInt(p.quantity || p.qty || 1),
                            price: parseFloat(p.price || (menuItem ? menuItem.price : 0) || 0),
                            image: (menuItem && (menuItem.image || menuItem.photo)) ? (menuItem.image || menuItem.photo) : (p.photo || p.image || ''),
                            modifiers: mods,
                            productId: p.productId
                        };
                    });
                    const notesStr = ord.notes || ord.note || ord.Notes || ord.Note || ord.description || ord.customerNotes || '';
                    const promoCodeMatch = notesStr.match(/\[Promo:\s*([^\-\]]+?)(?:\s*-\d+(?:\.\d+)?%|\s*\])/i);
                    const promoCode = (ord.promoCode || ord.couponCode || ord.discountCode || (promoCodeMatch ? promoCodeMatch[1].trim() : '') || '').trim();
                    const promoMatch = notesStr.match(/\[Promo:[^\]]*-(\d+(?:\.\d+)?)%\]/) || notesStr.match(/(?:^|\s|\()-(\d+(?:\.\d+)?)%/);
                    const notesPromoPct = promoMatch ? parseFloat(promoMatch[1]) : 0;
                    const hasFreeDelivery = /\[Promo:[^\]]*(?:توصيل مجاني|Free Delivery)[^\]]*\]/i.test(notesStr) || Boolean(ord.isFreeDelivery);

                    const deliveryFeeRaw = parseFloat(ord.deliveryFee || 0);
                    const orderFeeRaw = parseFloat(ord.orderFee || 0);
                    const backendTotal = parseFloat(ord.totalPrice || 0);
                    const itemsSum = items.reduce((acc, it) => acc + (Number(it.price || 0) * Number(it.qty || 1)), 0);
                    const backendItemsTotal = Math.max(0, backendTotal - deliveryFeeRaw - orderFeeRaw);

                    // Detect if backend already discounted ord.totalPrice relative to the sum of item prices
                    const backendDiscountDiff = itemsSum > 0 ? Number((itemsSum - backendItemsTotal).toFixed(2)) : 0;
                    const explicitDiscountAmt = parseFloat(ord.discountAmount || ord.promoDiscount || 0);

                    let originalItemsPrice = itemsSum > 0 ? itemsSum : backendItemsTotal;
                    let promoDiscountAmount = 0;
                    let promoPct = Number(ord.discountPercentage || notesPromoPct || 0);
                    let effectiveItemsTotal = backendItemsTotal;
                    let effectiveFinalTotal = backendTotal;

                    if (explicitDiscountAmt > 0.01) {
                        promoDiscountAmount = explicitDiscountAmt;
                        originalItemsPrice = itemsSum > backendItemsTotal ? itemsSum : (backendItemsTotal + explicitDiscountAmt);
                        if (promoPct <= 0 && originalItemsPrice > 0) {
                            promoPct = Math.round((promoDiscountAmount / originalItemsPrice) * 100);
                        }
                        effectiveItemsTotal = Math.max(0, originalItemsPrice - promoDiscountAmount);
                        effectiveFinalTotal = backendTotal;
                    } else if (backendDiscountDiff > 0.5) {
                        // Backend already subtracted promo discount from ord.totalPrice — do NOT double-discount
                        promoDiscountAmount = backendDiscountDiff;
                        originalItemsPrice = itemsSum;
                        if (promoPct <= 0 && itemsSum > 0) {
                            promoPct = Math.round((backendDiscountDiff / itemsSum) * 100);
                        }
                        effectiveItemsTotal = backendItemsTotal;
                        effectiveFinalTotal = backendTotal;
                    } else if (promoPct > 0) {
                        promoDiscountAmount = Number(((originalItemsPrice * promoPct) / 100).toFixed(2));
                        effectiveItemsTotal = Math.max(0, originalItemsPrice - promoDiscountAmount);
                        effectiveFinalTotal = Math.max(0, backendTotal - promoDiscountAmount - (hasFreeDelivery ? deliveryFeeRaw : 0));
                    } else if (hasFreeDelivery) {
                        effectiveFinalTotal = Math.max(0, backendTotal - deliveryFeeRaw);
                    }

                    const hasPromo = promoDiscountAmount > 0.01 || promoPct > 0 || hasFreeDelivery || Boolean(promoCode);
                    const effectiveDeliveryFee = hasFreeDelivery ? 0 : deliveryFeeRaw;
                    const cleanNotes = notesStr
                        .replace(/\s*\|\s*\[Promo:[^\]]*\]|\[Promo:[^\]]*\]\s*\|\s*|\[Promo:[^\]]*\]/g, '')
                        .replace(/\(?\s*-\d+(?:\.\d+)?%\s*\)?/g, '')
                        .trim();

                    return {
                        id: ord.id.toString(),
                        vendorId: myRestaurantId ? myRestaurantId.toString() : '',
                        status: mapBackendStatusToLocal(ord.status),
                        items: items,
                        originalPrice: originalItemsPrice,
                        totalPrice: effectiveItemsTotal,
                        promoDiscountAmount,
                        promoCode,
                        deliveryFee: effectiveDeliveryFee,
                        orderFee: parseFloat(ord.orderFee || (ord.rawOrder && ord.rawOrder.orderFee) || 0),
                        commission: parseFloat(ord.commission || (ord.rawOrder && ord.rawOrder.commission) || ord.orderFee || (ord.rawOrder && ord.rawOrder.orderFee) || 0),
                        netEarnings: parseFloat(ord.netEarnings || (ord.rawOrder && ord.rawOrder.netEarnings) || 0),
                        type: 0,
                        hasPromo,
                        hasFreeDelivery,
                        promoPct,
                        finalTotal: effectiveFinalTotal,
                        paymentMethod: ord.paymentMethod || (ord.rawOrder && ord.rawOrder.paymentMethod) || 0,
                        notes: cleanNotes,
                        customerName: ord.creator ? ord.creator.name : (ord.user && ord.user.role === 2 ? ord.user.name : (getLanguage() === 'ar' ? 'عميل' : 'Customer')),
                        customerPhone: ord.creator ? ord.creator.phone : (ord.user && ord.user.role === 2 ? ord.user.phone : ''),
                        createdAt: ord.createdAt || ord.createdOn,
                        prepTime: 20,
                        captainName: '',
                        rawOrder: ord
                    };
                });

                if (knownOrderIds !== null) {
                    const prevConfirmedIds = new Set(orders.filter(o => o.status === 'confirmed').map(o => o.id));
                    const newIncoming = fetchedOrders.filter(o => o.status === 'confirmed' && !prevConfirmedIds.has(o.id));
                    if (newIncoming.length > 0) {
                        console.log('New incoming food orders detected:', newIncoming);
                        ui.showFullScreenOrderAlert(newIncoming[0].id, () => {
                            const queueTab = document.getElementById('rest-menu-queue');
                            if (queueTab) queueTab.click();
                        });

                        newIncoming.forEach(ord => {
                            const title = getLanguage() === 'ar'
                                ? `المندوب قَبِل الطلب (#${ord.id}) - ابدأ التحضير!`
                                : `Driver Accepted Order (#${ord.id}) - Start Prep!`;
                            const body = getLanguage() === 'ar'
                                ? `طلب جديد من ${ord.customerName} - الإجمالي: ${ord.finalTotal || ord.totalPrice} ج.م`
                                : `New food order from ${ord.customerName} - Total: ${ord.finalTotal || ord.totalPrice} EGP`;

                            ui.sendDesktopNotification(title, body, { tag: 'order-' + ord.id });
                            ui.showToast(getLanguage() === 'ar' ? `وصل طلب جديد! #${ord.id}` : `New order received! #${ord.id}`, 'info');
                        });
                    }
                }

                const now = Date.now();
                fetchedOrders.forEach(o => {
                    const recent = recentlyUpdatedStatuses.get(o.id);
                    if (recent) {
                        if (now > recent.expiresAt || o.status === recent.status) {
                            recentlyUpdatedStatuses.delete(o.id);
                        } else if (o.status === 'confirmed' && recent.status !== 'confirmed') {
                            o.status = recent.status;
                        }
                    }
                });

                const prevSig = orders.map(o => `${o.id}:${o.status}`).join('|');
                const nextSig = fetchedOrders.map(o => `${o.id}:${o.status}`).join('|');
                const hasChanges = prevSig !== nextSig;
                setKnownOrderIds(new Set(fetchedOrders.map(o => o.id)));
                setOrders(fetchedOrders);
                return hasChanges;
            }
        } catch (e) {
            console.error('Failed to load orders:', e);
        }
    }

    async function updateStatus(orderId, localStatus, extra = {}) {
        const shouldAutoPrint = (localStatus === 'preparing' || localStatus === 'waiting_for_driver' || localStatus === 'pending_payment');
        const idStr = orderId.toString();
        const orders = getOrders();
        const order = orders.find(o => o.id === idStr);
        const prevStatus = order ? order.status : null;

        // Immediately stop alarm & lock status against stale in-flight polls
        recentlyUpdatedStatuses.set(idStr, { status: localStatus, expiresAt: Date.now() + 15000 });
        if (order) {
            order.status = localStatus;
        }
        if (typeof ui.stopAlarmSound === 'function') ui.stopAlarmSound();
        checkBuzzerAlarm();
        updateBadges();

        try {
            let backendStatus = mapLocalStatusToBackend(localStatus);
            const rowVersion = order && order.rawOrder ? order.rawOrder.rowVersion : null;

            await apiFetch('/api/v1/orders/status', {
                method: 'PUT',
                body: JSON.stringify({
                    id: parseInt(orderId),
                    status: backendStatus,
                    rowVersion: rowVersion
                })
            });

            await refreshOrders();
            updateBadges();
            checkBuzzerAlarm();
            renderActiveTab();

            if (shouldAutoPrint) {
                const updatedOrder = getOrders().find(o => o.id === idStr) || order;
                if (updatedOrder && typeof ui.printOrderReceipt === 'function') {
                    setTimeout(() => ui.printOrderReceipt(updatedOrder), 150);
                }
            }
        } catch (e) {
            recentlyUpdatedStatuses.delete(idStr);
            if (order && prevStatus) order.status = prevStatus;
            checkBuzzerAlarm();
            updateBadges();
            console.error('Failed to update order status:', e);
            ui.showToast(t('error_generic') + ': ' + e.message, 'error');
        }
    }

    async function markOrderReady(orderId) {
        const idStr = orderId.toString();
        const orders = getOrders();
        const order = orders.find(o => o.id === idStr);
        const prevStatus = order ? order.status : null;

        recentlyUpdatedStatuses.set(idStr, { status: 'on_the_way', expiresAt: Date.now() + 20000 });
        if (order) order.status = 'on_the_way';
        if (typeof ui.stopAlarmSound === 'function') ui.stopAlarmSound();
        checkBuzzerAlarm();
        updateBadges();

        try {
            let rowVersion = order && order.rawOrder ? order.rawOrder.rowVersion : null;
            // Step 1: 3 -> 4 (Preparing) if not already 4
            if (!prevStatus || prevStatus === 'confirmed') {
                const res4 = await apiFetch('/api/v1/orders/status', {
                    method: 'PUT',
                    body: JSON.stringify({
                        id: parseInt(orderId, 10),
                        status: 4,
                        rowVersion: rowVersion
                    })
                });
                if (res4 && res4.result && typeof res4.result === 'object' && res4.result.rowVersion !== undefined) {
                    rowVersion = res4.result.rowVersion;
                } else {
                    await refreshOrders();
                    const refreshed = getOrders().find(o => o.id === idStr);
                    if (refreshed && refreshed.rawOrder && refreshed.rawOrder.rowVersion !== undefined) {
                        rowVersion = refreshed.rawOrder.rowVersion;
                    }
                }
            }

            // Step 2: 4 -> 6 (Ready / Handed off for Captain swipe pickup)
            await apiFetch('/api/v1/orders/status', {
                method: 'PUT',
                body: JSON.stringify({
                    id: parseInt(orderId, 10),
                    status: 6,
                    rowVersion: rowVersion
                })
            });

            await refreshOrders();
            updateBadges();
            checkBuzzerAlarm();
            renderActiveTab();

            const updatedOrder = getOrders().find(o => o.id === idStr) || order;
            if (updatedOrder && typeof ui.printOrderReceipt === 'function') {
                setTimeout(() => ui.printOrderReceipt(updatedOrder), 150);
            }
        } catch (e) {
            recentlyUpdatedStatuses.delete(idStr);
            if (order && prevStatus) order.status = prevStatus;
            checkBuzzerAlarm();
            updateBadges();
            console.error('Failed to mark order ready:', e);
            ui.showToast(t('error_generic') + ': ' + e.message, 'error');
        }
    }

    function renderQueueTab(parent) {
        const orders = getOrders();
        const incomingOrders = orders.filter(o => o.status === 'confirmed');

        if (incomingOrders.length === 0) {
            const emptyBlock = ui.createElement('div', ['glass-panel'], { style: 'text-align: center; padding: 4rem 2rem;' });
            emptyBlock.appendChild(ui.createElementWithText('h3', t('rest_queue_empty_title'), [], { style: 'margin-bottom: 0.5rem;' }));
            emptyBlock.appendChild(ui.createElementWithText('p', t('rest_queue_empty_desc'), ['text-secondary']));
            parent.appendChild(emptyBlock);
            return;
        }

        const grid = ui.createElement('div', ['analytics-grid', 'qs-orders-grid'], { style: 'margin-bottom: 2rem;' });

        incomingOrders.forEach(ord => {
            const onAccept = async () => {
                ui.stopAlarmSound();
                await markOrderReady(ord.id);
                ui.showToast(getLanguage() === 'ar' ? 'تم تجهيز الطلب — جاهز لاستلام المندوب' : 'Order marked ready for driver pickup!', 'success');

                const targetTabBtn = document.getElementById('rest-menu-progress') || document.getElementById('rest-menu-queue');
                if (targetTabBtn) targetTabBtn.click();
            };

            const cardView = ui.renderDashboardOrderCard(ord, {
                readonly: false,
                acceptText: getLanguage() === 'ar' ? 'الطلب جاهز للاستلام' : 'Order Ready for Pickup',
                onAccept
            });

            grid.appendChild(cardView);
        });

        parent.appendChild(grid);
    }

    function showAcceptTimeModal(order) {
        const modalBody = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.75rem;' });
        modalBody.appendChild(ui.createElementWithText('p', t('rest_queue_modal_accept_desc', { id: order.id })));

        const timeSelect = ui.createElement('select', ['select-input'], { id: 'rest-prep-time' });
        timeSelect.appendChild(ui.createElementWithText('option', getLanguage() === 'ar' ? '15 دقيقة' : '15 minutes', [], { value: '15' }));
        timeSelect.appendChild(ui.createElementWithText('option', getLanguage() === 'ar' ? '20 دقيقة (قياسي)' : '20 minutes (Standard)', [], { value: '20' }));
        timeSelect.appendChild(ui.createElementWithText('option', getLanguage() === 'ar' ? '30 دقيقة' : '30 minutes', [], { value: '30' }));
        timeSelect.appendChild(ui.createElementWithText('option', getLanguage() === 'ar' ? '45 دقيقة (ذروة)' : '45 minutes (Peak)', [], { value: '45' }));
        modalBody.appendChild(timeSelect);

        ui.showModal(t('rest_queue_modal_accept_title'), modalBody, [
            {
                text: t('rest_queue_modal_accept_btn'),
                type: 'success',
                onClick: async () => {
                    const prepTime = parseInt(document.getElementById('rest-prep-time').value);
                    const paymentMethod = order.rawOrder ? order.rawOrder.paymentMethod : 0;
                    const acceptStatus = paymentMethod === 1 ? 'pending_payment' : 'waiting_for_driver';
                    await updateStatus(order.id, acceptStatus, { prepTime });
                    ui.closeModal();
                    ui.stopAlarmSound();
                }
            },
            {
                text: t('cancel'),
                type: 'secondary',
                onClick: ui.closeModal
            }
        ]);
    }

    function showDeclineReasonModal(order) {
        const modalBody = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.75rem;' });
        modalBody.appendChild(ui.createElementWithText('p', t('rest_queue_modal_decline_desc')));

        const reasonSelect = ui.createElement('select', ['select-input'], { id: 'rest-decline-reason' });
        reasonSelect.appendChild(ui.createElementWithText('option', t('rest_queue_modal_decline_option_out'), [], { value: 'out_of_stock' }));
        reasonSelect.appendChild(ui.createElementWithText('option', t('rest_queue_modal_decline_option_busy'), [], { value: 'busy' }));
        reasonSelect.appendChild(ui.createElementWithText('option', t('rest_queue_modal_decline_option_closing'), [], { value: 'closing' }));
        modalBody.appendChild(reasonSelect);

        ui.showModal(t('rest_queue_modal_decline_title'), modalBody, [
            {
                text: t('rest_queue_modal_decline_btn'),
                type: 'danger',
                onClick: async () => {
                    const reason = document.getElementById('rest-decline-reason').value;
                    await updateStatus(order.id, 'declined', { declineReason: reason });
                    ui.closeModal();
                    ui.stopAlarmSound();
                }
            },
            {
                text: t('cancel'),
                type: 'secondary',
                onClick: ui.closeModal
            }
        ]);
    }

    function renderProgressTab(parent) {
        const isAr = getLanguage() === 'ar';
        const currText = isAr ? 'ج.م' : 'EGP';
        const kanban = ui.createElement('div', ['kanban-board']);
        const orders = getOrders();

        const columns = [
            { title: isAr ? 'طلبات واردة (جديدة)' : 'Incoming Orders', status: 'confirmed' },
            { title: isAr ? 'جاهز للاستلام (بانتظار المندوب)' : 'Ready for Pickup', status: 'preparing' },
            { title: isAr ? 'في الطريق مع المندوب' : 'Out for Delivery', status: 'on_the_way' },
            { title: isAr ? 'تم التسليم بنجاح' : 'Delivered', status: 'completed' }
        ];

        columns.forEach(col => {
            const colDiv = ui.createElement('div', ['kanban-column']);
            const colOrders = orders.filter(o => o.status === col.status);

            const header = ui.createElement('div', ['kanban-column-title']);
            header.appendChild(ui.createElementWithText('span', col.title));
            header.appendChild(ui.createElementWithText('span', colOrders.length.toString(), ['kanban-col-count']));
            colDiv.appendChild(header);

            const cardList = ui.createElement('div', ['kanban-card-list']);

            if (colOrders.length === 0) {
                cardList.appendChild(ui.createElementWithText('div', isAr ? 'لا توجد طلبات في هذه المرحلة' : 'No orders in this stage', [], { style: 'text-align: center; color: var(--text-muted); font-size: 0.8rem; padding: 2rem 0;' }));
            } else {
                const checkSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
                const fmtOrderTime = (ord) => {
                    const rawDate = ord.createdOn || ord.createdAt || ord.date || ord.rawOrder?.createdOn || ord.rawOrder?.createdAt || ord.timestamp;
                    if (!rawDate) return '';
                    const d = new Date(rawDate);
                    if (isNaN(d.getTime())) return String(rawDate);
                    let h = d.getHours();
                    const m = String(d.getMinutes()).padStart(2, '0');
                    const suffix = isAr ? (h >= 12 ? 'م' : 'ص') : (h >= 12 ? 'PM' : 'AM');
                    h = h % 12 || 12;
                    return `${h}:${m} ${suffix}`;
                };

                colOrders.forEach(ord => {
                    const card = ui.createElement('div', ['kanban-card']);

                    // Row 1: Order #ID (start) + Time (end)
                    const cardHeader = ui.createElement('div', ['kanban-card-header']);
                    cardHeader.appendChild(ui.createElementWithText('span', `#${ord.id}`, ['kanban-card-id', 'num']));
                    const timeStr = fmtOrderTime(ord);
                    if (timeStr) {
                        cardHeader.appendChild(ui.createElementWithText('span', timeStr, ['kanban-card-time']));
                    }
                    card.appendChild(cardHeader);

                    // Row 2: Customer Name
                    if (ord.customerName) {
                        card.appendChild(ui.createElementWithText('div', ord.customerName, ['kanban-card-customer']));
                    }

                    // Row 3: Items (one line per item: qty × name)
                    const cardItems = ui.createElement('div', ['kanban-card-items']);
                    const itemsList = Array.isArray(ord.items) ? ord.items : [];
                    itemsList.slice(0, 5).forEach(i => {
                        const row = ui.createElement('div', ['kanban-item-line']);
                        row.textContent = `${i.qty} × ${i.name}`;
                        cardItems.appendChild(row);
                    });
                    if (itemsList.length > 5) {
                        cardItems.appendChild(ui.createElementWithText('div', isAr ? `+ ${itemsList.length - 5} أصناف أخرى` : `+ ${itemsList.length - 5} more items`, ['kanban-item-more']));
                    }
                    card.appendChild(cardItems);

                    const rawCardNotes = (ord.notes || (ord.rawOrder && (ord.rawOrder.notes || ord.rawOrder.note)) || '').toString();
                    const cardNotes = rawCardNotes.replace(/\s*\|\s*\[Promo:[^\]]*\]|\[Promo:[^\]]*\]\s*\|\s*|\[Promo:[^\]]*\]/g, '').trim();
                    if (cardNotes) {
                        card.appendChild(ui.createElementWithText('div', cardNotes, ['kanban-card-note']));
                    }

                    if (ord.hasPromo) {
                        const promoBadgeText = ord.promoDiscountAmount > 0
                            ? (isAr
                                ? `كود خصم${ord.promoCode ? ` (${ord.promoCode})` : ''}: -${ord.promoPct > 0 ? ord.promoPct + '% · ' : ''}${Number(ord.promoDiscountAmount).toFixed(2)} ${currText}`
                                : `Promo${ord.promoCode ? ` (${ord.promoCode})` : ''}: -${ord.promoPct > 0 ? ord.promoPct + '% · ' : ''}${Number(ord.promoDiscountAmount).toFixed(2)} ${currText}`)
                            : (isAr ? 'كود خصم: توصيل مجاني' : 'Promo: Free Delivery');
                        card.appendChild(ui.createElementWithText('div', promoBadgeText, [], {
                            style: 'margin: 6px 0; padding: 4px 8px; border-radius: 6px; background: #fff7ed; border: 1px solid #fdba74; color: #c2410c; font-size: 0.74rem; font-weight: 700;'
                        }));
                    }

                    // Row 4: Footer (Total price + Action button / Delivered pill)
                    const footer = ui.createElement('div', ['kanban-card-footer']);
                    const totalNum = Number(ord.totalPrice || 0);
                    const totalFormatted = Number.isInteger(totalNum) ? String(totalNum) : totalNum.toFixed(2);
                    const priceWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 1px;' });
                    if (ord.hasPromo && Number(ord.originalPrice || 0) > totalNum + 0.01) {
                        const origNum = Number(ord.originalPrice);
                        const origFormatted = Number.isInteger(origNum) ? String(origNum) : origNum.toFixed(2);
                        priceWrap.appendChild(ui.createElementWithText('span', `${origFormatted} ${currText}`, ['num'], {
                            style: 'font-size: 0.72rem; color: var(--text-muted); text-decoration: line-through;'
                        }));
                    }
                    priceWrap.appendChild(ui.createElementWithText('span', `${totalFormatted} ${currText}`, ['kanban-card-total', 'num']));
                    footer.appendChild(priceWrap);

                    if (col.status === 'confirmed') {
                        const actionBtn = ui.createElement('button', ['kanban-action-btn'], { type: 'button' });
                        actionBtn.innerHTML = `${checkSvg}<span>${isAr ? 'الطلب جاهز للاستلام' : 'Order Ready'}</span>`;
                        actionBtn.addEventListener('click', async (e) => {
                            e.stopPropagation();
                            await markOrderReady(ord.id);
                        });
                        footer.appendChild(actionBtn);
                    } else if (col.status === 'preparing') {
                        const actionBtn = ui.createElement('button', ['kanban-action-btn'], { type: 'button' });
                        actionBtn.innerHTML = `${checkSvg}<span>${isAr ? 'الطلب جاهز للاستلام' : 'Order Ready'}</span>`;
                        actionBtn.addEventListener('click', async (e) => {
                            e.stopPropagation();
                            await markOrderReady(ord.id);
                        });
                        footer.appendChild(actionBtn);
                    } else if (col.status === 'on_the_way') {
                        footer.appendChild(ui.createElementWithText('span', isAr ? 'جاهز / مع المندوب' : 'Ready / With Driver', ['kanban-delivered-pill'], {
                            style: 'background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe;'
                        }));
                    } else if (col.status === 'completed') {
                        footer.appendChild(ui.createElementWithText('span', isAr ? 'تم التسليم' : 'Delivered', ['kanban-delivered-pill']));
                    }

                    card.appendChild(footer);

                    card.addEventListener('click', () => {
                        const canMarkReady = col.status === 'confirmed' || col.status === 'preparing';
                        ui.showOrderDetailsModal(ord, canMarkReady ? () => markOrderReady(ord.id) : null, isAr ? 'الطلب جاهز للاستلام' : 'Order Ready');
                    });

                    cardList.appendChild(card);
                });
            }

            colDiv.appendChild(cardList);
            kanban.appendChild(colDiv);
        });

        parent.appendChild(kanban);
    }

    function showOrderDetailModal(order) {
        const canMarkReady = order && (order.status === 'confirmed' || order.status === 'preparing');
        ui.showOrderDetailsModal(order, {
            readonly: !canMarkReady,
            acceptText: getLanguage() === 'ar' ? 'الطلب جاهز للاستلام' : 'Order Ready for Pickup',
            onAccept: canMarkReady ? async () => {
                ui.stopAlarmSound();
                await markOrderReady(order.id);
                ui.showToast(getLanguage() === 'ar' ? 'تم تجهيز الطلب — جاهز لاستلام المندوب' : 'Order marked ready for driver pickup!', 'success');
            } : null
        });
    }

    return {
        refreshOrders,
        updateStatus,
        renderQueueTab,
        showAcceptTimeModal,
        showDeclineReasonModal,
        renderProgressTab,
        showOrderDetailModal
    };
}
