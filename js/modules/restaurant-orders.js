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
                    const promoMatch = notesStr.match(/\[Promo:[^\]]*-(\d+(?:\.\d+)?)%\]/);
                    const promoPct = promoMatch ? parseFloat(promoMatch[1]) : 0;
                    const hasFreeDelivery = /\[Promo:[^\]]*(?:توصيل مجاني|Free Delivery)[^\]]*\]/i.test(notesStr);
                    const hasPromo = promoPct > 0 || hasFreeDelivery;
                    const rawItemsTotal = ord.totalPrice - (ord.deliveryFee || 0) - (ord.orderFee || 0);
                    const effectiveItemsTotal = promoPct > 0 ? (rawItemsTotal * (1 - promoPct / 100)) : rawItemsTotal;
                    const effectiveDeliveryFee = hasFreeDelivery ? 0 : (ord.deliveryFee || 0);
                    const effectiveFinalTotal = Math.max(
                        0,
                        (promoPct > 0 ? (ord.totalPrice * (1 - promoPct / 100)) : ord.totalPrice) -
                            (hasFreeDelivery ? (ord.deliveryFee || 0) : 0)
                    );
                    const cleanNotes = notesStr.replace(/\s*\|\s*\[Promo:[^\]]*\]|\[Promo:[^\]]*\]\s*\|\s*|\[Promo:[^\]]*\]/g, '').trim();

                    return {
                        id: ord.id.toString(),
                        vendorId: myRestaurantId ? myRestaurantId.toString() : '',
                        status: mapBackendStatusToLocal(ord.status),
                        items: items,
                        originalPrice: rawItemsTotal,
                        totalPrice: effectiveItemsTotal,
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
                        console.log('🍔 New incoming food orders detected:', newIncoming);
                        ui.showFullScreenOrderAlert(newIncoming[0].id, () => {
                            const queueTab = document.getElementById('rest-menu-queue');
                            if (queueTab) queueTab.click();
                        });

                        newIncoming.forEach(ord => {
                            const title = getLanguage() === 'ar'
                                ? `✅ المندوب قَبِل الطلب (#${ord.id}) - ابدأ التحضير!`
                                : `✅ Driver Accepted Order (#${ord.id}) - Start Prep!`;
                            const body = getLanguage() === 'ar'
                                ? `طلب جديد من ${ord.customerName} - الإجمالي: ${ord.finalTotal || ord.totalPrice} ج.م`
                                : `New food order from ${ord.customerName} - Total: ${ord.finalTotal || ord.totalPrice} EGP`;

                            ui.sendDesktopNotification(title, body, { tag: 'order-' + ord.id });
                            ui.showToast(getLanguage() === 'ar' ? `وصل طلب جديد! #${ord.id}` : `New order received! #${ord.id}`, 'info');
                        });
                    }
                }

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
        try {
            const orders = getOrders();
            let backendStatus = mapLocalStatusToBackend(localStatus);
            const order = orders.find(o => o.id === orderId.toString());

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
                const updatedOrder = getOrders().find(o => o.id === orderId.toString()) || order;
                if (updatedOrder && typeof ui.printOrderReceipt === 'function') {
                    setTimeout(() => ui.printOrderReceipt(updatedOrder), 150);
                }
            }
        } catch (e) {
            console.error('Failed to update order status:', e);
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
                const prepTime = 20;

                await updateStatus(ord.id, 'preparing', { prepTime });
                ui.showToast(getLanguage() === 'ar' ? 'تم بدء تحضير الطلب بنجاح!' : 'Order preparation started!', 'success');

                const targetTabBtn = document.getElementById('rest-menu-progress') || document.getElementById('rest-menu-queue');
                if (targetTabBtn) targetTabBtn.click();
            };

            const cardView = ui.renderDashboardOrderCard(ord, {
                readonly: false,
                acceptText: getLanguage() === 'ar' ? '🍳 قبول وبدء التحضير' : '🍳 Accept & Start Preparing',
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
            { title: isAr ? '🔔 طلبات مؤكدة (جديدة)' : '🔔 Confirmed Orders', status: 'confirmed' },
            { title: isAr ? '🍳 قيد الطهي والتحضير' : '🍳 Preparing in Kitchen', status: 'preparing' },
            { title: isAr ? '🛵 في الطريق مع المندوب' : '🛵 Out for Delivery', status: 'on_the_way' },
            { title: isAr ? '✅ تم التسليم بنجاح' : '✅ Delivered', status: 'completed' }
        ];

        columns.forEach(col => {
            const colDiv = ui.createElement('div', ['kanban-column']);
            const colOrders = orders.filter(o => o.status === col.status);

            const header = ui.createElement('div', ['kanban-column-title']);
            header.appendChild(ui.createElementWithText('span', col.title));
            header.appendChild(ui.createElementWithText('span', colOrders.length.toString(), ['sidebar-badge']));
            colDiv.appendChild(header);

            const cardList = ui.createElement('div', ['kanban-card-list']);

            if (colOrders.length === 0) {
                cardList.appendChild(ui.createElementWithText('div', isAr ? 'لا توجد طلبات في هذه المرحلة' : 'No orders in this stage', [], { style: 'text-align: center; color: var(--text-muted); font-size: 0.8rem; padding: 2rem 0;' }));
            } else {
                colOrders.forEach(ord => {
                    const card = ui.createElement('div', ['kanban-card']);

                    const cardHeader = ui.createElement('div', ['kanban-card-header'], { style: 'align-items: center; gap: 0.5rem;' });
                    const ordHeader = isAr ? `طلب #${ord.id}` : `Order #${ord.id}`;
                    const idAndPayWrap = ui.createElement('div', [], { style: 'display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap;' });
                    idAndPayWrap.appendChild(ui.createElementWithText('span', ordHeader));
                    const pmKanban = Number((ord.rawOrder && ord.rawOrder.paymentMethod !== undefined ? ord.rawOrder.paymentMethod : ord.paymentMethod) || 0);
                    const isKanbanOnline = pmKanban === 1 || pmKanban === 2;
                    const kanbanPayText = pmKanban === 2 ? (isAr ? '👛 محفظة' : '👛 Wallet') : (pmKanban === 1 ? (isAr ? '💳 أونلاين' : '💳 Online') : (isAr ? '💵 كاش' : '💵 Cash'));
                    const kanbanPayColor = isKanbanOnline ? '#10b981' : '#f59e0b';
                    idAndPayWrap.appendChild(ui.createElementWithText('span', kanbanPayText, [], {
                        style: `color: ${kanbanPayColor}; font-size: 0.68rem; font-weight: 700; background: ${kanbanPayColor}18; padding: 0.1rem 0.45rem; border-radius: 10px; border: 1px solid ${kanbanPayColor}40;`
                    }));
                    cardHeader.appendChild(idAndPayWrap);
                    const priceSpan = ui.createElement('span', [], { style: 'color: var(--color-success); font-weight: 800; white-space: nowrap; flex-shrink: 0;' });
                    if (ord.hasPromo) {
                        priceSpan.innerHTML = `<span style="text-decoration: line-through; color: var(--text-muted); font-size: 0.75rem; margin-inline-end: 0.35rem;">${ord.originalPrice.toFixed(2)}</span><span>${ord.totalPrice.toFixed(2)} ${currText}</span>`;
                    } else {
                        priceSpan.textContent = `${ord.totalPrice.toFixed(2)} ${currText}`;
                    }
                    cardHeader.appendChild(priceSpan);
                    card.appendChild(cardHeader);

                    if (ord.customerName) {
                        const custEl = ui.createElement('div', [], { style: 'font-size: 0.8rem; font-weight: 700; color: var(--text-secondary);' });
                        custEl.appendChild(ui.createElementWithText('span', `👤 ${ord.customerName}`));
                        card.appendChild(custEl);
                    }

                    const cardItems = ui.createElement('div', ['kanban-card-items']);
                    const itemsText = ord.items.map(i => `${i.qty}x ${i.name}`).join(', ');
                    cardItems.appendChild(ui.createElementWithText('p', itemsText.length > 60 ? itemsText.slice(0, 57) + '...' : itemsText));
                    card.appendChild(cardItems);

                    const rawCardNotes = (ord.notes || (ord.rawOrder && (ord.rawOrder.notes || ord.rawOrder.note)) || '').toString();
                    const cardNotes = rawCardNotes.replace(/\s*\|\s*\[Promo:[^\]]*\]|\[Promo:[^\]]*\]\s*\|\s*|\[Promo:[^\]]*\]/g, '').trim();
                    if (cardNotes) {
                        const notesEl = ui.createElement('div', [], { style: 'font-size: 0.76rem; color: #d97706; background: rgba(245, 158, 11, 0.1); border: 1px dashed rgba(245, 158, 11, 0.35); border-radius: 6px; padding: 3px 6px; margin: 2px 0;' });
                        notesEl.appendChild(ui.createElementWithText('span', `📝 ${cardNotes}`));
                        card.appendChild(notesEl);
                    }

                    const footer = ui.createElement('div', ['kanban-card-footer'], { style: 'flex-wrap: wrap; gap: 0.5rem;' });

                    if (col.status === 'confirmed') {
                        const actionBtn = ui.createElementWithText('button', isAr ? '🍳 بدء التحضير' : '🍳 Start Preparing', ['btn', 'btn-primary', 'btn-sm'], { style: 'flex: 1; justify-content: center; font-weight: 800;' });
                        actionBtn.addEventListener('click', async (e) => {
                            e.stopPropagation();
                            await updateStatus(ord.id, 'preparing');
                        });
                        footer.appendChild(actionBtn);
                    } else if (col.status === 'preparing') {
                        const prepBadge = ui.createElementWithText('span', isAr ? '⏱️ قيد الطهي' : '⏱️ Cooking', [], { style: 'color: var(--color-pending); font-weight: 700; font-size: 0.78rem; white-space: nowrap; width: 100%;' });
                        footer.appendChild(prepBadge);

                        const actionBtn = ui.createElementWithText('button', isAr ? '🛵 تسليم للطيار' : '🛵 Hand to Captain', ['btn', 'btn-primary', 'btn-sm'], { style: 'flex: 1; justify-content: center; font-weight: 800; white-space: nowrap;' });
                        actionBtn.addEventListener('click', async (e) => {
                            e.stopPropagation();
                            await updateStatus(ord.id, 'on_the_way');
                        });
                        footer.appendChild(actionBtn);
                    } else if (col.status === 'on_the_way') {
                        const statusInfo = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.2rem; width: 100%;' });
                        statusInfo.appendChild(ui.createElementWithText('span', isAr ? `🛵 في الطريق مع ${ord.captainName || 'المندوب'}` : `🛵 On the way with ${ord.captainName || 'Driver'}`, [], { style: 'color: var(--color-info); font-size: 0.75rem;' }));
                        footer.appendChild(statusInfo);
                    } else if (col.status === 'completed') {
                        footer.appendChild(ui.createElementWithText('span', isAr ? '✅ تم التسليم' : '✅ Delivered', [], { style: 'color: var(--color-success); font-weight: bold; font-size: 0.8rem;' }));
                    }

                    const kanbanPrintBtn = ui.createElementWithText('button', '🖨️', ['btn', 'btn-secondary', 'btn-xs'], {
                        title: isAr ? 'طباعة الفاتورة' : 'Print Invoice',
                        style: 'padding: 0.35rem 0.6rem; font-size: 0.85rem; margin-inline-start: auto; border-radius: 6px;'
                    });
                    kanbanPrintBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        ui.showOrderReceiptModal(ord);
                    });
                    footer.appendChild(kanbanPrintBtn);

                    card.appendChild(footer);

                    card.addEventListener('click', () => {
                        ui.showOrderDetailsModal(ord, col.status === 'confirmed' ? () => updateStatus(ord.id, 'preparing') : null, isAr ? '🍳 بدء التحضير' : '🍳 Start Preparing');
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
        const isConfirmed = order && order.status === 'confirmed';
        ui.showOrderDetailsModal(order, {
            readonly: !isConfirmed,
            acceptText: getLanguage() === 'ar' ? '🍳 بدء التحضير' : '🍳 Start Preparing',
            onAccept: isConfirmed ? async () => {
                ui.stopAlarmSound();
                await updateStatus(order.id, 'preparing', { prepTime: 20 });
                ui.showToast(getLanguage() === 'ar' ? 'تم بدء تحضير الطلب بنجاح!' : 'Order preparation started!', 'success');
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
