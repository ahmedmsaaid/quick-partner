/**
 * Market Dashboard — Promotional Offers Module
 * Manages supermarket bundle/promotional offers CRUD, status filter, and active toggle.
 */

export function createOffersModule({
    apiFetch,
    uploadImage,
    getImageUrl,
    clearInvalid,
    ui,
    getLanguage,
    t,
    getOwnerId,
    getOffers,
    setOffers,
    setOffersLoaded,
    getProducts,
    getActiveTab,
    renderActiveTab
}) {
    let offerStatusFilter = 'all';

    async function refreshOffers() {
        try {
            const ownerId = getOwnerId();
            const marketProducts = getProducts();
            const data = await apiFetch('/api/v1/offers', {
                method: 'PATCH',
                body: JSON.stringify({
                    pageNumber: 1, pageSize: 1000, enablePagination: false,
                    includesPath: ['OfferProducts.Product'],
                    filters: { CreatorId: ownerId ? parseInt(ownerId) : 0 }
                })
            });
            if (data && data.result) {
                const tempOffers = [];
                for (const o of data.result) {
                    const resolvedProducts = [];
                    const rawProducts = o.products || [];
                    for (const p of rawProducts) {
                        if (p.name) {
                            resolvedProducts.push({
                                id: p.id,
                                name: p.name,
                                price: p.price,
                                image: p.photo || '',
                                quantity: p.quantity || 1
                            });
                        } else {
                            const localProd = marketProducts.find(mp => mp.id.toString() === p.id.toString());
                            if (localProd) {
                                resolvedProducts.push({
                                    id: p.id,
                                    name: localProd.name,
                                    price: localProd.price,
                                    image: localProd.image,
                                    quantity: p.quantity || 1
                                });
                            } else {
                                try {
                                    const prodData = await apiFetch(`/api/v1/products/${p.id}`, { method: 'GET' });
                                    if (prodData && prodData.result) {
                                        resolvedProducts.push({
                                            id: p.id,
                                            name: prodData.result.name,
                                            price: prodData.result.price,
                                            image: prodData.result.photo || '',
                                            quantity: p.quantity || 1
                                        });
                                    } else {
                                        resolvedProducts.push({ id: p.id, name: `${getLanguage() === 'ar' ? 'منتج' : 'Product'} #${p.id}`, price: 0, quantity: p.quantity || 1 });
                                    }
                                } catch (_) {
                                    resolvedProducts.push({ id: p.id, name: `${getLanguage() === 'ar' ? 'منتج' : 'Product'} #${p.id}`, price: 0, quantity: p.quantity || 1 });
                                }
                            }
                        }
                    }
                    tempOffers.push({
                        id: o.id, name: o.name, price: o.price,
                        featuredPhoto: o.featuredPhoto || '',
                        otherPhotos: Array.isArray(o.otherPhotos) && o.otherPhotos.length > 0 ? o.otherPhotos : (o.featuredPhoto ? [o.featuredPhoto] : []),
                        description: o.description || '',
                        active: o.active,
                        offerType: o.offerType, type: o.type,
                        numberOfClicks: o.numberOfClicks,
                        numberOfWatches: o.numberOfWatches,
                        numberOfBooking: o.numberOfBooking,
                        products: resolvedProducts,
                        createdOn: o.createdOn
                    });
                }
                setOffers(tempOffers);
                setOffersLoaded(true);
            }
        } catch (e) { console.error('Failed to load offers:', e); }
    }

    function showEditOfferModal(offer) {
        const isAr = getLanguage() === 'ar';
        const form = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 1rem; min-width: 320px; max-width: 480px;' });

        const nameWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        nameWrap.appendChild(ui.createElementWithText('label', t('offer_modal_name'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const nameIn = ui.createElement('input', ['search-input'], { type: 'text', value: offer.name || '' });
        nameWrap.appendChild(nameIn);
        form.appendChild(nameWrap);

        const descWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        descWrap.appendChild(ui.createElementWithText('label', t('offer_modal_desc'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const descIn = ui.createElement('textarea', ['search-input'], { style: 'min-height: 60px; font-family: inherit; resize: vertical;' });
        descIn.value = offer.description || '';
        descWrap.appendChild(descIn);
        form.appendChild(descWrap);

        const priceWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        priceWrap.appendChild(ui.createElementWithText('label', t('offer_modal_price'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const priceIn = ui.createElement('input', ['search-input'], { type: 'number', step: '0.01', min: '0', value: offer.price || '0' });
        priceWrap.appendChild(priceIn);
        form.appendChild(priceWrap);

        const imgWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        imgWrap.appendChild(ui.createElementWithText('label', t('offer_modal_photo'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const imgRow = ui.createElement('div', [], { style: 'display: flex; gap: 1rem; align-items: center;' });
        const imgInput = ui.createElement('input', [], { type: 'file', accept: 'image/*', style: 'display: none;' });
        const uploadImgBtn = ui.createElementWithText('button', isAr ? 'تغيير الصورة' : 'Change Image', ['btn', 'btn-secondary']);
        uploadImgBtn.addEventListener('click', () => imgInput.click());

        let uploadedPhotoKey = offer.featuredPhoto || '';
        const previewImg = ui.createElement('img', [], {
            src: uploadedPhotoKey ? getImageUrl(uploadedPhotoKey) : '',
            style: `width: 50px; height: 50px; border-radius: var(--radius-sm); border: 1px solid var(--border-color); object-fit: cover; display: ${uploadedPhotoKey ? 'block' : 'none'};`
        });

        imgInput.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (file) {
                previewImg.src = URL.createObjectURL(file);
                previewImg.style.display = 'block';
                try {
                    const result = await uploadImage(file);
                    if (result) {
                        uploadedPhotoKey = result;
                        previewImg.src = getImageUrl(uploadedPhotoKey);
                    }
                } catch (_) {
                    ui.showToast(t('offer_modal_img_upload_error'), 'error');
                }
            }
        });
        imgRow.appendChild(uploadImgBtn);
        imgRow.appendChild(imgInput);
        imgRow.appendChild(previewImg);
        imgWrap.appendChild(imgRow);
        form.appendChild(imgWrap);

        const activeLabel = ui.createElement('label', ['switch-container'], { style: 'margin-top: 0.5rem;' });
        const activeInput = ui.createElement('input', ['switch-input'], { type: 'checkbox' });
        activeInput.checked = !!offer.active;
        const activeSlider = ui.createElement('div', ['switch-slider']);
        activeLabel.appendChild(activeInput);
        activeLabel.appendChild(activeSlider);
        activeLabel.appendChild(ui.createElementWithText('span', isAr ? 'تفعيل العرض' : 'Enable Offer', [], { style: 'font-size: 0.85rem; font-weight: 600;' }));
        form.appendChild(activeLabel);

        ui.showModal(isAr ? '✏️ تعديل العرض' : '✏️ Edit Offer', form, [
            {
                text: isAr ? 'حفظ التعديلات' : 'Save Changes',
                type: 'success',
                closeOnClick: false,
                onClick: async () => {
                    const name = nameIn.value.trim();
                    const priceVal = priceIn.value.trim();
                    const description = descIn.value.trim();

                    clearInvalid(nameIn);
                    clearInvalid(priceIn);

                    if (!name) {
                        ui.setInputInvalid(nameIn, t('offer_modal_err_name'));
                        return;
                    }
                    const price = parseFloat(priceVal);
                    if (!priceVal || isNaN(price) || price < 0) {
                        ui.setInputInvalid(priceIn, t('offer_modal_err_price'));
                        return;
                    }

                    try {
                        const otherPhotosList = (Array.isArray(offer.otherPhotos) && offer.otherPhotos.length > 0)
                            ? offer.otherPhotos
                            : (uploadedPhotoKey ? [uploadedPhotoKey] : (offer.featuredPhoto ? [offer.featuredPhoto] : []));

                        const updateBody = {
                            id: offer.id,
                            name: name,
                            price: price,
                            description: description,
                            featuredPhoto: uploadedPhotoKey,
                            otherPhotos: otherPhotosList,
                            active: activeInput.checked,
                            offerType: offer.offerType ?? 1,
                            type: offer.type ?? 1
                        };
                        if (offer.products && Array.isArray(offer.products)) {
                            updateBody.productId = offer.products.map(p => ({
                                productId: p.id || p.productId,
                                quantity: p.quantity || 1
                            }));
                        }

                        await apiFetch('/api/v1/offers', {
                            method: 'PUT',
                            body: JSON.stringify(updateBody)
                        });

                        ui.showToast(isAr ? 'تم تعديل العرض بنجاح' : 'Offer updated successfully', 'success');
                        ui.closeModal();
                        await refreshOffers();
                        renderActiveTab();
                    } catch (e) {
                        console.error('Failed to update offer:', e);
                        ui.showToast((isAr ? 'فشل تعديل العرض: ' : 'Failed to update offer: ') + e.message, 'error');
                    }
                }
            },
            {
                text: t('btn_cancel'),
                type: 'secondary',
                onClick: ui.closeModal
            }
        ]);
    }

    function renderOffersTab(parent) {
        const isAr = getLanguage() === 'ar';
        const offers = getOffers();
        const wrapper = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 1rem; width: 100%;' });

        const topBar = ui.createElement('div', [], { style: 'display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap;' });

        const filterWrap = ui.createElement('div', [], { style: 'display: flex; gap: 0.5rem; align-items: center;' });
        filterWrap.appendChild(ui.createElementWithText('span', isAr ? 'فلترة العروض:' : 'Filter Offers:', [], { style: 'font-weight: 600; font-size: 0.85rem;' }));

        const filterSelect = ui.createElement('select', ['search-input'], { style: 'padding: 0.4rem 0.8rem; font-size: 0.85rem; border-radius: var(--radius-md); width: auto;' });
        const optAll = ui.createElementWithText('option', isAr ? 'الكل' : 'All', [], { value: 'all' });
        const optActive = ui.createElementWithText('option', isAr ? 'نشط' : 'Active', [], { value: 'active' });
        const optInactive = ui.createElementWithText('option', isAr ? 'غير نشط' : 'Inactive', [], { value: 'inactive' });

        if (offerStatusFilter === 'active') optActive.selected = true;
        else if (offerStatusFilter === 'inactive') optInactive.selected = true;
        else optAll.selected = true;

        filterSelect.appendChild(optAll);
        filterSelect.appendChild(optActive);
        filterSelect.appendChild(optInactive);

        filterSelect.addEventListener('change', (e) => {
            offerStatusFilter = e.target.value;
            renderActiveTab();
        });

        filterWrap.appendChild(filterSelect);
        topBar.appendChild(filterWrap);

        const addOfferBtn = ui.createElementWithText('button', t('offer_add_btn'), ['btn', 'btn-primary']);
        addOfferBtn.addEventListener('click', showAddOfferModal);
        topBar.appendChild(addOfferBtn);
        wrapper.appendChild(topBar);

        const grid = ui.createElement('div', ['analytics-grid'], { style: 'margin-top: 1rem; display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1.5rem; width: 100%;' });

        const filteredOffers = offers.filter(o => {
            if (offerStatusFilter === 'active') return !!o.active;
            if (offerStatusFilter === 'inactive') return !o.active;
            return true;
        });

        if (filteredOffers.length === 0) {
            const emptyState = ui.createElement('div', ['glass-panel'], { style: 'text-align: center; padding: 3rem 1.5rem; width: 100%; grid-column: 1 / -1;' });
            emptyState.appendChild(ui.createElementWithText('h3', t('offer_empty_title'), [], { style: 'margin-bottom: 0.5rem; font-size: 1.25rem;' }));
            emptyState.appendChild(ui.createElementWithText('p', t('offer_empty_desc'), ['text-secondary'], { style: 'font-size: 0.85rem;' }));
            grid.appendChild(emptyState);
        } else {
            filteredOffers.forEach(offer => {
                const card = ui.createElement('div', ['summary-card'], { style: 'display: flex; flex-direction: column; min-height: 260px; position: relative; overflow: hidden;' });

                const accent = ui.createElement('div', [], { style: 'position: absolute; top: -20px; right: -20px; width: 90px; height: 90px; border-radius: 50%; background: var(--mkt-color, #2ed573); opacity: 0.08; pointer-events: none;' });
                card.appendChild(accent);

                if (offer.featuredPhoto) {
                    const img = ui.createElement('img', [], {
                        src: getImageUrl(offer.featuredPhoto),
                        style: 'width: 100%; height: 110px; object-fit: cover; border-radius: 8px; margin-bottom: 0.75rem; border: 1px solid var(--border-color);'
                    });
                    card.appendChild(img);
                } else {
                    const imgPlaceholder = ui.createElement('div', [], {
                        style: 'height: 110px; background: linear-gradient(135deg, var(--mkt-color, #2ed573) 0%, #1e90ff 100%); border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 2.5rem; margin-bottom: 0.75rem;'
                    });
                    imgPlaceholder.textContent = '🏷️';
                    card.appendChild(imgPlaceholder);
                }

                const headerRow = ui.createElement('div', [], { style: 'display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem; margin-bottom: 0.4rem;' });
                headerRow.appendChild(ui.createElementWithText('strong', offer.name || '-', [], { style: 'font-size: 1.05rem; font-weight: 700; color: var(--text-primary); flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;' }));

                const btnGroup = ui.createElement('div', [], { style: 'display: flex; gap: 0.35rem; flex-shrink: 0;' });
                const editBtn = ui.createElementWithText('button', '✏️', ['btn', 'btn-secondary', 'btn-sm'], { style: 'padding: 0.25rem 0.5rem; font-size: 0.85rem; border-radius: 4px;' });
                editBtn.addEventListener('click', () => showEditOfferModal(offer));
                btnGroup.appendChild(editBtn);

                const delBtn = ui.createElementWithText('button', '🗑️', ['btn', 'btn-danger', 'btn-sm'], { style: 'padding: 0.25rem 0.5rem; font-size: 0.85rem; border-radius: 4px;' });
                delBtn.addEventListener('click', () => handleDeleteOffer(offer));
                btnGroup.appendChild(delBtn);

                headerRow.appendChild(btnGroup);
                card.appendChild(headerRow);

                if (offer.description) {
                    card.appendChild(ui.createElementWithText('p', offer.description, ['text-secondary'], { style: 'font-size: 0.78rem; margin-bottom: 0.5rem; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;' }));
                }

                if (offer.products && offer.products.length > 0) {
                    const prodContainer = ui.createElement('div', [], {
                        style: 'margin: 0.4rem 0; padding: 0.4rem 0.6rem; background: rgba(0, 0, 0, 0.02); border-radius: 6px; border: 1px dashed var(--border-color); max-height: 90px; overflow-y: auto;'
                    });
                    const prodTitle = ui.createElementWithText('div', isAr ? '📦 المنتجات المشمولة:' : '📦 Included Products:', [], {
                        style: 'font-size: 0.75rem; font-weight: 600; color: var(--text-secondary); margin-bottom: 0.25rem;'
                    });
                    prodContainer.appendChild(prodTitle);

                    const prodList = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.2rem;' });
                    offer.products.forEach(p => {
                        const item = ui.createElement('div', [], { style: 'display: flex; justify-content: space-between; align-items: center; font-size: 0.72rem; color: var(--text-primary);' });
                        const qtyStr = p.quantity && p.quantity > 1 ? ` (x${p.quantity})` : '';
                        item.appendChild(ui.createElementWithText('span', `• ${p.name || (isAr ? 'منتج غير معروف' : 'Unknown Product')}${qtyStr}`, [], {
                            style: 'text-overflow: ellipsis; overflow: hidden; white-space: nowrap; max-width: 70%;'
                        }));
                        if (p.price) {
                            item.appendChild(ui.createElementWithText('span', `${(parseFloat(p.price) || 0).toFixed(2)} ${isAr ? 'ج.م' : 'EGP'}`, ['text-muted', 'num'], { style: 'font-size: 0.85rem;' }));
                        }
                        prodList.appendChild(item);
                    });
                    prodContainer.appendChild(prodList);
                    card.appendChild(prodContainer);
                }

                const priceEl = ui.createElement('div', [], { style: 'margin-bottom: 0.5rem;' });
                priceEl.appendChild(ui.createElementWithText('span', `${(parseFloat(offer.price) || 0).toFixed(2)} ${isAr ? 'ج.م' : 'EGP'}`, ['num'], { style: 'font-size: 1.3rem; font-weight: 800; color: var(--color-success);' }));
                card.appendChild(priceEl);

                const activeToggleWrap = ui.createElement('div', [], { style: 'display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.75rem; padding: 0.4rem 0.6rem; background: rgba(0, 0, 0, 0.03); border-radius: 6px; border: 1px solid var(--border-color);' });
                activeToggleWrap.appendChild(ui.createElementWithText('span', isAr ? 'تفعيل العرض' : 'Enable Offer', [], { style: 'font-size: 0.8rem; font-weight: 600;' }));

                const isOfferActive = !!offer.active;
                const swLabel = ui.createElement('label', ['switch-container']);
                const swInput = ui.createElement('input', ['switch-input'], { type: 'checkbox' });
                swInput.checked = isOfferActive;

                swInput.addEventListener('change', async (e) => {
                    swInput.disabled = true;
                    const newActive = swInput.checked;
                    try {
                        const otherPhotosList = (Array.isArray(offer.otherPhotos) && offer.otherPhotos.length > 0)
                            ? offer.otherPhotos
                            : (offer.featuredPhoto ? [offer.featuredPhoto] : []);

                        const updateBody = {
                            id: offer.id,
                            name: offer.name,
                            price: parseFloat(offer.price) || 0,
                            description: offer.description || '',
                            featuredPhoto: offer.featuredPhoto || '',
                            otherPhotos: otherPhotosList,
                            active: newActive,
                            offerType: offer.offerType ?? 1,
                            type: offer.type ?? 1
                        };
                        if (offer.products && Array.isArray(offer.products)) {
                            updateBody.productId = offer.products.map(p => ({
                                productId: p.id || p.productId,
                                quantity: p.quantity || 1
                            }));
                        }
                        await apiFetch('/api/v1/offers', {
                            method: 'PUT',
                            body: JSON.stringify(updateBody)
                        });
                        offer.active = newActive;
                        ui.showToast(newActive ? (isAr ? 'تم تفعيل العرض بنجاح' : 'Offer enabled') : (isAr ? 'تم إيقاف العرض بنجاح' : 'Offer disabled'), 'success');
                        await refreshOffers();
                        renderActiveTab();
                    } catch (err) {
                        console.error('Failed to toggle offer active status:', err);
                        ui.showToast((isAr ? 'خطأ في تغيير حالة العرض' : 'Error toggling offer status') + ': ' + err.message, 'error');
                        e.target.checked = !e.target.checked;
                    } finally {
                        swInput.disabled = false;
                    }
                });

                swLabel.appendChild(swInput);
                swLabel.appendChild(ui.createElement('span', ['switch-slider']));
                activeToggleWrap.appendChild(swLabel);
                card.appendChild(activeToggleWrap);

                const badgeRow = ui.createElement('div', [], { style: 'display: flex; gap: 0.4rem; flex-wrap: wrap; margin-bottom: 0.75rem;' });
                if (offer.active) {
                    badgeRow.appendChild(ui.createElementWithText('span', t('offer_status_active'), ['badge', 'badge-success']));
                } else {
                    badgeRow.appendChild(ui.createElementWithText('span', t('offer_status_inactive'), ['badge', 'badge-danger']));
                }
                card.appendChild(badgeRow);

                if (offer.numberOfClicks !== undefined || offer.numberOfWatches !== undefined || offer.numberOfBooking !== undefined) {
                    const statsRow = ui.createElement('div', [], { style: 'display: flex; gap: 1rem; border-top: 1px solid var(--border-color); padding-top: 0.75rem; margin-top: auto; font-size: 0.75rem; color: var(--text-muted);' });
                    const makeStatEl = (icon, val, label) => {
                        const el = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; align-items: center; gap: 0.15rem;' });
                        el.appendChild(ui.createElementWithText('span', `${icon} ${val}`, [], { style: 'font-weight: 700; font-size: 0.85rem; color: var(--text-primary);' }));
                        el.appendChild(ui.createElementWithText('span', label, [], {}));
                        return el;
                    };
                    if (offer.numberOfClicks !== undefined) statsRow.appendChild(makeStatEl('👆', offer.numberOfClicks, t('offer_clicks')));
                    if (offer.numberOfWatches !== undefined) statsRow.appendChild(makeStatEl('👁️', offer.numberOfWatches, t('offer_watches')));
                    if (offer.numberOfBooking !== undefined) statsRow.appendChild(makeStatEl('📋', offer.numberOfBooking, t('offer_bookings')));
                    if (statsRow.children.length > 0) card.appendChild(statsRow);
                }

                grid.appendChild(card);
            });
        }

        wrapper.appendChild(grid);
        parent.appendChild(wrapper);
    }

    function showAddOfferModal() {
        const marketProducts = getProducts();
        const form = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 1rem; min-width: 320px; max-width: 480px;' });

        const nameWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        nameWrap.appendChild(ui.createElementWithText('label', t('offer_modal_name'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const nameIn = ui.createElement('input', ['search-input'], { type: 'text', placeholder: getLanguage() === 'ar' ? 'مثال: عرض نهاية الأسبوع' : 'e.g. Weekend Bundle Deal' });
        nameWrap.appendChild(nameIn);
        form.appendChild(nameWrap);

        const descWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        descWrap.appendChild(ui.createElementWithText('label', t('offer_modal_desc'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const descIn = ui.createElement('textarea', ['search-input'], { style: 'min-height: 60px; font-family: inherit; resize: vertical;', placeholder: getLanguage() === 'ar' ? 'وصف العرض...' : 'Offer description...' });
        descWrap.appendChild(descIn);
        form.appendChild(descWrap);

        const priceWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        priceWrap.appendChild(ui.createElementWithText('label', t('offer_modal_price'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const priceIn = ui.createElement('input', ['search-input'], { type: 'number', step: '0.01', min: '0', value: '10.00' });
        priceWrap.appendChild(priceIn);
        form.appendChild(priceWrap);

        const imgWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        imgWrap.appendChild(ui.createElementWithText('label', t('offer_modal_image'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const imgRow = ui.createElement('div', [], { style: 'display: flex; gap: 1rem; align-items: center;' });
        const imgInput = ui.createElement('input', [], { type: 'file', accept: 'image/*', style: 'display: none;' });
        const uploadImgBtn = ui.createElementWithText('button', getLanguage() === 'ar' ? 'اختر صورة' : 'Choose Image', ['btn', 'btn-secondary']);
        uploadImgBtn.addEventListener('click', () => imgInput.click());
        const previewImg = ui.createElement('img', [], { style: 'width: 50px; height: 50px; border-radius: var(--radius-sm); border: 1px solid var(--border-color); object-fit: cover; display: none;' });
        let uploadedPhotoKey = '';
        imgInput.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (file) {
                previewImg.src = URL.createObjectURL(file);
                previewImg.style.display = 'block';
                try {
                    const result = await uploadImage(file);
                    if (result) { uploadedPhotoKey = result; previewImg.src = getImageUrl(uploadedPhotoKey); }
                } catch (_) {
                    ui.showToast(getLanguage() === 'ar' ? 'فشل رفع الصورة' : 'Failed to upload image', 'error');
                }
            }
        });
        imgRow.appendChild(uploadImgBtn);
        imgRow.appendChild(imgInput);
        imgRow.appendChild(previewImg);
        imgWrap.appendChild(imgRow);
        const imgHint = ui.createElementWithText('span', getLanguage() === 'ar' ? 'الأبعاد الموصى بها: 1050 × 450 بكسل (نسبة 7:3)' : 'Recommended dimensions: 1050 × 450 px (7:3)', [], { style: 'font-size: 0.75rem; color: var(--text-muted); display: block; margin-top: 0.25rem;' });
        imgWrap.appendChild(imgHint);
        form.appendChild(imgWrap);

        const prodWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.5rem;' });
        const prodNote = ui.createElementWithText('small', getLanguage() === 'ar' ? '(مطلوب - اختر منتج واحد على الأقل للعرض)' : '(Required - Select at least 1 product for the offer)', [], { style: 'color: var(--color-warning, #ffa502); font-size: 0.75rem; font-weight: 500;' });
        prodWrap.appendChild(prodNote);

        const checkboxContainer = ui.createElement('div', [], {
            style: 'display: flex; flex-direction: column; gap: 0.4rem; max-height: 160px; overflow-y: auto; border: 1px solid var(--border-color); border-radius: var(--radius-sm); padding: 0.5rem; background: rgba(255, 255, 255, 0.02);'
        });

        const checkboxes = [];
        if (marketProducts.length === 0) {
            const noProds = ui.createElementWithText('span', getLanguage() === 'ar' ? 'لا توجد منتجات متوفرة' : 'No products available', ['text-muted'], { style: 'font-size: 0.85rem; padding: 0.25rem;' });
            checkboxContainer.appendChild(noProds);
        } else {
            marketProducts.forEach(p => {
                const itemWrap = ui.createElement('div', [], {
                    style: 'display: flex; align-items: center; justify-content: space-between; gap: 0.6rem; padding: 0.35rem 0.5rem; border-radius: var(--radius-sm); transition: background-color 0.2s; user-select: none;'
                });
                itemWrap.addEventListener('mouseover', () => { itemWrap.style.backgroundColor = 'rgba(255, 255, 255, 0.04)'; });
                itemWrap.addEventListener('mouseout', () => { itemWrap.style.backgroundColor = 'transparent'; });

                const leftPart = ui.createElement('label', [], {
                    style: 'display: flex; align-items: center; gap: 0.6rem; cursor: pointer; flex: 1; margin: 0;'
                });

                const isFirst = checkboxes.length === 0;
                const chk = ui.createElement('input', [], { type: 'checkbox', value: p.id.toString(), style: 'cursor: pointer;' });
                if (isFirst) chk.checked = true;
                leftPart.appendChild(chk);

                if (p.image) {
                    const img = ui.createElement('img', [], {
                        src: getImageUrl(p.image),
                        style: 'width: 24px; height: 24px; object-fit: cover; border-radius: 4px; border: 1px solid var(--border-color);'
                    });
                    leftPart.appendChild(img);
                }

                const nameSpan = ui.createElementWithText('span', `${p.name} (${(p.price || 0).toFixed(2)} ${isAr ? 'ج.م' : 'EGP'})`, [], { style: 'font-size: 0.85rem; color: var(--text-primary);' });
                leftPart.appendChild(nameSpan);
                itemWrap.appendChild(leftPart);

                const qtyContainer = ui.createElement('div', [], {
                    style: 'display: flex; align-items: center; gap: 0.35rem;'
                });
                const qtyLabel = ui.createElementWithText('span', getLanguage() === 'ar' ? 'العدد:' : 'Qty:', [], { style: 'font-size: 0.75rem; color: var(--text-muted);' });
                const qtyInput = ui.createElement('input', [], {
                    type: 'number',
                    value: '1',
                    min: '1',
                    style: 'width: 55px; padding: 0.15rem 0.3rem; border: 1px solid var(--border-color); border-radius: 4px; background: rgba(0, 0, 0, 0.2); color: var(--text-primary); font-size: 0.75rem; text-align: center;',
                    disabled: !isFirst
                });
                qtyContainer.appendChild(qtyLabel);
                qtyContainer.appendChild(qtyInput);
                itemWrap.appendChild(qtyContainer);

                chk.addEventListener('change', () => {
                    qtyInput.disabled = !chk.checked;
                    if (!chk.checked) {
                        qtyInput.value = '1';
                    }
                });

                checkboxContainer.appendChild(itemWrap);
                checkboxes.push({ chk, qtyInput });
            });
        }
        prodWrap.appendChild(checkboxContainer);
        form.appendChild(prodWrap);

        const activeLabel = ui.createElement('label', ['switch-container'], { style: 'margin-top: 0.5rem;' });
        const activeInput = ui.createElement('input', ['switch-input'], { type: 'checkbox' });
        activeInput.checked = true;
        const activeSlider = ui.createElement('div', ['switch-slider']);
        activeLabel.appendChild(activeInput);
        activeLabel.appendChild(activeSlider);
        activeLabel.appendChild(ui.createElementWithText('span', t('offer_modal_active'), [], { style: 'font-size: 0.85rem;' }));
        form.appendChild(activeLabel);

        const editableLabel = ui.createElement('label', ['switch-container'], { style: 'margin-top: 0.5rem;' });
        const editableInput = ui.createElement('input', ['switch-input'], { type: 'checkbox' });
        editableInput.checked = false;
        const editableSlider = ui.createElement('div', ['switch-slider']);
        editableLabel.appendChild(editableInput);
        editableLabel.appendChild(editableSlider);
        editableLabel.appendChild(ui.createElementWithText('span', t('offer_modal_editable'), [], { style: 'font-size: 0.85rem;' }));
        form.appendChild(editableLabel);

        ui.showModal(t('offer_modal_add_title'), form, [
            {
                text: t('offer_modal_save'),
                type: 'success',
                closeOnClick: false,
                onClick: async () => {
                    const name = nameIn.value.trim();
                    const priceVal = priceIn.value.trim();
                    const description = descIn.value.trim();
                    const currentProducts = getProducts();

                    const productObjectsList = [];
                    const selectedProductIds = [];
                    const productsWithQty = [];
                    checkboxes.forEach(item => {
                        if (item.chk.checked) {
                            const id = parseInt(item.chk.value, 10);
                            if (!isNaN(id) && id > 0) {
                                const qty = parseInt(item.qtyInput.value, 10) || 1;
                                selectedProductIds.push(id);
                                productObjectsList.push({
                                    productId: id,
                                    quantity: qty
                                });
                                const localProd = currentProducts.find(mp => mp.id.toString() === id.toString());
                                productsWithQty.push({
                                    id,
                                    name: localProd ? localProd.name : `${getLanguage() === 'ar' ? 'منتج' : 'Product'} #${id}`,
                                    price: localProd ? localProd.price : 0,
                                    image: localProd ? localProd.image : '',
                                    quantity: qty
                                });
                            }
                        }
                    });

                    let isValid = true;
                    const isAr = getLanguage() === 'ar';

                    clearInvalid(nameIn);
                    clearInvalid(priceIn);
                    clearInvalid(descIn);
                    checkboxContainer.style.border = '1px solid var(--border-color)';

                    if (!name) {
                        ui.setInputInvalid(nameIn, isAr ? 'اسم العرض مطلوب' : 'Offer name is required');
                        isValid = false;
                    }

                    const price = parseFloat(priceVal);
                    if (!priceVal || isNaN(price) || price < 0) {
                        ui.setInputInvalid(priceIn, isAr ? 'السعر يجب أن يكون 0 أو أكثر' : 'Price must be 0 or more');
                        isValid = false;
                    }

                    if (!description) {
                        ui.setInputInvalid(descIn, isAr ? 'وصف العرض مطلوب' : 'Description is required');
                        isValid = false;
                    }

                    if (!uploadedPhotoKey) {
                        ui.showToast(isAr ? '⚠️ يرجى رفع/اختيار صورة رئيسية للعرض أولاً' : '⚠️ Please upload a featured image for the offer', 'warning');
                        isValid = false;
                    }

                    if (currentProducts.length === 0) {
                        ui.showToast(isAr ? '⚠️ لا توجد منتجات في المتجر، أضف منتجات أولاً من تبويب المخزن' : '⚠️ No products found. Add products from the Inventory tab first.', 'warning');
                        checkboxContainer.style.border = '2px solid var(--color-danger)';
                        isValid = false;
                    } else if (selectedProductIds.length === 0) {
                        ui.showToast(isAr ? '⚠️ يرجى تحديد منتج واحد على الأقل مشمول في العرض (ضع علامة صح ✅ على المنتج)' : '⚠️ Please select at least one product for this offer (check the box ✅)', 'warning');
                        checkboxContainer.style.border = '2px solid var(--color-danger)';
                        isValid = false;
                    }

                    if (!isValid) return;

                    const isEditable = editableInput.checked ? 1 : 0;

                    const tempOffer = {
                        id: 'temp-' + Date.now(), name, price, description,
                        featuredPhoto: uploadedPhotoKey,
                        active: activeInput.checked,
                        offerType: isEditable, type: 1,
                        numberOfClicks: 0, numberOfWatches: 0, numberOfBooking: 0,
                        products: productsWithQty
                    };
                    getOffers().push(tempOffer);
                    renderActiveTab();
                    ui.closeModal();

                    try {
                        const response = await apiFetch('/api/v1/offers', {
                            method: 'POST',
                            body: JSON.stringify({
                                name, price, description,
                                featuredPhoto: uploadedPhotoKey,
                                otherPhotos: [],
                                active: activeInput.checked,
                                productId: productObjectsList,
                                productIds: selectedProductIds,
                                type: 1,
                                offerType: isEditable
                            })
                        });
                        ui.showToast(getLanguage() === 'ar' ? 'تمت إضافة العرض بنجاح' : 'Offer created successfully', 'success');
                        const list = getOffers();
                        const idx = list.findIndex(o => o.id === tempOffer.id);
                        if (idx !== -1 && response.result?.id) list[idx].id = response.result.id;
                        await refreshOffers();
                        if (getActiveTab() === 'offers') renderActiveTab();
                    } catch (err) {
                        console.error('Failed to create offer:', err);
                        setOffers(getOffers().filter(o => o.id !== tempOffer.id));
                        renderActiveTab();
                        let msg = err.message || '';
                        if (msg.includes('Offer_ProductIds_MinOne')) {
                            msg = isAr ? 'يجب اختيار منتج واحد على الأقل للعرض' : 'Offer must contain at least 1 product';
                        }
                        ui.showToast((isAr ? '❌ فشل إضافة العرض: ' : '❌ Failed to add offer: ') + msg, 'error');
                    }
                }
            },
            { text: t('cancel'), type: 'secondary', onClick: ui.closeModal }
        ]);
    }

    async function handleDeleteOffer(offer) {
        if (confirm(getLanguage() === 'ar' ? `هل أنت متأكد من حذف العرض "${offer.name}"؟` : `Delete offer "${offer.name}"?`)) {
            const original = [...getOffers()];
            setOffers(getOffers().filter(o => o.id !== offer.id));
            renderActiveTab();
            try {
                await apiFetch(`/api/v1/offers/${offer.id}`, { method: 'DELETE' });
                ui.showToast(getLanguage() === 'ar' ? 'تم حذف العرض بنجاح' : 'Offer deleted successfully', 'success');
                await refreshOffers();
                if (getActiveTab() === 'offers') renderActiveTab();
            } catch (err) {
                console.error('Failed to delete offer:', err);
                ui.showToast((getLanguage() === 'ar' ? 'فشل حذف العرض: ' : 'Failed to delete offer: ') + err.message, 'error');
                setOffers(original);
                renderActiveTab();
            }
        }
    }

    return {
        refreshOffers,
        renderOffersTab,
        showAddOfferModal,
        showEditOfferModal,
        handleDeleteOffer
    };
}
