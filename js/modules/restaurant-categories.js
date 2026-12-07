/**
 * Restaurant Dashboard — Categories Module
 * Manages restaurant menu categories CRUD and image upload.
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
    getMenu,
    setMenu,
    getActiveTab,
    renderActiveTab
}) {
    async function refreshCategories() {
        try {
            const ownerId = getOwnerId();
            const data = await apiFetch('/api/v1/categories', {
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
                setCategories(
                    data.result
                        .filter(c => c.type === 0)
                        .map(c => ({
                            id: c.id,
                            name: c.name,
                            englishName: c.englishName || '',
                            description: c.description || '',
                            photo: c.photo || '',
                            type: c.type
                        }))
                );
                setCategoriesLoaded(true);
            }
        } catch (e) {
            console.error('Failed to load categories:', e);
        }
    }

    function renderCategoriesTab(parent) {
        const categories = getCategories();
        const restaurantMenu = getMenu();
        const wrapper = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 1rem; width: 100%;' });

        // Top Bar with Add Category Button
        const topBar = ui.createElement('div', [], { style: 'display: flex; justify-content: flex-end;' });
        const addCatBtn = ui.createElementWithText('button', t('rest_cat_add_btn'), ['btn', 'btn-primary']);
        addCatBtn.addEventListener('click', () => showAddCategoryModal());
        topBar.appendChild(addCatBtn);
        wrapper.appendChild(topBar);

        // Card Grid Container
        const grid = ui.createElement('div', ['analytics-grid'], { style: 'margin-top: 1rem; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 1.5rem; width: 100%;' });

        if (categories.length === 0) {
            const emptyState = ui.createElement('div', ['glass-panel'], { style: 'text-align: center; padding: 3rem 1.5rem; width: 100%; grid-column: 1 / -1;' });
            emptyState.appendChild(ui.createElementWithText('h3', getLanguage() === 'ar' ? '📂 لا توجد أقسام' : '📂 No Categories', [], { style: 'margin-bottom: 0.5rem; font-size: 1.25rem;' }));
            emptyState.appendChild(ui.createElementWithText('p', getLanguage() === 'ar' ? 'أضف قسمًا جديدًا لتنظيم قائمة طعامك.' : 'Add a new category to organize your menu.', ['text-secondary'], { style: 'font-size: 0.85rem;' }));
            grid.appendChild(emptyState);
        } else {
            const catEmojis = ['🍔', '🍕', '🌮', '🍜', '🥗', '🍣', '🥩', '🍰', '🥤', '🍟', '🌯', '🥪'];

            categories.forEach((cat, idx) => {
                const count = restaurantMenu.filter(p => p.category === cat.name).length;
                const emoji = catEmojis[idx % catEmojis.length];

                const card = ui.createElement('div', ['summary-card'], { style: 'display: flex; flex-direction: column; justify-content: space-between; min-height: 200px; position: relative; overflow: hidden;' });

                // Decorative background accent
                const accent = ui.createElement('div', [], { style: 'position: absolute; top: -20px; right: -20px; width: 90px; height: 90px; border-radius: 50%; background: var(--rest-color, #e74c3c); opacity: 0.08; pointer-events: none;' });
                card.appendChild(accent);

                // Emoji or Photo Icon
                const iconWrap = ui.createElement('div', [], { style: 'margin-bottom: 0.5rem; line-height: 1;' });
                if (cat.photo) {
                    const img = ui.createElement('img', [], {
                        src: getImageUrl(cat.photo),
                        style: 'width: 50px; height: 50px; object-fit: cover; border-radius: 8px; border: 1px solid var(--border-color);'
                    });
                    iconWrap.appendChild(img);
                } else {
                    iconWrap.style.fontSize = '2rem';
                    iconWrap.textContent = emoji;
                }
                card.appendChild(iconWrap);

                // Category Name
                card.appendChild(ui.createElementWithText('strong', cat.name, [], { style: 'font-size: 1.1rem; font-weight: 700; color: var(--text-primary); margin-bottom: 0.25rem; display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;' }));

                // Description
                card.appendChild(ui.createElementWithText('p', cat.description || (getLanguage() === 'ar' ? 'بدون وصف' : 'No description'), ['text-secondary'], { style: 'font-size: 0.8rem; flex-grow: 1; margin: 0.25rem 0 0.75rem; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;' }));

                // Product count badge
                const countBadge = ui.createElement('div', [], { style: 'display: inline-flex; align-items: center; gap: 0.35rem; background: rgba(var(--rest-rgb, 231, 76, 60), 0.1); border: 1px solid rgba(var(--rest-rgb, 231, 76, 60), 0.2); border-radius: 20px; padding: 0.2rem 0.65rem; font-size: 0.78rem; font-weight: 600; color: var(--rest-color, #e74c3c); margin-bottom: 1rem; width: fit-content;' });
                countBadge.textContent = `🍽️ ${count} ${getLanguage() === 'ar' ? (count === 1 ? 'منتج' : 'منتجات') : (count === 1 ? 'item' : 'items')}`;
                card.appendChild(countBadge);

                // Footer Actions
                const footer = ui.createElement('div', [], { style: 'display: flex; gap: 0.5rem; border-top: 1px solid var(--border-color); padding-top: 0.75rem; margin-top: auto;' });

                const editBtn = ui.createElementWithText('button', getLanguage() === 'ar' ? '✏️ تعديل' : '✏️ Edit', ['btn', 'btn-secondary', 'btn-sm'], { style: 'flex: 1; justify-content: center;' });
                editBtn.addEventListener('click', () => showEditCategoryModal(cat));

                const deleteBtn = ui.createElementWithText('button', '🗑️', ['btn', 'btn-danger', 'btn-sm']);
                deleteBtn.addEventListener('click', () => handleDeleteCategory(cat));

                footer.appendChild(editBtn);
                footer.appendChild(deleteBtn);
                card.appendChild(footer);

                grid.appendChild(card);
            });
        }

        wrapper.appendChild(grid);
        parent.appendChild(wrapper);
    }

    function showAddCategoryModal() {
        const form = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 1rem; min-width: 320px;' });

        const nameWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        nameWrap.appendChild(ui.createElementWithText('label', t('rest_cat_modal_name'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const nameIn = ui.createElement('input', ['search-input'], { type: 'text', placeholder: getLanguage() === 'ar' ? 'مثال: وجبات رئيسية' : 'e.g. Main Dishes' });
        nameWrap.appendChild(nameIn);

        const engNameWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        engNameWrap.appendChild(ui.createElementWithText('label', getLanguage() === 'ar' ? 'الاسم بالإنجليزية (English Name)' : 'English Name', [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
        const engNameIn = ui.createElement('input', ['search-input'], { type: 'text', placeholder: 'e.g. Main Dishes' });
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
                    const newCat = {
                        id: tempId,
                        name,
                        englishName,
                        description,
                        photo: uploadedPhotoKey,
                        type: 0
                    };
                    getCategories().push(newCat);
                    ui.closeModal();
                    renderActiveTab();

                    try {
                        const response = await apiFetch('/api/v1/categories', {
                            method: 'POST',
                            body: JSON.stringify({
                                name,
                                englishName,
                                description,
                                photo: uploadedPhotoKey,
                                type: 0
                            })
                        });
                        ui.showToast(getLanguage() === 'ar' ? 'تمت إضافة القسم بنجاح' : 'Category created successfully', 'success');

                        const list = getCategories();
                        const idx = list.findIndex(c => c.id === tempId);
                        if (idx !== -1 && response.result?.id) {
                            list[idx].id = response.result.id;
                        }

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
            {
                text: t('cancel'),
                type: 'secondary',
                onClick: ui.closeModal
            }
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
        const engNameIn = ui.createElement('input', ['search-input'], { type: 'text', value: cat.englishName || '', placeholder: 'e.g. Main Dishes' });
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
                    getMenu().forEach(p => {
                        if (p.category === oldName) {
                            p.category = name;
                        }
                    });

                    cat.name = name;
                    cat.englishName = englishName;
                    cat.description = description;
                    cat.photo = uploadedPhotoKey;

                    ui.closeModal();
                    renderActiveTab();

                    try {
                        await apiFetch('/api/v1/categories', {
                            method: 'PUT',
                            body: JSON.stringify({
                                id: cat.id,
                                name,
                                englishName,
                                photo: uploadedPhotoKey,
                                description,
                                type: 0
                            })
                        });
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
            {
                text: t('cancel'),
                type: 'secondary',
                onClick: ui.closeModal
            }
        ]);
    }

    async function handleDeleteCategory(cat) {
        const confirmMsg = getLanguage() === 'ar'
            ? `هل أنت متأكد من حذف قسم "${cat.name}"؟ سيتم نقل المنتجات المرتبطة به ليكون بدون قسم.`
            : `Are you sure you want to delete category "${cat.name}"? Products inside will remain category-less.`;

        if (confirm(confirmMsg)) {
            const originalMenu = [...getMenu()];
            const originalCats = [...getCategories()];

            getMenu().forEach(p => {
                if (p.category === cat.name) {
                    p.category = 'Burgers';
                }
            });
            setCategories(getCategories().filter(c => c.id !== cat.id));
            renderActiveTab();

            try {
                await apiFetch(`/api/v1/categories/${cat.id}`, {
                    method: 'DELETE'
                });
                ui.showToast(getLanguage() === 'ar' ? 'تم حذف القسم بنجاح' : 'Category deleted successfully', 'success');
                await refreshCategories();
                if (getActiveTab() === 'categories') renderActiveTab();
            } catch (err) {
                console.error('Failed to delete category:', err);
                setMenu(originalMenu);
                setCategories(originalCats);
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
