/**
 * Market Dashboard — Categories Module
 * Manages supermarket categories CRUD, search, and image upload.
 */

export function createCategoriesModule({
    apiFetch,
    uploadImage,
    getImageUrl,
    ui,
    getLanguage,
    t,
    getOwnerId,
    getCategories,
    setCategories,
    setCategoriesLoaded,
    getProducts,
    getActiveTab,
    renderActiveTab
}) {
    async function refreshCategories() {
        try {
            const ownerId = getOwnerId();
            const data = await apiFetch('/api/v1/categories', {
                method: 'PATCH',
                body: JSON.stringify({
                    pageNumber: 1, pageSize: 1000, enablePagination: false,
                    filters: { CreatorId: ownerId ? parseInt(ownerId) : 0 }
                })
            });
            if (data && data.result) {
                setCategories(
                    data.result
                        .filter(c => c.type === 1 || c.type === null || c.type === undefined || (ownerId && c.creatorId === parseInt(ownerId)))
                        .map(c => ({ id: c.id, name: c.name, englishName: c.englishName || '', description: c.description || '', photo: c.photo || '', type: c.type }))
                );
                setCategoriesLoaded(true);
            }
        } catch (e) { console.error('Failed to load categories:', e); }
    }

    function renderCategoriesTab(parent) {
        const isAr = getLanguage() === 'ar';
        const categories = getCategories();
        const marketProducts = getProducts();
        const wrapper = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 1.25rem; width: 100%;' });

        // Top Summary & Search Toolbar
        const toolbar = ui.createElement('div', [], { style: 'display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; background: var(--bg-surface-glass); border: 1px solid var(--border-color); border-radius: 16px; padding: 1rem 1.25rem; backdrop-filter: blur(12px);' });

        // Left side: stats summary chips
        const statsBox = ui.createElement('div', [], { style: 'display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap;' });

        const catChip = ui.createElement('div', [], { style: 'display: flex; align-items: center; gap: 0.4rem; background: rgba(46, 213, 115, 0.12); border: 1px solid rgba(46, 213, 115, 0.25); border-radius: 20px; padding: 0.35rem 0.85rem; font-size: 0.82rem; font-weight: 700; color: var(--mkt-color, #2ed573);' });
        catChip.textContent = `📂 ${categories.length} ${isAr ? 'قسم رئيسي' : 'Categories'}`;

        const prodCount = marketProducts.length;
        const prodChip = ui.createElement('div', [], { style: 'display: flex; align-items: center; gap: 0.4rem; background: rgba(255, 255, 255, 0.05); border: 1px solid var(--border-color); border-radius: 20px; padding: 0.35rem 0.85rem; font-size: 0.82rem; font-weight: 600; color: var(--text-secondary);' });
        prodChip.textContent = `📦 ${prodCount} ${isAr ? 'منتج موزع' : 'Products'}`;

        statsBox.appendChild(catChip);
        statsBox.appendChild(prodChip);
        toolbar.appendChild(statsBox);

        // Right side: Search + Add Button
        const actionsBox = ui.createElement('div', [], { style: 'display: flex; align-items: center; gap: 0.75rem; flex: 1; justify-content: flex-end; max-width: 500px;' });

        const searchIn = ui.createElement('input', ['search-input'], {
            type: 'text',
            placeholder: isAr ? '🔍 ابحث في الأقسام...' : '🔍 Search categories...',
            style: 'max-width: 260px; font-size: 0.85rem;'
        });

        const addCatBtn = ui.createElementWithText('button', isAr ? '➕ إضافة قسم جديد' : '➕ Add Category', ['btn', 'btn-success'], {
            style: 'white-space: nowrap; box-shadow: 0 4px 14px var(--mkt-glow, rgba(46, 213, 115, 0.3)); font-weight: 700;'
        });
        addCatBtn.addEventListener('click', showAddCategoryModal);

        actionsBox.appendChild(searchIn);
        actionsBox.appendChild(addCatBtn);
        toolbar.appendChild(actionsBox);
        wrapper.appendChild(toolbar);

        // Categories Grid
        const grid = ui.createElement('div', [], { style: 'display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 1.25rem; width: 100%;' });
        const catEmojis = ['🥛', '🍞', '🥫', '🥦', '🧃', '🧀', '🥩', '🍎', '🛒', '🌾', '🍫', '🧂'];

        function renderCards(list) {
            grid.replaceChildren();
            if (list.length === 0) {
                const emptyState = ui.createElement('div', ['glass-panel'], { style: 'text-align: center; padding: 3.5rem 1.5rem; width: 100%; grid-column: 1 / -1; border-radius: 16px;' });
                emptyState.appendChild(ui.createElementWithText('h3', isAr ? '📂 لا توجد أقسام مطابقة' : '📂 No Categories Found', [], { style: 'margin-bottom: 0.5rem; font-size: 1.25rem;' }));
                emptyState.appendChild(ui.createElementWithText('p', isAr ? 'أضف قسمًا جديدًا لتنظيم منتجات المعرض بشكل احترافي.' : 'Add a new category to organize your retail catalog.', ['text-secondary'], { style: 'font-size: 0.85rem;' }));
                grid.appendChild(emptyState);
                return;
            }

            list.forEach((cat, idx) => {
                const count = getProducts().filter(p => p.category === cat.name).length;
                const emoji = catEmojis[idx % catEmojis.length];

                const card = ui.createElement('div', ['category-card', 'market-theme']);

                // Photo / Gradient Header Wrap
                const photoWrap = ui.createElement('div', ['category-image-wrapper']);

                if (cat.photo) {
                    const img = ui.createElement('img', [], {
                        src: getImageUrl(cat.photo),
                        alt: cat.name
                    });
                    img.onerror = () => {
                        img.remove();
                        photoWrap.innerHTML = `<span style="font-size:3rem; filter: drop-shadow(0 4px 12px rgba(0,0,0,0.5));">${emoji}</span>`;
                    };
                    photoWrap.appendChild(img);
                } else {
                    photoWrap.style.background = 'linear-gradient(135deg, rgba(46, 213, 115, 0.15) 0%, rgba(18, 18, 38, 0.9) 100%)';
                    photoWrap.innerHTML = `<span style="font-size:3.2rem; filter: drop-shadow(0 4px 12px rgba(46, 213, 115, 0.3));">${emoji}</span>`;
                }

                // Floating count badge
                const badgeChip = ui.createElement('div', ['category-badge-chip']);
                badgeChip.textContent = `📦 ${count} ${isAr ? (count === 1 ? 'منتج' : 'منتجات') : (count === 1 ? 'product' : 'products')}`;
                photoWrap.appendChild(badgeChip);
                card.appendChild(photoWrap);

                // Card Body
                const body = ui.createElement('div', ['category-card-body']);
                body.appendChild(ui.createElementWithText('h4', cat.name, ['category-title']));
                body.appendChild(ui.createElementWithText('p', cat.description || (isAr ? 'قسم مخصص لإدارة المنتجات والمبيعات.' : 'Custom product catalog category.'), ['category-description']));

                // Actions Footer
                const actions = ui.createElement('div', ['category-card-actions']);
                const editBtn = ui.createElementWithText('button', isAr ? '✏️ تعديل القسم' : '✏️ Edit', ['btn', 'btn-secondary', 'btn-sm'], { style: 'flex: 1; justify-content: center; font-size: 0.8rem; font-weight: 600;' });
                editBtn.addEventListener('click', () => showEditCategoryModal(cat));

                const deleteBtn = ui.createElementWithText('button', '🗑️', ['btn', 'btn-danger', 'btn-sm'], { style: 'padding: 0.35rem 0.65rem; border-radius: 8px;' });
                deleteBtn.title = isAr ? 'حذف القسم' : 'Delete Category';
                deleteBtn.addEventListener('click', () => handleDeleteCategory(cat));

                actions.appendChild(editBtn);
                actions.appendChild(deleteBtn);
                body.appendChild(actions);
                card.appendChild(body);

                grid.appendChild(card);
            });
        }

        renderCards(categories);

        searchIn.addEventListener('input', (e) => {
            const query = e.target.value.toLowerCase().trim();
            const filtered = getCategories().filter(c => c.name.toLowerCase().includes(query) || (c.description && c.description.toLowerCase().includes(query)));
            renderCards(filtered);
        });

        wrapper.appendChild(grid);
        parent.appendChild(wrapper);
    }

    function showAddCategoryModal() {
        const form = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 1rem; min-width: 320px;' });
        const nameWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        nameWrap.appendChild(ui.createElementWithText('label', t('rest_cat_modal_name'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const nameIn = ui.createElement('input', ['search-input'], { type: 'text', placeholder: getLanguage() === 'ar' ? 'مثال: منتجات الألبان' : 'e.g. Dairy Products' });
        nameWrap.appendChild(nameIn);
        const engNameWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        engNameWrap.appendChild(ui.createElementWithText('label', getLanguage() === 'ar' ? 'الاسم بالإنجليزية (English Name)' : 'English Name', [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const engNameIn = ui.createElement('input', ['search-input'], { type: 'text', placeholder: 'e.g. Dairy Products' });
        engNameWrap.appendChild(engNameIn);
        const descWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        descWrap.appendChild(ui.createElementWithText('label', t('rest_cat_modal_desc'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const descIn = ui.createElement('input', ['search-input'], { type: 'text', placeholder: getLanguage() === 'ar' ? 'وصف القسم...' : 'Category description...' });
        descWrap.appendChild(descIn);

        // Photo/Image Row
        const photoLabel = ui.createElementWithText('label', getLanguage() === 'ar' ? 'صورة القسم:' : 'Category Image:', [], { style: 'font-weight: 600; font-size: 0.85rem;' });
        const imgRow = ui.createElement('div', [], { style: 'display: flex; gap: 1rem; align-items: center;' });
        const imgInput = ui.createElement('input', [], { type: 'file', accept: 'image/*', style: 'display: none;' });
        const uploadImgBtn = ui.createElementWithText('button', getLanguage() === 'ar' ? 'اختر صورة' : 'Choose Image', ['btn', 'btn-secondary', 'btn-sm']);
        uploadImgBtn.addEventListener('click', () => imgInput.click());
        const previewImg = ui.createElement('img', [], {
            src: '',
            style: 'width: 50px; height: 50px; border-radius: var(--radius-sm); border: 1px solid var(--border-color); object-fit: cover; display: none;'
        });
        let uploadedPhotoKey = '';

        imgInput.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (file) {
                previewImg.src = URL.createObjectURL(file);
                previewImg.style.display = 'block';
                uploadImgBtn.disabled = true;
                uploadImgBtn.textContent = getLanguage() === 'ar' ? 'جاري الرفع...' : 'Uploading...';
                try {
                    const result = await uploadImage(file);
                    if (result) {
                        uploadedPhotoKey = result;
                        previewImg.src = getImageUrl(uploadedPhotoKey);
                    }
                } catch (_) {
                    ui.showToast(getLanguage() === 'ar' ? 'فشل رفع الصورة' : 'Failed to upload image', 'error');
                } finally {
                    uploadImgBtn.disabled = false;
                    uploadImgBtn.textContent = getLanguage() === 'ar' ? 'اختر صورة' : 'Choose Image';
                }
            }
        });
        imgRow.appendChild(uploadImgBtn);
        imgRow.appendChild(imgInput);
        imgRow.appendChild(previewImg);

        form.appendChild(nameWrap);
        form.appendChild(engNameWrap);
        form.appendChild(descWrap);
        form.appendChild(photoLabel);
        form.appendChild(imgRow);
        const imgHint = ui.createElementWithText('span', getLanguage() === 'ar' ? 'الأبعاد الموصى بها: 400 × 400 بكسل (نسبة 1:1)' : 'Recommended dimensions: 400 × 400 px (1:1)', [], { style: 'font-size: 0.75rem; color: var(--text-muted); display: block; margin-top: 0.25rem;' });
        form.appendChild(imgHint);

        ui.showModal(t('rest_cat_modal_add_title'), form, [
            {
                text: t('rest_cat_modal_save'),
                type: 'success',
                closeOnClick: false,
                onClick: async () => {
                    const name = nameIn.value.trim();
                    if (!name) {
                        ui.setInputInvalid(nameIn, getLanguage() === 'ar' ? 'الاسم مطلوب' : 'Name is required');
                        return;
                    }
                    const description = descIn.value.trim();
                    const englishName = engNameIn.value.trim() || null;
                    const tempId = 'temp-' + Date.now();
                    const current = getCategories();
                    current.push({ id: tempId, name, englishName, description, photo: uploadedPhotoKey, type: 1 });
                    ui.closeModal();
                    renderActiveTab();
                    try {
                        const response = await apiFetch('/api/v1/categories', {
                            method: 'POST',
                            body: JSON.stringify({ name, englishName, description, photo: uploadedPhotoKey, type: 1 })
                        });
                        ui.showToast(getLanguage() === 'ar' ? 'تمت إضافة القسم بنجاح' : 'Category created successfully', 'success');
                        const list = getCategories();
                        const idx = list.findIndex(c => c.id === tempId);
                        if (idx !== -1 && response.result?.id) list[idx].id = response.result.id;
                        await refreshCategories();
                        if (getActiveTab() === 'categories') renderActiveTab();
                    } catch (err) {
                        console.error('Failed to create category:', err);
                        setCategories(getCategories().filter(c => c.id !== tempId));
                        renderActiveTab();
                        ui.showToast((getLanguage() === 'ar' ? 'فشل إضافة القسم: ' : 'Failed to create category: ') + err.message, 'error');
                    }
                }
            },
            { text: t('cancel'), type: 'secondary', onClick: ui.closeModal }
        ]);
    }

    function showEditCategoryModal(cat) {
        const form = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 1rem; min-width: 320px;' });
        const nameWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        nameWrap.appendChild(ui.createElementWithText('label', t('rest_cat_modal_name'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const nameIn = ui.createElement('input', ['search-input'], { type: 'text', value: cat.name });
        nameWrap.appendChild(nameIn);
        const engNameWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        engNameWrap.appendChild(ui.createElementWithText('label', getLanguage() === 'ar' ? 'الاسم بالإنجليزية (English Name)' : 'English Name', [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const engNameIn = ui.createElement('input', ['search-input'], { type: 'text', value: cat.englishName || '', placeholder: 'e.g. Dairy Products' });
        engNameWrap.appendChild(engNameIn);
        const descWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        descWrap.appendChild(ui.createElementWithText('label', t('rest_cat_modal_desc'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const descIn = ui.createElement('input', ['search-input'], { type: 'text', value: cat.description || '' });
        descWrap.appendChild(descIn);

        // Photo/Image Row
        const photoLabel = ui.createElementWithText('label', getLanguage() === 'ar' ? 'صورة القسم:' : 'Category Image:', [], { style: 'font-weight: 600; font-size: 0.85rem;' });
        const imgRow = ui.createElement('div', [], { style: 'display: flex; gap: 1rem; align-items: center;' });
        const imgInput = ui.createElement('input', [], { type: 'file', accept: 'image/*', style: 'display: none;' });
        const uploadImgBtn = ui.createElementWithText('button', getLanguage() === 'ar' ? 'اختر صورة' : 'Choose Image', ['btn', 'btn-secondary', 'btn-sm']);
        uploadImgBtn.addEventListener('click', () => imgInput.click());
        const previewImg = ui.createElement('img', [], {
            src: cat.photo ? getImageUrl(cat.photo) : '',
            style: 'width: 50px; height: 50px; border-radius: var(--radius-sm); border: 1px solid var(--border-color); object-fit: cover;'
        });
        if (!cat.photo) previewImg.style.display = 'none';
        let uploadedPhotoKey = cat.photo || '';

        imgInput.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (file) {
                previewImg.src = URL.createObjectURL(file);
                previewImg.style.display = 'block';
                uploadImgBtn.disabled = true;
                uploadImgBtn.textContent = getLanguage() === 'ar' ? 'جاري الرفع...' : 'Uploading...';
                try {
                    const result = await uploadImage(file);
                    if (result) {
                        uploadedPhotoKey = result;
                        previewImg.src = getImageUrl(uploadedPhotoKey);
                    }
                } catch (_) {
                    ui.showToast(getLanguage() === 'ar' ? 'فشل رفع الصورة' : 'Failed to upload image', 'error');
                } finally {
                    uploadImgBtn.disabled = false;
                    uploadImgBtn.textContent = getLanguage() === 'ar' ? 'اختر صورة' : 'Choose Image';
                }
            }
        });
        imgRow.appendChild(uploadImgBtn);
        imgRow.appendChild(imgInput);
        imgRow.appendChild(previewImg);

        form.appendChild(nameWrap);
        form.appendChild(engNameWrap);
        form.appendChild(descWrap);
        form.appendChild(photoLabel);
        form.appendChild(imgRow);
        const imgHint = ui.createElementWithText('span', getLanguage() === 'ar' ? 'الأبعاد الموصى بها: 400 × 400 بكسل (نسبة 1:1)' : 'Recommended dimensions: 400 × 400 px (1:1)', [], { style: 'font-size: 0.75rem; color: var(--text-muted); display: block; margin-top: 0.25rem;' });
        form.appendChild(imgHint);

        ui.showModal(t('rest_cat_modal_edit_title'), form, [
            {
                text: t('rest_cat_modal_save'),
                type: 'success',
                closeOnClick: false,
                onClick: async () => {
                    const name = nameIn.value.trim();
                    if (!name) {
                        ui.setInputInvalid(nameIn, getLanguage() === 'ar' ? 'الاسم مطلوب' : 'Name is required');
                        return;
                    }
                    const description = descIn.value.trim();
                    const englishName = engNameIn.value.trim() || null;
                    const oldName = cat.name;
                    const originalCats = [...getCategories()];
                    getProducts().forEach(p => { if (p.category === oldName) p.category = name; });
                    cat.name = name;
                    cat.englishName = englishName;
                    cat.description = description;
                    cat.photo = uploadedPhotoKey;
                    ui.closeModal();
                    renderActiveTab();
                    try {
                        await apiFetch('/api/v1/categories', { method: 'PUT', body: JSON.stringify({ id: cat.id, name, englishName, description, photo: uploadedPhotoKey, type: 1 }) });
                        ui.showToast(getLanguage() === 'ar' ? 'تم تحديث القسم بنجاح' : 'Category updated successfully', 'success');
                        await refreshCategories();
                        if (getActiveTab() === 'categories') renderActiveTab();
                    } catch (err) {
                        console.error('Failed to update category:', err);
                        setCategories(originalCats);
                        renderActiveTab();
                        ui.showToast((getLanguage() === 'ar' ? 'فشل تحديث القسم: ' : 'Failed to update category: ') + err.message, 'error');
                    }
                }
            },
            { text: t('cancel'), type: 'secondary', onClick: ui.closeModal }
        ]);
    }

    async function handleDeleteCategory(cat) {
        if (confirm(getLanguage() === 'ar' ? `هل أنت متأكد من حذف قسم "${cat.name}"؟` : `Delete category "${cat.name}"?`)) {
            const original = [...getCategories()];
            setCategories(getCategories().filter(c => c.id !== cat.id));
            renderActiveTab();
            try {
                await apiFetch(`/api/v1/categories/${cat.id}`, { method: 'DELETE' });
                ui.showToast(getLanguage() === 'ar' ? 'تم حذف القسم بنجاح' : 'Category deleted successfully', 'success');
                await refreshCategories();
                if (getActiveTab() === 'categories') renderActiveTab();
            } catch (err) {
                console.error('Failed to delete category:', err);
                setCategories(original);
                renderActiveTab();
                ui.showToast((getLanguage() === 'ar' ? 'فشل حذف القسم: ' : 'Failed to delete category: ') + err.message, 'error');
            }
        }
    }

    return {
        refreshCategories,
        renderCategoriesTab,
        showAddCategoryModal,
        showEditCategoryModal,
        handleDeleteCategory
    };
}
