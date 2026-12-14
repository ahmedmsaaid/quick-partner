/**
 * Market Dashboard — Orders Queue Module
 * Manages supermarket incoming orders, preparation workflow, status updates, and order cards.
 */

export function createOrdersModule({
    apiFetch,
    ui,
    getLanguage,
    t,
    getOwnerId,
    setOwnerId,
    getProducts,
    refreshProducts,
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
    const recentlyUpdatedStatuses = new Map();
    async function refreshOrders() {
        let myMarketId = getOwnerId();
        if (!myMarketId) {
            const userJson = localStorage.getItem('qs_vendor_user') || localStorage.getItem('qs_user') || localStorage.getItem('user');
            if (userJson) {
                try {
                    myMarketId = parseInt(JSON.parse(userJson).id);
                    setOwnerId(myMarketId);
                } catch (_) { }
            }
        }
        if (!myMarketId) return;
        try {
            let marketProducts = getProducts();
            if (marketProducts.length === 0 && myMarketId) {
                await refreshProducts();
                marketProducts = getProducts();
            }
            const myProductIds = new Set(marketProducts.map(p => parseInt(p.id)));
            const offers = getOffers();
            const data = await apiFetch('/api/v1/orders', {
                method: 'PATCH',
                body: JSON.stringify({
                    pageNumber: 1, pageSize: 1000, enablePagination: false,
                    includesPath: ["OrderProducts.Product", "Creator", "User"],
                    filters: { UserId: parseInt(myMarketId) }
                })
            });
            if (data && data.result) {
                const orders = getOrders();
                const knownOrderIds = getKnownOrderIds();
                const fetchedOrders = data.result.filter(ord => {
                    const ordVendorId = ord.userId || (ord.user && ord.user.id) || (ord.userLocation && ord.userLocation.creatorId);
                    let belongs = false;
                    if (ordVendorId && parseInt(ordVendorId) === parseInt(myMarketId)) belongs = true;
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
                        const menuItem = marketProducts.find(m => m.id === (p.productId || '').toString());
                        let prodName = p.productName || (menuItem ? menuItem.name : '') || (p.product ? (p.product.name || p.product.productName) : '') || (p.Product ? (p.Product.name || p.Product.productName) : '');
                        if (!prodName) {
                            prodName = isArLang ? 'صنف' : 'Item';
                        }
                        return {
                            name: prodName,
                            qty: parseInt(p.quantity || p.qty || 1),
                            price: parseFloat(p.price || (menuItem ? menuItem.price : 0) || 0),
                            image: (menuItem && (menuItem.image || menuItem.photo)) ? (menuItem.image || menuItem.photo) : (p.photo || p.image || ''),
                            picked: false,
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
                        if (promoPct <= 0 && originalItemsPrice > 0) promoPct = Math.round((promoDiscountAmount / originalItemsPrice) * 100);
                        effectiveItemsTotal = Math.max(0, originalItemsPrice - promoDiscountAmount);
                        effectiveFinalTotal = backendTotal;
                    } else if (backendDiscountDiff > 0.5) {
                        promoDiscountAmount = backendDiscountDiff;
                        originalItemsPrice = itemsSum;
                        if (promoPct <= 0 && itemsSum > 0) promoPct = Math.round((backendDiscountDiff / itemsSum) * 100);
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
                        status: mapBackendStatusToLocal(ord.status),
                        items,
                        originalPrice: originalItemsPrice,
                        totalPrice: effectiveItemsTotal,
                        promoDiscountAmount,
                        promoCode,
                        deliveryFee: effectiveDeliveryFee,
                        orderFee: parseFloat(ord.orderFee || (ord.rawOrder && ord.rawOrder.orderFee) || 0),
                        commission: parseFloat(ord.commission || (ord.rawOrder && ord.rawOrder.commission) || ord.orderFee || (ord.rawOrder && ord.rawOrder.orderFee) || 0),
                        netEarnings: parseFloat(ord.netEarnings || (ord.rawOrder && ord.rawOrder.netEarnings) || 0),
                        type: 1,
                        hasPromo,
                        hasFreeDelivery,
                        promoPct,
                        finalTotal: effectiveFinalTotal,
                        paymentMethod: ord.paymentMethod || (ord.rawOrder && ord.rawOrder.paymentMethod) || 0,
                        notes: cleanNotes,
                        customerName: ord.creator ? ord.creator.name : (ord.user && ord.user.role === 2 ? ord.user.name : (getLanguage() === 'ar' ? 'عميل' : 'Customer')),
                        customerPhone: ord.creator ? ord.creator.phone : (ord.user && ord.user.role === 2 ? ord.user.phone : ''),
                        createdAt: ord.createdAt || ord.createdOn,
                        rawOrder: ord
                    };
                });

                if (knownOrderIds !== null) {
                    const prevConfirmedIds = new Set(orders.filter(o => o.status === 'confirmed').map(o => o.id));
                    const newIncoming = fetchedOrders.filter(o => o.status === 'confirmed' && !prevConfirmedIds.has(o.id));
                    if (newIncoming.length > 0) {
                        console.log('New incoming supermarket orders detected:', newIncoming);
                        ui.showFullScreenOrderAlert(newIncoming[0].id, () => {
                            const ordersTab = document.getElementById('mkt-menu-orders');
                            if (ordersTab) ordersTab.click();
                        });

                        newIncoming.forEach(ord => {
                            const title = getLanguage() === 'ar'
                                ? `المندوب قَبِل الطلب (#${ord.id}) - ابدأ التجهيز!`
                                : `Driver Accepted Order (#${ord.id}) - Start Prep!`;
                            const body = getLanguage() === 'ar'
                                ? `طلب جديد من ${ord.customerName} - الإجمالي: ${ord.finalTotal || ord.totalPrice} ج.م`
                                : `New supermarket order from ${ord.customerName} - Total: ${ord.finalTotal || ord.totalPrice} EGP`;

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
        } catch (e) { console.error('Failed to load orders:', e); }
    }

    async function updateStatus(orderId, localStatus) {
        const idStr = orderId.toString();
        const orders = getOrders();
        const order = orders.find(o => o.id === idStr);
        const prevStatus = order ? order.status : null;

        recentlyUpdatedStatuses.set(idStr, { status: localStatus, expiresAt: Date.now() + 15000 });
        if (order) order.status = localStatus;
        if (typeof ui.stopAlarmSound === 'function') ui.stopAlarmSound();
        checkBuzzerAlarm();
        updateBadges();

        try {
            let backendStatus = mapLocalStatusToBackend(localStatus);
            const shouldAutoPrint = (localStatus === 'preparing' || localStatus === 'waiting_for_driver' || localStatus === 'pending_payment');

            const rowVersion = order && order.rawOrder ? order.rawOrder.rowVersion : null;
            await apiFetch('/api/v1/orders/status', {
                method: 'PUT',
                body: JSON.stringify({ id: parseInt(orderId), status: backendStatus, rowVersion })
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
            if (!prevStatus || prevStatus === 'confirmed') {
                const res4 = await apiFetch('/api/v1/orders/status', {
                    method: 'PUT',
                    body: JSON.stringify({ id: parseInt(orderId, 10), status: 4, rowVersion })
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

            await apiFetch('/api/v1/orders/status', {
                method: 'PUT',
                body: JSON.stringify({ id: parseInt(orderId, 10), status: 6, rowVersion })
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

    function renderOrdersTab(parent) {
        const orders = getOrders();
        const incomingOrders = orders.filter(o => o.status === 'confirmed');
        const preparingOrders = orders.filter(o => o.status === 'preparing');
        const completedOrders = orders.filter(o => o.status === 'completed' || o.status === 'ready_for_pickup' || o.status === 'on_the_way');

        if (incomingOrders.length === 0 && preparingOrders.length === 0 && completedOrders.length === 0) {
            const emptyBlock = ui.createElement('div', ['glass-panel'], { style: 'text-align: center; padding: 4rem 2rem;' });
            emptyBlock.appendChild(ui.createElementWithText('h3', t('mkt_packing_empty_title'), [], { style: 'margin-bottom: 0.5rem;' }));
            emptyBlock.appendChild(ui.createElementWithText('p', t('mkt_packing_empty_desc'), ['text-secondary']));
            parent.appendChild(emptyBlock);
            return;
        }

        if (incomingOrders.length > 0) {
            parent.appendChild(ui.createElementWithText('h3', getLanguage() === 'ar' ? 'طلبات واردة جديدة (وافق عليها المندوب)' : 'New Incoming Orders (Driver Accepted)', [], { style: 'margin-bottom: 1rem; font-size: 1.05rem;' }));
            const grid0 = ui.createElement('div', ['analytics-grid', 'qs-orders-grid'], { style: 'margin-bottom: 2rem;' });
            incomingOrders.forEach(ord => buildOrderCard(grid0, ord));
            parent.appendChild(grid0);
        }

        if (preparingOrders.length > 0) {
            parent.appendChild(ui.createElementWithText('h3', getLanguage() === 'ar' ? 'جاهز للاستلام (بانتظار المندوب)' : 'Ready for Driver Pickup', [], { style: 'margin-bottom: 1rem; font-size: 1.05rem;' }));
            const grid = ui.createElement('div', ['analytics-grid', 'qs-orders-grid'], { style: 'margin-bottom: 2rem;' });
            preparingOrders.forEach(ord => buildOrderCard(grid, ord, true));
            parent.appendChild(grid);
        }

        if (completedOrders.length > 0) {
            parent.appendChild(ui.createElementWithText('h3', getLanguage() === 'ar' ? 'الطلبات المكتملة' : 'Completed Orders', [], { style: 'margin-bottom: 1rem; font-size: 1.05rem; color: var(--color-success);' }));
            const grid2 = ui.createElement('div', ['analytics-grid', 'qs-orders-grid']);
            completedOrders.forEach(ord => buildOrderCard(grid2, ord, true));
            parent.appendChild(grid2);
        }
    }

    function buildOrderCard(container, ord, readonly = false) {
        const isAr = getLanguage() === 'ar';
        let onAccept = null;
        let acceptText = isAr ? 'تأكيد القبول' : 'Accept Order';

        if (!readonly && (ord.status === 'confirmed' || ord.status === 'preparing')) {
            acceptText = isAr ? 'الطلب جاهز للاستلام' : 'Order Ready for Pickup';
            onAccept = () => markOrderReady(ord.id);
        }

        const cardView = ui.renderDashboardOrderCard(ord, {
            readonly: readonly || !onAccept,
            acceptText,
            onAccept
        });

        container.appendChild(cardView);
    }

    return {
        refreshOrders,
        updateStatus,
        renderOrdersTab,
        buildOrderCard
    };
}
