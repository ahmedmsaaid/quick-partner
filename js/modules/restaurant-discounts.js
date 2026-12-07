/**
 * Restaurant Dashboard — Discounts & Promo Codes Module
 * Manages percentage discounts and free delivery promo codes.
 */

export function createDiscountsModule({
    apiFetch,
    ui,
    getLanguage,
    t,
    getOwnerId,
    getDiscounts,
    setDiscounts,
    setDiscountsLoaded,
    getActiveTab,
    renderActiveTab
}) {
    async function refreshDiscounts() {
        try {
            const ownerId = getOwnerId();
            const data = await apiFetch('/api/v1/discounts', {
                method: 'PATCH',
                body: JSON.stringify({
                    pageNumber: 1,
                    pageSize: 1000,
                    enablePagination: false,
                    filters: {
                        CreatorId: ownerId ? parseInt(ownerId) : 0
                    }
                })
            });
            if (data && data.result) {
                setDiscounts(data.result.map(d => ({
                    id: d.id,
                    name: d.name,
                    description: d.description || '',
                    percentage: d.percentage,
                    type: d.type,
                    startDate: d.startDate,
                    endDate: d.endDate,
                    isActive: d.isActive
                })));
                setDiscountsLoaded(true);
            }
        } catch (e) {
            console.error('Failed to load discounts:', e);
        }
    }

    function formatDateTime(dateStr) {
        if (!dateStr) return '-';
        try {
            const d = new Date(dateStr);
            if (isNaN(d.getTime())) return dateStr;
            return d.toLocaleString(getLanguage() === 'ar' ? 'ar-EG' : 'en-US', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            });
        } catch (_) {
            return dateStr;
        }
    }

    function renderDiscountsTab(parent) {
        const discounts = getDiscounts();
        const wrapper = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 1rem; width: 100%;' });

        // Top Bar with Add Discount Button
        const topBar = ui.createElement('div', [], { style: 'display: flex; justify-content: flex-end;' });
        const addDiscountBtn = ui.createElementWithText('button', t('rest_discount_add_btn'), ['btn', 'btn-primary']);
        addDiscountBtn.addEventListener('click', () => showAddDiscountModal());
        topBar.appendChild(addDiscountBtn);
        wrapper.appendChild(topBar);

        // Grid Container for cards
        const grid = ui.createElement('div', ['analytics-grid'], { style: 'margin-top: 1rem; display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1.5rem; width: 100%;' });

        if (discounts.length === 0) {
            const emptyState = ui.createElement('div', ['glass-panel'], { style: 'text-align: center; padding: 3rem 1.5rem; width: 100%; grid-column: 1 / -1;' });
            emptyState.appendChild(ui.createElementWithText('h3', t('rest_discount_empty_title') || '🎟️ No Discounts', [], { style: 'margin-bottom: 0.5rem; font-size: 1.25rem;' }));
            emptyState.appendChild(ui.createElementWithText('p', t('rest_discount_empty_desc'), ['text-secondary'], { style: 'font-size: 0.85rem;' }));
            grid.appendChild(emptyState);
        } else {
            discounts.forEach(disc => {
                const card = ui.createElement('div', ['summary-card'], { style: 'display: flex; flex-direction: column; justify-content: space-between; min-height: 220px; position: relative;' });

                // Header: Name (with copy) + Edit & Delete buttons
                const header = ui.createElement('div', [], { style: 'display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem; width: 100%;' });
                const nameBadge = ui.createElement('div', [], {
                    style: 'display: inline-flex; align-items: center; gap: 0.35rem; font-size: 1.05rem; font-weight: 800; color: var(--rest-color); background: rgba(255, 107, 53, 0.1); border: 1px dashed rgba(255, 107, 53, 0.45); padding: 0.25rem 0.65rem; border-radius: 8px; cursor: pointer; max-width: 70%; overflow: hidden;',
                    title: getLanguage() === 'ar' ? 'اضغط لنسخ الكود' : 'Click to copy code'
                });
                nameBadge.innerHTML = `<span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">🎟️ ${disc.name || '-'}</span> <span style="font-size:0.75rem;">📋</span>`;
                nameBadge.addEventListener('click', () => {
                    navigator.clipboard.writeText(disc.name || '');
                    ui.showToast(getLanguage() === 'ar' ? `تم نسخ الكود: ${disc.name}` : `Copied code: ${disc.name}`, 'success');
                });

                const btnGroup = ui.createElement('div', [], { style: 'display: flex; gap: 0.35rem; flex-shrink: 0;' });
                const editBtn = ui.createElementWithText('button', '✏️', ['btn', 'btn-secondary', 'btn-sm'], { style: 'padding: 0.25rem 0.5rem; font-size: 0.85rem; border-radius: 4px;' });
                editBtn.addEventListener('click', () => showAddDiscountModal(disc));
                const deleteBtn = ui.createElementWithText('button', '🗑️', ['btn', 'btn-danger', 'btn-sm'], { style: 'padding: 0.25rem 0.5rem; font-size: 0.85rem; border-radius: 4px;' });
                deleteBtn.addEventListener('click', () => handleDeleteDiscount(disc));
                btnGroup.appendChild(editBtn);
                btnGroup.appendChild(deleteBtn);

                header.appendChild(nameBadge);
                header.appendChild(btnGroup);
                card.appendChild(header);

                // Description
                const desc = ui.createElementWithText('p', disc.description || '-', ['text-secondary'], { style: 'font-size: 0.8rem; margin: 0.5rem 0; flex-grow: 1; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;' });
                card.appendChild(desc);

                // Large Percentage Value or Free Delivery
                const percentContainer = ui.createElement('div', [], { style: 'display: flex; align-items: baseline; gap: 0.35rem; margin: 0.75rem 0;' });
                if (disc.type === 1) {
                    const freeVal = ui.createElementWithText('span', getLanguage() === 'ar' ? '🛵 توصيل مجاني' : '🛵 Free Delivery', [], { style: 'font-size: 1.4rem; font-weight: 800; color: #10b981;' });
                    percentContainer.appendChild(freeVal);
                } else {
                    const percentVal = ui.createElementWithText('span', `${disc.percentage}%`, [], { style: 'font-size: 2.25rem; font-weight: 800; color: var(--rest-color); font-family: "Outfit", sans-serif;' });
                    const percentLabel = ui.createElementWithText('span', getLanguage() === 'ar' ? 'خصم' : 'OFF', [], { style: 'font-size: 0.85rem; font-weight: 600; color: var(--text-secondary); text-transform: uppercase;' });
                    percentContainer.appendChild(percentVal);
                    percentContainer.appendChild(percentLabel);
                }
                card.appendChild(percentContainer);

                // Footer: Start and End Times
                const cardFooter = ui.createElement('div', [], { style: 'border-top: 1px solid var(--border-color); padding-top: 0.75rem; display: flex; flex-direction: column; gap: 0.35rem; font-size: 0.75rem; color: var(--text-muted);' });

                const startDiv = ui.createElement('div', [], { style: 'display: flex; align-items: center; gap: 0.35rem;' });
                startDiv.innerHTML = `<span>🟢</span> <span>${getLanguage() === 'ar' ? 'البدء:' : 'Starts:'} ${formatDateTime(disc.startDate)}</span>`;

                const endDiv = ui.createElement('div', [], { style: 'display: flex; align-items: center; gap: 0.35rem;' });
                endDiv.innerHTML = `<span>🔴</span> <span>${getLanguage() === 'ar' ? 'الانتهاء:' : 'Ends:'} ${formatDateTime(disc.endDate)}</span>`;

                cardFooter.appendChild(startDiv);
                cardFooter.appendChild(endDiv);
                card.appendChild(cardFooter);

                grid.appendChild(card);
            });
        }

        wrapper.appendChild(grid);
        parent.appendChild(wrapper);
    }

    function showAddDiscountModal(existingDisc = null) {
        const isEdit = !!existingDisc;
        const toLocalInput = (iso) => {
            if (!iso) return '';
            try {
                const d = new Date(iso);
                if (isNaN(d.getTime())) return '';
                const pad = (n) => String(n).padStart(2, '0');
                return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
            } catch (_) { return ''; }
        };

        const form = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 1rem; min-width: 320px;' });
        const isAr = getLanguage() === 'ar';

        const nameWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        nameWrap.appendChild(ui.createElementWithText('label', t('rest_discount_modal_name'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const nameIn = ui.createElement('input', ['search-input'], { type: 'text', value: existingDisc?.name || '', placeholder: isAr ? 'مثال: خصم الصيف / SUMMER15' : 'e.g. Summer Discount / SUMMER15' });
        nameWrap.appendChild(nameIn);

        const typeWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        typeWrap.appendChild(ui.createElementWithText('label', isAr ? 'نوع البرومو كود *' : 'Promo Code Type *', [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const typeSel = ui.createElement('select', ['select-input']);
        typeSel.appendChild(ui.createElementWithText('option', isAr ? '🏷️ خصم بنسبة مئوية (Discount %)' : '🏷️ Percentage Discount (%)', [], { value: '0' }));
        typeSel.appendChild(ui.createElementWithText('option', isAr ? '🛵 توصيل مجاني (Free Delivery)' : '🛵 Free Delivery', [], { value: '1' }));
        typeSel.value = String(existingDisc?.type ?? 0);
        typeWrap.appendChild(typeSel);

        const descWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        descWrap.appendChild(ui.createElementWithText('label', t('rest_discount_modal_desc'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const descIn = ui.createElement('input', ['search-input'], { type: 'text', value: existingDisc?.description || '', placeholder: isAr ? 'وصف الخصم...' : 'Discount description...' });
        descWrap.appendChild(descIn);

        const pctWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        pctWrap.appendChild(ui.createElementWithText('label', t('rest_discount_modal_percentage'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const pctIn = ui.createElement('input', ['search-input'], { type: 'number', min: '1', max: '100', value: existingDisc?.percentage ?? '', placeholder: '15' });
        pctWrap.appendChild(pctIn);

        const syncTypeVisibility = () => {
            const isFree = typeSel.value === '1';
            pctWrap.style.display = isFree ? 'none' : 'flex';
        };
        typeSel.addEventListener('change', syncTypeVisibility);
        syncTypeVisibility();

        const defaultStartIso = existingDisc?.startDate || new Date().toISOString();
        const defaultEndIso = existingDisc?.endDate || new Date(Date.now() + 7 * 86400000).toISOString();

        const startWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        startWrap.appendChild(ui.createElementWithText('label', t('rest_discount_modal_start'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const startIn = ui.createElement('input', ['search-input'], { type: 'datetime-local', value: toLocalInput(defaultStartIso) });
        startWrap.appendChild(startIn);

        const endWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        endWrap.appendChild(ui.createElementWithText('label', t('rest_discount_modal_end'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const endIn = ui.createElement('input', ['search-input'], { type: 'datetime-local', value: toLocalInput(defaultEndIso) });
        endWrap.appendChild(endIn);

        form.appendChild(nameWrap);
        form.appendChild(typeWrap);
        form.appendChild(pctWrap);
        form.appendChild(descWrap);
        form.appendChild(startWrap);
        form.appendChild(endWrap);

        ui.showModal(isEdit ? (isAr ? '✏️ تعديل الخصم / الكود' : '✏️ Edit Discount') : t('rest_discount_modal_add_title'), form, [
            {
                text: t('rest_discount_modal_save'),
                type: 'success',
                closeOnClick: false,
                onClick: async () => {
                    const name = nameIn.value.trim();
                    const type = parseInt(typeSel.value, 10) || 0;
                    const isFreeDelivery = type === 1;
                    const pctVal = pctIn.value.trim();
                    const description = descIn.value.trim() || (isFreeDelivery ? (isAr ? 'توصيل مجاني' : 'Free Delivery') : name);
                    const startDateVal = startIn.value;
                    const endDateVal = endIn.value;

                    let isValid = true;
                    if (!name) {
                        ui.setInputInvalid(nameIn, isAr ? 'الاسم مطلوب' : 'Name is required');
                        isValid = false;
                    }
                    const percentage = isFreeDelivery ? 100 : parseFloat(pctVal);
                    if (!isFreeDelivery && (!pctVal || isNaN(percentage) || percentage <= 0 || percentage > 100)) {
                        ui.setInputInvalid(pctIn, isAr ? 'النسبة المئوية يجب أن تكون بين 1 و 100' : 'Percentage must be between 1 and 100');
                        isValid = false;
                    }
                    if (startDateVal && endDateVal && new Date(startDateVal) >= new Date(endDateVal)) {
                        ui.setInputInvalid(endIn, isAr ? 'تاريخ الانتهاء يجب أن يكون بعد تاريخ البدء' : 'End date must be after start date');
                        isValid = false;
                    }

                    if (!isValid) return;

                    const startDate = startDateVal ? new Date(startDateVal).toISOString() : new Date().toISOString();
                    const endDate = endDateVal ? new Date(endDateVal).toISOString() : new Date(Date.now() + 7 * 86400000).toISOString();

                    if (isEdit) {
                        ui.closeModal();
                        try {
                            await apiFetch('/api/v1/discounts', {
                                method: 'PUT',
                                body: JSON.stringify({
                                    id: existingDisc.id,
                                    name,
                                    description,
                                    percentage,
                                    type,
                                    startDate,
                                    endDate
                                })
                            });
                            ui.showToast(isAr ? 'تم تعديل الخصم بنجاح' : 'Discount updated successfully', 'success');
                            await refreshDiscounts();
                            if (getActiveTab() === 'discounts') renderActiveTab();
                        } catch (err) {
                            ui.showToast((isAr ? 'فشل تعديل الخصم: ' : 'Failed to update discount: ') + err.message, 'error');
                        }
                        return;
                    }

                    const tempId = 'temp-' + Date.now();
                    const newDisc = {
                        id: tempId,
                        name,
                        description,
                        percentage,
                        type,
                        startDate,
                        endDate,
                        isActive: true
                    };
                    getDiscounts().push(newDisc);
                    ui.closeModal();
                    renderActiveTab();

                    try {
                        const response = await apiFetch('/api/v1/discounts', {
                            method: 'POST',
                            body: JSON.stringify({
                                name,
                                description,
                                percentage,
                                type,
                                startDate,
                                endDate
                            })
                        });
                        ui.showToast(isAr ? 'تمت إضافة الخصم بنجاح' : 'Discount created successfully', 'success');

                        const list = getDiscounts();
                        const idx = list.findIndex(d => d.id === tempId);
                        if (idx !== -1 && response.result?.id) {
                            list[idx].id = response.result.id;
                        }

                        await refreshDiscounts();
                        if (getActiveTab() === 'discounts') renderActiveTab();
                    } catch (err) {
                        console.error('Failed to create discount:', err);
                        setDiscounts(getDiscounts().filter(d => d.id !== tempId));
                        renderActiveTab();
                        ui.showToast((isAr ? 'فشل إضافة الخصم: ' : 'Failed to create discount: ') + err.message, 'error');
                    }
                }
            },
            {
                text: t('cancel'),
                type: 'secondary',
                onClick: ui.closeModal
            }
        ]);
    }

    async function handleDeleteDiscount(disc) {
        const confirmMsg = getLanguage() === 'ar'
            ? `هل أنت متأكد من حذف الخصم "${disc.name}"؟`
            : `Are you sure you want to delete discount "${disc.name}"?`;

        if (confirm(confirmMsg)) {
            const originalDiscounts = [...getDiscounts()];
            setDiscounts(getDiscounts().filter(d => d.id !== disc.id));
            renderActiveTab();

            try {
                await apiFetch(`/api/v1/discounts/${disc.id}`, {
                    method: 'DELETE'
                });
                ui.showToast(getLanguage() === 'ar' ? 'تم حذف الخصم بنجاح' : 'Discount deleted successfully', 'success');
                await refreshDiscounts();
                if (getActiveTab() === 'discounts') renderActiveTab();
            } catch (err) {
                console.error('Failed to delete discount:', err);
                setDiscounts(originalDiscounts);
                renderActiveTab();
                ui.showToast((getLanguage() === 'ar' ? 'فشل حذف الخصم: ' : 'Failed to delete discount: ') + err.message, 'error');
            }
        }
    }

    return {
        refreshDiscounts,
        renderDiscountsTab,
        showAddDiscountModal,
        handleDeleteDiscount
    };
}
