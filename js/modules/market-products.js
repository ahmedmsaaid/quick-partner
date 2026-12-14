/**
 * Market Dashboard — Products & Inventory Module
 * Manages supermarket products catalog CRUD, search/category filtering, stock toggle, and discounts.
 */

export function createProductsModule({
    apiFetch,
    uploadImage,
    getImageUrl,
    parseProductDescription,
    ui,
    getLanguage,
    t,
    getOwnerId,
    getProducts,
    setProducts,
    setProductsLoaded,
    getCategories,
    getDiscounts,
    getActiveTab,
    renderActiveTab
}) {
    async function refreshProducts() {
        let myMarketId = getOwnerId();
        if (!myMarketId) {
            const userJson = localStorage.getItem('qs_vendor_user');
            if (userJson) {
                try { myMarketId = parseInt(JSON.parse(userJson).id, 10); } catch (_) { }
            }
        }
        const parsedOwnerId = parseInt(myMarketId, 10);
        if (!parsedOwnerId || Number.isNaN(parsedOwnerId)) return;
        try {
            const data = await apiFetch('/api/v1/products/paginate', {
                method: 'PATCH',
                body: JSON.stringify({
                    pageNumber: 1, pageSize: 1000, enablePagination: false,
                    filters: { creatorId: parsedOwnerId }
                })
            });
            if (data && Array.isArray(data.result)) {
                const categories = getCategories();
                setProducts(data.result.map(p => {
                    const parsed = parseProductDescription(p.description);
                    const matchedCat = categories.find(c => c.id === p.categoryId);
                    const categoryName = matchedCat ? matchedCat.name : (parsed.category || p.category || '');
                    return {
                        id: (p.id ?? '').toString(),
                        name: p.name || '',
                        price: Number(p.price || 0),
                        category: categoryName,
                        description: parsed.desc || '',
                        isOutOfStock: p.isAvailable === false,
                        image: p.photo || '',
                        rawProduct: p
                    };
                }));
                if (typeof setProductsLoaded === 'function') setProductsLoaded(true);
            }
        } catch (e) { console.error('Failed to load products:', e); }
    }

    function renderInventoryTab(parent) {
        const categories = getCategories();
        const toolbar = ui.createElement('div', ['filter-bar'], { style: 'margin-bottom: 1.5rem; display: flex; gap: 1rem; align-items: center; flex-wrap: wrap; width: 100%;' });

        const searchInput = ui.createElement('input', ['search-input'], {
            id: 'mkt-item-search',
            placeholder: t('mkt_inventory_search_placeholder'),
            type: 'text'
        });

        const catFilter = ui.createElement('select', ['select-input'], { id: 'mkt-cat-filter' });
        catFilter.appendChild(ui.createElementWithText('option', t('mkt_inventory_cat_all'), [], { value: 'all' }));
        if (categories.length === 0) {
            const nocat = ui.createElementWithText('option',
                getLanguage() === 'ar' ? '— أضف أقساماً من تبويب الأقسام أولاً —' : '— Add categories from the Categories tab first —',
                [], { value: '', disabled: 'disabled' });
            catFilter.appendChild(nocat);
        } else {
            categories.forEach(c => catFilter.appendChild(ui.createElementWithText('option', c.name, [], { value: c.name })));
        }

        const addBtn = ui.createElementWithText('button', t('mkt_inventory_btn_add'), ['btn', 'btn-success']);
        addBtn.addEventListener('click', showAddProductModal);

        toolbar.appendChild(searchInput);
        toolbar.appendChild(catFilter);
        toolbar.appendChild(addBtn);
        parent.appendChild(toolbar);

        const grid = ui.createElement('div', ['analytics-grid']);
        parent.appendChild(grid);

        const runFilter = () => {
            grid.replaceChildren();
            const query = searchInput.value.toLowerCase();
            const selectedCat = catFilter.value;
            const marketProducts = getProducts();

            const filtered = marketProducts.filter(item => {
                const name = (item && item.name) ? item.name.toString().toLowerCase() : '';
                const desc = (item && item.description) ? item.description.toString().toLowerCase() : '';
                const matchesQuery = name.includes(query) || desc.includes(query);
                const matchesCat = selectedCat === 'all' || item.category === selectedCat;
                return matchesQuery && matchesCat;
            });

            if (filtered.length === 0) {
                grid.appendChild(ui.createElementWithText('p', t('mkt_inventory_stock_empty'), [], {
                    style: 'text-align: center; padding: 2rem; color: var(--text-muted); grid-column: 1 / -1;'
                }));
                return;
            }

            filtered.forEach(item => {
                const isArLang = getLanguage() === 'ar';
                const rawQty = item.rawProduct?.quantity;
                const qty = (rawQty !== null && rawQty !== undefined && rawQty !== '') ? Number(rawQty) : null;
                const hasLimit = Boolean(item.rawProduct?.limit) || (qty !== null && qty < 999);
                const isOut = Boolean(item.isOutOfStock) || (hasLimit && qty !== null && qty <= 0);
                const isLowStock = !isOut && hasLimit && qty !== null && qty > 0 && qty <= 5;

                const cardStyle = [
                    isOut ? 'opacity: 0.65;' : '',
                    isLowStock ? 'border: 1.5px solid #f59e0b; box-shadow: 0 2px 10px rgba(245, 158, 11, 0.14);' : ''
                ].filter(Boolean).join(' ');
                const card = ui.createElement('div', ['summary-card'], { style: cardStyle });

                if (item.image) {
                    const img = ui.createElement('img', [], {
                        src: getImageUrl(item.image),
                        style: 'width: 100%; height: 100px; object-fit: cover; border-radius: 6px; margin-bottom: 1rem; border: 1px solid var(--border-color);'
                    });
                    card.appendChild(img);
                } else {
                    const imgMock = ui.createElement('div', [], {
                        style: 'height: 100px; background: linear-gradient(135deg, #2ed573, #1e90ff); border-radius: 6px; display: flex; align-items: center; justify-content: center; font-size: 2rem; margin-bottom: 1rem;'
                    });
                    imgMock.textContent = '';
                    card.appendChild(imgMock);
                }

                card.appendChild(ui.createElementWithText('strong', item.name, [], { style: 'font-size: 1.05rem; display: block; margin-bottom: 0.25rem;' }));
                const currencyLabel = isArLang ? 'ج.م' : 'EGP';
                card.appendChild(ui.createElementWithText('div', `${(parseFloat(item.price) || 0).toFixed(2)} ${currencyLabel}`, [], { style: 'font-weight: 800; color: var(--color-success); margin-bottom: 0.5rem;' }));

                if (item.category) {
                    card.appendChild(ui.createElementWithText('span', item.category, ['badge', 'badge-info'], { style: 'margin-bottom: 0.5rem;' }));
                }

                card.appendChild(ui.createElementWithText('p', item.description || '', ['text-muted'], { style: 'font-size: 0.8rem; margin-bottom: 0.75rem; line-height: 1.4;' }));

                const stockBadge = ui.createElement('div', [], { style: 'margin-bottom: 0.75rem;' });
                if (isOut) {
                    stockBadge.appendChild(ui.createElementWithText(
                        'span',
                        isArLang ? 'نفذ المخزون (0)' : 'Out of Stock (0)',
                        ['badge', 'badge-danger'],
                        { style: 'font-weight: 700; font-size: 0.75rem; padding: 0.25rem 0.6rem;' }
                    ));
                } else if (isLowStock) {
                    stockBadge.appendChild(ui.createElementWithText(
                        'span',
                        isArLang ? `مخزون قليل • متبقي ${qty}` : `Low Stock • ${qty} left`,
                        ['badge'],
                        { style: 'background: #fef3c7; color: #b45309; border: 1px solid #f59e0b; font-weight: 800; font-size: 0.75rem; padding: 0.25rem 0.65rem; border-radius: 999px;' }
                    ));
                } else if (hasLimit && qty !== null) {
                    stockBadge.appendChild(ui.createElementWithText(
                        'span',
                        isArLang ? `المخزون: ${qty}` : `Stock: ${qty}`,
                        ['badge', 'badge-success'],
                        { style: 'font-weight: 700; font-size: 0.75rem; padding: 0.2rem 0.55rem;' }
                    ));
                } else {
                    stockBadge.appendChild(ui.createElementWithText(
                        'span',
                        isArLang ? 'متوفر' : 'In Stock',
                        ['badge', 'badge-success'],
                        { style: 'font-weight: 700; font-size: 0.75rem; padding: 0.2rem 0.55rem;' }
                    ));
                }
                card.appendChild(stockBadge);

                const actions = ui.createElement('div', [], { style: 'display: flex; justify-content: space-between; align-items: center; border-top: 1px solid var(--border-color); padding-top: 0.75rem; margin-top: 0.75rem;' });

                const switchLabel = ui.createElement('label', ['switch-container']);
                const switchInput = ui.createElement('input', ['switch-input'], {
                    type: 'checkbox',
                    checked: !item.isOutOfStock ? 'checked' : ''
                });
                switchInput.addEventListener('change', async (e) => {
                    const isChecked = e.target.checked;
                    try {
                        const prevLimit = Boolean(item.rawProduct?.limit);
                        const prevQty = Number(item.rawProduct?.quantity);
                        const nextLimit = isChecked ? (prevLimit && prevQty > 0) : true;
                        const nextQty = isChecked ? (nextLimit ? prevQty : null) : 0;
                        const toggleRes = await apiFetch('/api/v1/products', {
                            method: 'PUT',
                            body: JSON.stringify({
                                id: parseInt(item.id, 10),
                                name: item.name,
                                englishName: item.rawProduct?.englishName || null,
                                photo: item.rawProduct?.photo ?? item.image ?? '',
                                description: item.description || '',
                                englishDescription: item.rawProduct?.englishDescription || null,
                                quantity: nextQty,
                                limit: nextLimit,
                                price: Number(item.price),
                                size: item.rawProduct?.size ?? null,
                                type: item.rawProduct?.type ?? 1,
                                categoryId: Number(item.rawProduct?.categoryId) || 0,
                                discountIds: Array.isArray(item.rawProduct?.discountIds) ? item.rawProduct.discountIds : []
                            })
                        });
                        if (toggleRes && toggleRes.success === false) {
                            throw new Error(toggleRes.message || (getLanguage() === 'ar' ? 'تعذر تحديث حالة التوفر' : 'Failed to update availability'));
                        }
                        item.isOutOfStock = !isChecked;
                        renderActiveTab();
                    } catch (err) {
                        console.error('Failed to toggle availability:', err);
                        ui.showToast(t('error_generic') + ': ' + err.message, 'error');
                        e.target.checked = !isChecked;
                    }
                });
                switchLabel.appendChild(switchInput);
                switchLabel.appendChild(ui.createElement('span', ['switch-slider']));
                switchLabel.appendChild(ui.createElementWithText('span', !item.isOutOfStock ? t('rest_menu_in_stock') : t('rest_menu_stock_out'), [], { style: 'font-size: 0.75rem;' }));

                const editBtn = ui.createElementWithText('button', t('rest_menu_btn_edit'), ['btn', 'btn-secondary', 'btn-sm']);
                editBtn.addEventListener('click', () => showEditProductModal(item));

                actions.appendChild(switchLabel);
                actions.appendChild(editBtn);
                card.appendChild(actions);
                grid.appendChild(card);
            });
        };

        searchInput.addEventListener('input', runFilter);
        catFilter.addEventListener('change', runFilter);
        runFilter();
    }

    function buildProductDiscountControl(currentDiscountIds, currentDiscountPct) {
        const isAr = getLanguage() === 'ar';
        const discounts = getDiscounts();
        const wrap = ui.createElement('div', [], {
            style: 'background: rgba(0,0,0,0.02); border: 1px solid var(--border-color); border-radius: var(--radius-sm); padding: 0.75rem; display: flex; flex-direction: column; gap: 0.5rem;'
        });

        const header = ui.createElementWithText('label', isAr ? 'الخصم / العرض (اختياري)' : 'Discount & Offer (Optional)', [], {
            style: 'font-weight: 600; font-size: 0.85rem; color: var(--text-primary);'
        });
        wrap.appendChild(header);

        const select = ui.createElement('select', ['select-input'], { style: 'width: 100%; font-size: 0.85rem;' });
        select.appendChild(ui.createElementWithText('option', isAr ? '-- بدون خصم --' : '-- No Discount --', [], { value: '' }));

        // Only percentage product discounts (type === 0) can be applied to products; exclude Free Delivery (type === 1)
        const productDiscounts = discounts.filter(d => Number(d.type ?? 0) !== 1);

        let activeId = '';
        if (currentDiscountIds && currentDiscountIds.length > 0) {
            activeId = currentDiscountIds[0].toString();
        } else if (currentDiscountPct && productDiscounts.length > 0) {
            const found = productDiscounts.find(d => Number(d.percentage) === Number(currentDiscountPct));
            if (found) activeId = found.id.toString();
        }

        productDiscounts.forEach(d => {
            const opt = ui.createElementWithText('option', `${d.name} (${d.percentage}%)`, [], { value: d.id.toString() });
            if (d.id.toString() === activeId) opt.selected = true;
            select.appendChild(opt);
        });
        wrap.appendChild(select);

        const previewEl = ui.createElement('div', [], {
            style: 'font-size: 0.8rem; color: var(--brand-teal); font-weight: 600; display: none; margin-top: 0.25rem;'
        });
        wrap.appendChild(previewEl);

        function updatePreview(price) {
            let pct = 0;
            if (select.value) {
                const found = getDiscounts().find(d => d.id.toString() === select.value);
                if (found) pct = found.percentage;
            }

            const basePrice = parseFloat(price) || 0;
            if (pct > 0 && basePrice > 0) {
                const finalPrice = (basePrice * (1 - pct / 100)).toFixed(2);
                previewEl.textContent = isAr
                    ? `السعر بعد الخصم: ${finalPrice} (${pct}% خصم)`
                    : `Price after discount: ${finalPrice} (${pct}% OFF)`;
                previewEl.style.display = 'block';
            } else {
                previewEl.style.display = 'none';
            }
        }

        async function resolveDiscountIds() {
            if (select.value) {
                return [parseInt(select.value)];
            }
            return [];
        }

        return {
            element: wrap,
            updatePreview,
            resolveDiscountIds
        };
    }

    function showAddProductModal() {
        const categories = getCategories();
        const form = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 1rem; min-width: 320px; max-width: 500px;' });

        const nameWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        nameWrap.appendChild(ui.createElementWithText('label', t('mkt_add_modal_name'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const nameIn = ui.createElement('input', ['search-input'], { type: 'text', placeholder: getLanguage() === 'ar' ? 'مثال: حليب طازج' : 'e.g. Fresh Milk' });
        nameWrap.appendChild(nameIn);

        const engNameWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        engNameWrap.appendChild(ui.createElementWithText('label', getLanguage() === 'ar' ? 'الاسم بالإنجليزية (English Name)' : 'English Name', [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const engNameIn = ui.createElement('input', ['search-input'], { type: 'text', placeholder: 'e.g. Fresh Milk' });
        engNameWrap.appendChild(engNameIn);

        const catWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        catWrap.appendChild(ui.createElementWithText('label', t('mkt_add_modal_category'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const catSel = ui.createElement('select', ['select-input']);
        if (categories.length === 0) {
            ['Dairy', 'Bakery', 'Canned', 'Produce', 'Beverages'].forEach(c => catSel.appendChild(ui.createElementWithText('option', c, [], { value: c })));
        } else {
            categories.forEach(c => catSel.appendChild(ui.createElementWithText('option', c.name, [], { value: c.name })));
        }
        catWrap.appendChild(catSel);

        const row1 = ui.createElement('div', [], { style: 'display: grid; grid-template-columns: 2fr 1fr; gap: 1rem;' });
        row1.appendChild(nameWrap);
        row1.appendChild(catWrap);

        const descWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        descWrap.appendChild(ui.createElementWithText('label', t('mkt_add_modal_desc'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const descIn = ui.createElement('textarea', ['search-input'], { style: 'min-height: 60px; font-family: inherit; resize: vertical;', placeholder: getLanguage() === 'ar' ? 'وصف المنتج...' : 'Product description...' });
        descWrap.appendChild(descIn);

        const engDescWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        engDescWrap.appendChild(ui.createElementWithText('label', getLanguage() === 'ar' ? 'الوصف بالإنجليزية (English Description)' : 'English Description', [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const engDescIn = ui.createElement('textarea', ['search-input'], { style: 'min-height: 60px; font-family: inherit; resize: vertical;', placeholder: 'Product description in English...' });
        engDescWrap.appendChild(engDescIn);

        const priceWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        priceWrap.appendChild(ui.createElementWithText('label', t('mkt_add_modal_price'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const priceIn = ui.createElement('input', ['search-input'], { type: 'number', step: '0.01', min: '0', value: '5.00' });
        priceWrap.appendChild(priceIn);

        const qtyWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        qtyWrap.appendChild(ui.createElementWithText('label', t('rest_add_modal_quantity'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const qtyIn = ui.createElement('input', ['search-input'], { type: 'number', min: '0', step: '1', value: '50' });
        qtyWrap.appendChild(qtyIn);

        const row2 = ui.createElement('div', [], { style: 'display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;' });
        row2.appendChild(priceWrap);
        row2.appendChild(qtyWrap);

        const discountCtrl = buildProductDiscountControl([], 0);
        priceIn.addEventListener('input', () => discountCtrl.updatePreview(priceIn.value));
        discountCtrl.element.addEventListener('change', () => discountCtrl.updatePreview(priceIn.value));
        discountCtrl.element.addEventListener('input', () => discountCtrl.updatePreview(priceIn.value));

        const imgWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        imgWrap.appendChild(ui.createElementWithText('label', t('mkt_add_modal_image'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const imgRow = ui.createElement('div', [], { style: 'display: flex; gap: 1rem; align-items: center;' });
        const imgInput = ui.createElement('input', [], { type: 'file', accept: 'image/*', style: 'display: none;' });
        const uploadImgBtn = ui.createElementWithText('button', getLanguage() === 'ar' ? 'اختر صورة' : 'Choose Image', ['btn', 'btn-secondary']);
        uploadImgBtn.addEventListener('click', () => imgInput.click());
        const previewImg = ui.createElement('img', [], {
            style: 'width: 50px; height: 50px; border-radius: var(--radius-sm); border: 1px solid var(--border-color); object-fit: cover; display: none;'
        });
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

        const availLabel = ui.createElement('label', ['switch-container'], { style: 'margin-top: 0.5rem;' });
        const availInput = ui.createElement('input', ['switch-input'], { type: 'checkbox', checked: 'true' });
        const availSlider = ui.createElement('div', ['switch-slider']);
        availLabel.appendChild(availInput);
        availLabel.appendChild(availSlider);
        availLabel.appendChild(ui.createElementWithText('span', t('rest_add_modal_available'), [], { style: 'font-size: 0.85rem;' }));
        availInput.addEventListener('change', (e) => {
            qtyIn.disabled = !e.target.checked;
            if (!e.target.checked) qtyIn.value = '0';
            else if (qtyIn.value === '0') qtyIn.value = '50';
        });

        form.appendChild(row1);
        form.appendChild(engNameWrap);
        form.appendChild(descWrap);
        form.appendChild(engDescWrap);
        form.appendChild(row2);
        form.appendChild(discountCtrl.element);
        form.appendChild(imgWrap);
        form.appendChild(availLabel);

        ui.showModal(t('mkt_add_modal_title'), form, [
            {
                text: t('mkt_add_modal_save_btn'),
                type: 'success',
                closeOnClick: false,
                onClick: async () => {
                    const name = nameIn.value.trim();
                    const englishName = engNameIn.value.trim() || null;
                    const priceVal = priceIn.value.trim();
                    const qtyVal = qtyIn.value.trim();
                    const description = descIn.value.trim();
                    const englishDescription = engDescIn.value.trim() || null;

                    let isValid = true;
                    if (!name) {
                        ui.setInputInvalid(nameIn, getLanguage() === 'ar' ? 'الاسم مطلوب' : 'Name is required');
                        isValid = false;
                    }
                    if (!priceVal || parseFloat(priceVal) <= 0) {
                        ui.setInputInvalid(priceIn, getLanguage() === 'ar' ? 'السعر يجب أن يكون أكبر من 0' : 'Price must be greater than 0');
                        isValid = false;
                    }
                    if (!description) {
                        ui.setInputInvalid(descIn, getLanguage() === 'ar' ? 'الوصف مطلوب' : 'Description is required');
                        isValid = false;
                    }
                    const hasLimit = !availInput.checked || qtyVal !== '';
                    if (availInput.checked && qtyVal !== '' && (Number.isNaN(parseInt(qtyVal, 10)) || parseInt(qtyVal, 10) < 0)) {
                        ui.setInputInvalid(qtyIn, getLanguage() === 'ar' ? 'الكمية يجب أن تكون 0 أو أكثر' : 'Quantity must be 0 or more');
                        isValid = false;
                    }

                    if (!isValid) return;

                    const price = parseFloat(priceVal);
                    const quantity = !availInput.checked ? 0 : (qtyVal !== '' ? parseInt(qtyVal, 10) : null);
                    const selectedCatName = catSel.value;
                    const matchedCat = getCategories().find(c => c.name === selectedCatName);
                    const categoryId = matchedCat ? matchedCat.id : 0;
                    const resolvedDiscountIds = await discountCtrl.resolveDiscountIds();
                    const myMarketId = getOwnerId();

                    const tempItem = {
                        id: 'temp-' + Date.now(), name, price, category: selectedCatName,
                        description, isOutOfStock: !availInput.checked || (hasLimit && quantity === 0),
                        image: uploadedPhotoKey, rawProduct: { quantity, limit: hasLimit, discountIds: resolvedDiscountIds }
                    };
                    getProducts().push(tempItem);
                    renderActiveTab();
                    ui.closeModal();

                    try {
                        const createRes = await apiFetch('/api/v1/products', {
                            method: 'POST',
                            body: JSON.stringify({
                                id: 0, name, englishName, photo: uploadedPhotoKey, description, englishDescription,
                                quantity, limit: hasLimit, price, size: null, type: 1,
                                categoryId, creatorId: myMarketId || 0,
                                discountIds: resolvedDiscountIds
                            })
                        });
                        if (createRes && createRes.success === false) {
                            throw new Error(createRes.message || (getLanguage() === 'ar' ? 'رفض الخادم إضافة المنتج' : 'Server rejected product creation'));
                        }
                        ui.showToast(getLanguage() === 'ar' ? 'تمت إضافة المنتج بنجاح' : 'Product added successfully', 'success');
                        await refreshProducts();
                        if (getActiveTab() === 'inventory') renderActiveTab();
                    } catch (err) {
                        console.error('Failed to create product:', err);
                        setProducts(getProducts().filter(p => p.id !== tempItem.id));
                        renderActiveTab();
                        ui.showToast((getLanguage() === 'ar' ? 'فشل إضافة المنتج: ' : 'Failed to add product: ') + err.message, 'error');
                    }
                }
            },
            { text: t('cancel'), type: 'secondary', onClick: ui.closeModal }
        ]);
    }

    function showEditProductModal(item) {
        const categories = getCategories();
        const modalBody = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.75rem;' });

        modalBody.appendChild(ui.createElementWithText('label', t('mkt_add_modal_name'), [], { style: 'font-size: 0.85rem;' }));
        const nameIn = ui.createElement('input', ['search-input'], { value: item.name, type: 'text', style: 'width: 100%' });
        modalBody.appendChild(nameIn);

        modalBody.appendChild(ui.createElementWithText('label', getLanguage() === 'ar' ? 'الاسم بالإنجليزية (English Name)' : 'English Name', [], { style: 'font-size: 0.85rem;' }));
        const engNameIn = ui.createElement('input', ['search-input'], { value: item.rawProduct?.englishName || '', type: 'text', placeholder: 'e.g. Fresh Milk', style: 'width: 100%' });
        modalBody.appendChild(engNameIn);

        modalBody.appendChild(ui.createElementWithText('label', t('mkt_add_modal_price'), [], { style: 'font-size: 0.85rem;' }));
        const priceIn = ui.createElement('input', ['search-input'], { value: item.price, type: 'number', style: 'width: 100%' });
        modalBody.appendChild(priceIn);

        modalBody.appendChild(ui.createElementWithText('label', t('mkt_add_modal_desc'), [], { style: 'font-size: 0.85rem;' }));
        const descIn = ui.createElement('input', ['search-input'], { value: item.description || '', type: 'text', style: 'width: 100%' });
        modalBody.appendChild(descIn);

        modalBody.appendChild(ui.createElementWithText('label', getLanguage() === 'ar' ? 'الوصف بالإنجليزية (English Description)' : 'English Description', [], { style: 'font-size: 0.85rem;' }));
        const engDescIn = ui.createElement('input', ['search-input'], { value: item.rawProduct?.englishDescription || '', type: 'text', placeholder: 'Product description in English...', style: 'width: 100%' });
        modalBody.appendChild(engDescIn);

        const rawQty = item.rawProduct?.quantity;
        const initialHasLimit = Boolean(item.rawProduct?.limit) || (rawQty !== null && rawQty !== undefined && Number(rawQty) < 999);
        const currentQty = initialHasLimit && rawQty !== null && rawQty !== undefined ? rawQty : '';

        const limitLabel = ui.createElement('label', ['switch-container'], { style: 'margin-top: 0.25rem;' });
        const limitInput = ui.createElement('input', ['switch-input'], { type: 'checkbox' });
        limitInput.checked = initialHasLimit;
        limitLabel.appendChild(limitInput);
        limitLabel.appendChild(ui.createElement('div', ['switch-slider']));
        limitLabel.appendChild(ui.createElementWithText('span', getLanguage() === 'ar' ? 'تحديد كمية محدودة (Limit)' : 'Limited Quantity', [], { style: 'font-size: 0.85rem; font-weight: 600;' }));
        modalBody.appendChild(limitLabel);

        modalBody.appendChild(ui.createElementWithText('label', t('rest_add_modal_quantity'), [], { style: 'font-size: 0.85rem;' }));
        const qtyIn = ui.createElement('input', ['search-input'], {
            value: currentQty,
            type: 'number',
            style: 'width: 100%',
            min: '0',
            step: '1',
            placeholder: getLanguage() === 'ar' ? 'غير محدود (اتركه فارغاً)' : 'Unlimited (leave empty)'
        });
        qtyIn.addEventListener('input', () => {
            limitInput.checked = qtyIn.value.trim() !== '';
        });
        limitInput.addEventListener('change', () => {
            if (!limitInput.checked) {
                qtyIn.value = '';
            } else if (qtyIn.value.trim() === '') {
                qtyIn.focus();
            }
        });
        modalBody.appendChild(qtyIn);

        const currentDiscountIds = item.rawProduct ? item.rawProduct.discountIds : [];
        const currentDiscountPct = item.rawProduct ? item.rawProduct.discountPercentage : 0;
        const discountCtrl = buildProductDiscountControl(currentDiscountIds, currentDiscountPct);
        modalBody.appendChild(discountCtrl.element);

        priceIn.addEventListener('input', () => discountCtrl.updatePreview(priceIn.value));
        discountCtrl.element.addEventListener('change', () => discountCtrl.updatePreview(priceIn.value));
        discountCtrl.element.addEventListener('input', () => discountCtrl.updatePreview(priceIn.value));
        discountCtrl.updatePreview(priceIn.value);

        modalBody.appendChild(ui.createElementWithText('label', t('mkt_add_modal_category'), [], { style: 'font-size: 0.85rem;' }));
        const catSel = ui.createElement('select', ['select-input'], { style: 'width: 100%' });
        const rawCatId = Number(item.rawProduct?.categoryId) || 0;
        let hasCurrentCatOption = false;
        if (categories.length === 0) {
            if (rawCatId > 0) {
                catSel.appendChild(ui.createElementWithText('option', item.category || `#${rawCatId}`, [], { value: String(rawCatId) }));
                hasCurrentCatOption = true;
            }
        } else {
            categories.forEach(c => {
                if (rawCatId > 0 && Number(c.id) === rawCatId) hasCurrentCatOption = true;
                catSel.appendChild(ui.createElementWithText('option', c.name, [], { value: String(c.id) }));
            });
            if (rawCatId > 0 && !hasCurrentCatOption) {
                catSel.appendChild(ui.createElementWithText('option', item.category || `#${rawCatId}`, [], { value: String(rawCatId) }));
                hasCurrentCatOption = true;
            }
        }
        if (hasCurrentCatOption && rawCatId > 0) {
            catSel.value = String(rawCatId);
        } else {
            const matchedByName = categories.find(c => c.name === item.category);
            if (matchedByName) catSel.value = String(matchedByName.id);
        }
        modalBody.appendChild(catSel);

        modalBody.appendChild(ui.createElementWithText('label', t('mkt_add_modal_image'), [], { style: 'font-size: 0.85rem;' }));
        const imgRow = ui.createElement('div', [], { style: 'display: flex; gap: 1rem; align-items: center;' });
        const imgInput = ui.createElement('input', [], { type: 'file', accept: 'image/*', style: 'display: none;' });
        const uploadImgBtn = ui.createElementWithText('button', getLanguage() === 'ar' ? 'اختر صورة' : 'Choose Image', ['btn', 'btn-secondary']);
        uploadImgBtn.addEventListener('click', () => imgInput.click());
        const previewImg = ui.createElement('img', [], {
            src: getImageUrl(item.image || ''),
            style: 'width: 50px; height: 50px; border-radius: var(--radius-sm); border: 1px solid var(--border-color); object-fit: cover;'
        });
        if (!item.image) previewImg.style.display = 'none';
        let uploadedPhotoKey = item.image || '';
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
        modalBody.appendChild(imgRow);
        const imgHint = ui.createElementWithText('span', getLanguage() === 'ar' ? 'الأبعاد الموصى بها: 600 × 600 بكسل (نسبة 1:1)' : 'Recommended dimensions: 600 × 600 px (1:1)', [], { style: 'font-size: 0.75rem; color: var(--text-muted); display: block; margin-top: 0.25rem;' });
        modalBody.appendChild(imgHint);

        ui.showModal(t('rest_menu_modal_title'), modalBody, [
            {
                text: t('rest_menu_modal_save_btn'),
                type: 'success',
                closeOnClick: false,
                onClick: async () => {
                    const newName = nameIn.value.trim();
                    const newEnglishName = engNameIn.value.trim() || null;
                    const priceVal = priceIn.value.trim();
                    const qtyVal = qtyIn.value.trim();
                    const newDescText = descIn.value.trim();
                    const newEnglishDesc = engDescIn.value.trim() || null;

                    [nameIn, priceIn, descIn, qtyIn].forEach(el => {
                        if (typeof ui.clearInputInvalid === 'function') {
                            ui.clearInputInvalid(el);
                        } else {
                            el.classList.remove('input-invalid');
                        }
                    });
                    modalBody.querySelectorAll('.validation-error-msg').forEach(el => el.remove());

                    let isValid = true;
                    if (!newName) {
                        ui.setInputInvalid(nameIn, getLanguage() === 'ar' ? 'الاسم مطلوب' : 'Name is required');
                        isValid = false;
                    }
                    if (!priceVal || Number.isNaN(parseFloat(priceVal)) || parseFloat(priceVal) <= 0) {
                        ui.setInputInvalid(priceIn, getLanguage() === 'ar' ? 'السعر يجب أن يكون أكبر من 0' : 'Price must be greater than 0');
                        isValid = false;
                    }
                    const hasLimit = limitInput.checked || qtyVal !== '';
                    if (hasLimit && (qtyVal === '' || Number.isNaN(parseInt(qtyVal, 10)) || parseInt(qtyVal, 10) < 0)) {
                        ui.setInputInvalid(qtyIn, getLanguage() === 'ar' ? 'الكمية يجب أن تكون 0 أو أكثر' : 'Quantity must be 0 or more');
                        isValid = false;
                    }

                    if (!isValid) return;

                    const newPrice = parseFloat(priceVal);
                    const quantity = hasLimit ? parseInt(qtyVal, 10) : null;
                    const selectedCatId = parseInt(catSel.value, 10);
                    const matchedCat = getCategories().find(c => Number(c.id) === selectedCatId);
                    const categoryId = (!Number.isNaN(selectedCatId) && selectedCatId > 0)
                        ? selectedCatId
                        : (Number(item.rawProduct?.categoryId) || 0);
                    const selectedCatName = matchedCat ? matchedCat.name : (item.category || '');
                    const resolvedDiscountIds = await discountCtrl.resolveDiscountIds();

                    const originalProducts = [...getProducts()];
                    const current = getProducts();
                    const index = current.findIndex(p => p.id === item.id);
                    if (index !== -1) {
                        current[index] = { ...current[index], name: newName, price: newPrice, category: selectedCatName, description: newDescText, image: uploadedPhotoKey, isOutOfStock: hasLimit && quantity === 0, rawProduct: { ...current[index].rawProduct, name: newName, englishName: newEnglishName, description: newDescText, englishDescription: newEnglishDesc, photo: uploadedPhotoKey, price: newPrice, categoryId, quantity, limit: hasLimit, discountIds: resolvedDiscountIds } };
                        renderActiveTab();
                    }
                    ui.closeModal();

                    try {
                        const updateRes = await apiFetch('/api/v1/products', {
                            method: 'PUT',
                            body: JSON.stringify({
                                id: parseInt(item.id, 10), name: newName, englishName: newEnglishName, photo: uploadedPhotoKey,
                                description: newDescText, englishDescription: newEnglishDesc, quantity,
                                limit: hasLimit, price: newPrice,
                                size: item.rawProduct?.size ?? null, type: item.rawProduct?.type ?? 1, categoryId,
                                discountIds: resolvedDiscountIds
                            })
                        });
                        if (updateRes && updateRes.success === false) {
                            throw new Error(updateRes.message || (getLanguage() === 'ar' ? 'رفض الخادم تحديث المنتج' : 'Server rejected product update'));
                        }
                        ui.showToast(getLanguage() === 'ar' ? 'تم تحديث المنتج بنجاح' : 'Product updated successfully', 'success');
                        await refreshProducts();
                        if (getActiveTab() === 'inventory') renderActiveTab();
                    } catch (err) {
                        console.error('Failed to update product:', err);
                        setProducts(originalProducts);
                        renderActiveTab();
                        ui.showToast((getLanguage() === 'ar' ? 'فشل تحديث المنتج: ' : 'Failed to update product: ') + err.message, 'error');
                    }
                }
            },
            {
                text: getLanguage() === 'ar' ? 'حذف المنتج' : 'Delete Product',
                type: 'danger',
                onClick: async () => {
                    if (confirm(getLanguage() === 'ar' ? 'هل أنت متأكد من حذف هذا المنتج؟' : 'Are you sure you want to delete this product?')) {
                        const originalProducts = [...getProducts()];
                        setProducts(getProducts().filter(p => p.id !== item.id));
                        renderActiveTab();
                        ui.closeModal();
                        try {
                            await apiFetch(`/api/v1/products/${item.id}`, { method: 'DELETE' });
                            ui.showToast(getLanguage() === 'ar' ? 'تم حذف المنتج بنجاح' : 'Product deleted successfully', 'success');
                            await refreshProducts();
                            if (getActiveTab() === 'inventory') renderActiveTab();
                        } catch (err) {
                            console.error('Failed to delete product:', err);
                            setProducts(originalProducts);
                            renderActiveTab();
                            ui.showToast((getLanguage() === 'ar' ? 'فشل حذف المنتج: ' : 'Failed to delete product: ') + err.message, 'error');
                        }
                    }
                }
            },
            { text: t('cancel'), type: 'secondary', onClick: ui.closeModal }
        ]);
    }

    return {
        refreshProducts,
        renderInventoryTab,
        showAddProductModal,
        buildProductDiscountControl,
        showEditProductModal
    };
}
