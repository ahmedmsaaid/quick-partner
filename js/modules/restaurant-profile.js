/**
 * Restaurant Dashboard — Profile & Working Hours Module
 * Manages busy status toggle, working hours summary, restaurant cover/avatar, name, description, and main category.
 */

export function createProfileModule({
    apiFetch,
    uploadImage,
    getImageUrl,
    ui,
    getLanguage,
    t,
    parseUserDescription,
    toggleBusyStatus,
    updateHeaderVendorName,
    getSchedules,
    refreshSchedules,
    deleteScheduleApi,
    formatScheduleTime,
    showScheduleModal,
    getDayName
}) {
    function renderProfileTab(parent) {
        parent.replaceChildren();

        const isAr = getLanguage() === 'ar';
        const getUserSettings = () => {
            const userJson = localStorage.getItem('qs_vendor_user');
            const u = JSON.parse(userJson || '{}');
            return { user: u, settings: parseUserDescription(u.description) };
        };
        const { user } = getUserSettings();

        const wrapper = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 1.5rem; max-width: 820px; width: 100%; margin: 0 auto;' });

        // ── SECTION 1: Operational & Busy Status Controls ──
        const statusPanel = ui.createElement('div', ['glass-panel'], { style: 'padding: 1.5rem;' });
        statusPanel.appendChild(ui.createElementWithText('h3', isAr ? 'حالة التشغيل والتواجد المباشر' : 'Live Operational & Busy Status', [], { style: 'font-size: 1.1rem; font-weight: 700; margin-bottom: 1.25rem; padding-bottom: 0.75rem; border-bottom: 1px solid var(--border-color);' }));

        const statusGrid = ui.createElement('div', [], { style: 'display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 1rem;' });

        const isBusyNow = !!(user.busy === true || user.busy === 1);
        const busyBox = ui.createElement('div', [], { style: 'padding: 1.1rem 1.25rem; background: rgba(245, 158, 11, 0.08); border: 1px solid rgba(245, 158, 11, 0.25); border-radius: 8px; display: flex; flex-direction: column; justify-content: space-between; gap: 0.75rem;' });

        const busyHeader = ui.createElement('div', []);
        busyHeader.appendChild(ui.createElementWithText('strong', isAr ? 'حالة الانشغال (زرار المشغول)' : 'Busy Status Toggle', [], { style: 'display: block; font-size: 0.95rem; color: #d97706; margin-bottom: 0.25rem;' }));
        busyHeader.appendChild(ui.createElementWithText('span', isAr ? 'تفعيل وضع "مشغول"ينبه العملاء في تطبيق الهاتف بوجود ضغط طلبات.' : 'Marking as busy informs app customers of high order volume.', ['text-secondary'], { style: 'font-size: 0.8rem;' }));
        busyBox.appendChild(busyHeader);

        const bSwLabel = ui.createElement('label', ['switch-container'], { style: 'display: inline-flex; align-items: center; gap: 0.75rem; cursor: pointer;' });
        const bSwInput = ui.createElement('input', ['switch-input'], {
            type: 'checkbox',
            checked: isBusyNow ? 'checked' : ''
        });
        const busyStatusText = ui.createElementWithText('span', isBusyNow ? (isAr ? 'مشغول (Busy)' : 'Busy') : (isAr ? 'متاح (Available)' : 'Available'), [], { style: 'font-weight: 700; font-size: 0.9rem;' });

        bSwInput.addEventListener('change', async (e) => {
            bSwInput.disabled = true;
            try {
                await toggleBusyStatus();
                const updatedUser = JSON.parse(localStorage.getItem('qs_vendor_user') || '{}');
                const nowBusy = !!(updatedUser.busy === true || updatedUser.busy === 1);
                busyStatusText.textContent = nowBusy ? (isAr ? 'مشغول (Busy)' : 'Busy') : (isAr ? 'متاح (Available)' : 'Available');
                ui.showToast(nowBusy ? (isAr ? 'تم تغيير الحالة إلى مشغول ' : 'Status set to Busy') : (isAr ? 'تم إيقاف وضع المشغول ' : 'Status set to Available'), 'success');
            } catch (err) {
                console.error('Failed to toggle busy status:', err);
                ui.showToast((isAr ? 'خطأ في تغيير حالة الانشغال' : 'Error toggling busy status') + ': ' + err.message, 'error');
                e.target.checked = !e.target.checked;
            } finally {
                bSwInput.disabled = false;
            }
        });

        const bSlider = ui.createElement('span', ['switch-slider']);
        bSwLabel.appendChild(bSwInput);
        bSwLabel.appendChild(bSlider);
        bSwLabel.appendChild(busyStatusText);
        busyBox.appendChild(bSwLabel);
        statusGrid.appendChild(busyBox);

        statusPanel.appendChild(statusGrid);
        wrapper.appendChild(statusPanel);

        // ── SECTION 2: Official Working Hours Schedule ──
        const schedPanel = ui.createElement('div', ['glass-panel'], { style: 'padding: 1.5rem;' });

        const schedHeader = ui.createElement('div', [], { style: 'display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 1rem; margin-bottom: 1.25rem; padding-bottom: 0.75rem; border-bottom: 1px solid var(--border-color);' });

        const schedTitleBox = ui.createElement('div', []);
        schedTitleBox.appendChild(ui.createElementWithText('h3', isAr ? 'مواعيد وأوقات العمل الرسمية' : 'Official Working Hours Schedule', [], { style: 'margin: 0 0 0.25rem 0; font-size: 1.1rem; font-weight: 700;' }));
        schedTitleBox.appendChild(ui.createElementWithText('p', isAr ? 'تحديد ساعات العمل الرسمية وأيام الدوام الأسبوعية للمطعم' : 'Define official operating hours and weekly working days', ['text-secondary'], { style: 'margin: 0; font-size: 0.82rem;' }));
        schedHeader.appendChild(schedTitleBox);

        const addSchedBtn = ui.createElementWithText('button', t('sched_add_btn'), ['btn', 'btn-primary'], { style: 'display: inline-flex; align-items: center; gap: 0.5rem; font-weight: 600; padding: 0.5rem 1rem; font-size: 0.85rem;' });
        addSchedBtn.addEventListener('click', () => showScheduleModal(null, () => renderProfileTab(parent)));
        schedHeader.appendChild(addSchedBtn);

        schedPanel.appendChild(schedHeader);

        const gridContainer = ui.createElement('div', [], { style: 'display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1rem; width: 100%;' });

        const renderGridContent = () => {
            gridContainer.replaceChildren();
            const schedules = getSchedules();

            if (schedules.length === 0) {
                const emptyCard = ui.createElement('div', [], { style: 'grid-column: 1 / -1; text-align: center; padding: 2.5rem 1rem; background: rgba(255,255,255,0.03); border: 1px dashed var(--border-color); border-radius: 8px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.75rem;' });
                emptyCard.appendChild(ui.createElementWithText('div', '', [], { style: 'font-size: 2.5rem;' }));
                emptyCard.appendChild(ui.createElementWithText('h4', t('sched_empty_title'), [], { style: 'margin: 0; font-size: 1.05rem; font-weight: 700;' }));
                emptyCard.appendChild(ui.createElementWithText('p', t('sched_empty_sub'), ['text-secondary'], { style: 'margin: 0; max-width: 400px; font-size: 0.82rem;' }));

                const createBtn = ui.createElementWithText('button', t('sched_add_btn'), ['btn', 'btn-primary'], { style: 'margin-top: 0.25rem;' });
                createBtn.addEventListener('click', () => showScheduleModal(null, () => renderProfileTab(parent)));
                emptyCard.appendChild(createBtn);

                gridContainer.appendChild(emptyCard);
                return;
            }

            schedules.forEach((item) => {
                const card = ui.createElement('div', [], { style: 'padding: 1.1rem; background: rgba(255,255,255,0.04); border: 1px solid var(--border-color); border-radius: 8px; display: flex; flex-direction: column; gap: 0.85rem; position: relative; border-top: 4px solid ' + (item.type === 1 ? '#2ed573' : '#ff4757') + ';' });

                const cardHeader = ui.createElement('div', [], { style: 'display: flex; align-items: center; justify-content: space-between;' });

                const badgeType = item.type === 1
                    ? ui.createElementWithText('span', t('sched_type_working'), [], { style: 'background: rgba(46, 213, 115, 0.15); color: #2ed573; padding: 0.2rem 0.55rem; border-radius: 20px; font-size: 0.75rem; font-weight: 700;' })
                    : ui.createElementWithText('span', t('sched_type_closed'), [], { style: 'background: rgba(255, 71, 87, 0.15); color: #ff4757; padding: 0.2rem 0.55rem; border-radius: 20px; font-size: 0.75rem; font-weight: 700;' });
                cardHeader.appendChild(badgeType);

                const actionsBox = ui.createElement('div', [], { style: 'display: flex; gap: 0.4rem;' });

                const editBtn = ui.createElementWithText('button', 'تعديل', ['btn', 'btn-secondary', 'btn-sm'], { title: t('sched_edit_title'), style: 'padding: 0.25rem 0.5rem;' });
                editBtn.addEventListener('click', () => showScheduleModal(item, () => renderProfileTab(parent)));
                actionsBox.appendChild(editBtn);

                const delBtn = ui.createElementWithText('button', 'حذف', ['btn', 'btn-danger', 'btn-sm'], { title: 'Delete', style: 'padding: 0.25rem 0.5rem;' });
                delBtn.addEventListener('click', async () => {
                    if (confirm(t('sched_delete_confirm'))) {
                        delBtn.disabled = true;
                        try {
                            await deleteScheduleApi(item.id);
                            ui.showToast(isAr ? 'تم حذف الموعد بنجاح' : 'Schedule deleted successfully', 'success');
                            await refreshSchedules();
                            renderProfileTab(parent);
                        } catch (e) {
                            console.error('Delete schedule error:', e);
                            ui.showToast(t('error_generic') + ': ' + e.message, 'error');
                            delBtn.disabled = false;
                        }
                    }
                });
                actionsBox.appendChild(delBtn);

                cardHeader.appendChild(actionsBox);
                card.appendChild(cardHeader);

                const timeBox = ui.createElement('div', [], { style: 'display: flex; align-items: center; gap: 0.5rem; background: rgba(255,255,255,0.05); padding: 0.6rem 0.75rem; border-radius: 6px;' });
                timeBox.appendChild(ui.createElementWithText('span', '', [], { style: 'font-size: 1.1rem;' }));
                timeBox.appendChild(ui.createElementWithText('span', `${formatScheduleTime(item.startTime)} — ${formatScheduleTime(item.endTime)}`, [], { style: 'font-weight: 700; font-size: 0.98rem;' }));
                card.appendChild(timeBox);

                const daysWrapper = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
                daysWrapper.appendChild(ui.createElementWithText('span', t('sched_days_label') + ':', ['text-secondary'], { style: 'font-size: 0.78rem;' }));

                const daysContainer = ui.createElement('div', [], { style: 'display: flex; flex-wrap: wrap; gap: 0.3rem;' });
                const activeDays = Array.isArray(item.daysOfWeek) ? item.daysOfWeek : [];
                const orderedDays = [6, 0, 1, 2, 3, 4, 5];
                const filteredActiveDays = orderedDays.filter(d => activeDays.includes(d));

                if (filteredActiveDays.length === 7) {
                    const allPill = ui.createElementWithText('span', isAr ? 'طوال أيام الأسبوع' : 'All Week Days', [], {
                        style: 'background: var(--color-primary, #00796B); color: #ffffff; padding: 0.2rem 0.6rem; border-radius: 12px; font-size: 0.75rem; font-weight: 600;'
                    });
                    daysContainer.appendChild(allPill);
                } else if (filteredActiveDays.length > 0) {
                    filteredActiveDays.forEach((d) => {
                        const dayPill = ui.createElementWithText('span', getDayName(d), [], {
                            style: 'background: var(--color-primary, #00796B); color: #ffffff; padding: 0.15rem 0.5rem; border-radius: 12px; font-size: 0.72rem; font-weight: 600;'
                        });
                        daysContainer.appendChild(dayPill);
                    });
                } else {
                    const emptyPill = ui.createElementWithText('span', isAr ? 'لا توجد أيام محددة' : 'No days selected', ['text-secondary'], {
                        style: 'font-size: 0.75rem; font-style: italic;'
                    });
                    daysContainer.appendChild(emptyPill);
                }

                daysWrapper.appendChild(daysContainer);
                card.appendChild(daysWrapper);

                gridContainer.appendChild(card);
            });
        };

        schedPanel.appendChild(gridContainer);
        wrapper.appendChild(schedPanel);

        ui.renderShimmerGrid(gridContainer);
        refreshSchedules().then(() => renderGridContent());

        // ── SECTION 3: Basic Profile Information ──
        const infoPanel = ui.createElement('div', ['glass-panel'], { style: 'padding: 1.5rem;' });
        infoPanel.appendChild(ui.createElementWithText('h3', ` ${t('rest_profile_section_info')}`, [], { style: 'font-size: 1.05rem; font-weight: 700; margin-bottom: 1.25rem; padding-bottom: 0.75rem; border-bottom: 1px solid var(--border-color);' }));

        const photoRow = ui.createElement('div', [], { style: 'display: flex; align-items: center; gap: 1.25rem; margin-bottom: 1.25rem;' });
        let currentPhoto = user.photo || '';
        const photoPreview = ui.createElement('div', [], { style: 'width: 120px; height: 75px; border-radius: 12px; background: linear-gradient(135deg, var(--rest-color, #e74c3c), #f39c12); display: flex; align-items: center; justify-content: center; font-size: 2rem; flex-shrink: 0; overflow: hidden; border: 2px solid var(--border-color);' });
        if (currentPhoto) {
            const img = ui.createElement('img', [], { src: getImageUrl(currentPhoto), style: 'width: 100%; height: 100%; object-fit: cover;' });
            img.onerror = () => { photoPreview.textContent = ''; };
            photoPreview.appendChild(img);
        } else {
            photoPreview.textContent = '';
        }

        const photoInput = ui.createElement('input', [], { type: 'file', accept: 'image/*', style: 'display: none;' });
        const photoBtn = ui.createElementWithText('button', t('rest_profile_photo_btn'), ['btn', 'btn-secondary', 'btn-sm']);
        photoBtn.addEventListener('click', () => photoInput.click());

        photoInput.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            photoPreview.innerHTML = '';
            const img = ui.createElement('img', [], { src: URL.createObjectURL(file), style: 'width: 100%; height: 100%; object-fit: cover;' });
            photoPreview.appendChild(img);
            try {
                const result = await uploadImage(file);
                if (result) {
                    currentPhoto = result;
                    img.src = getImageUrl(currentPhoto);
                }
            } catch (_) {
                ui.showToast(t('rest_profile_photo_upload_error'), 'error');
            }
        });

        const photoBtnGroup = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        photoBtnGroup.appendChild(ui.createElementWithText('label', isAr ? 'صورة الغلاف (الكبيرة)' : 'Cover Image (Large)', [], { style: 'font-size: 0.85rem; font-weight: 600;' }));
        photoBtnGroup.appendChild(photoBtn);
        photoBtnGroup.appendChild(photoInput);
        const imgHintText = isAr ? 'الأبعاد الموصى بها: 800 × 500 بكسل (نسبة 16:9 أفقية) لضمان وضوح الصورة كغلاف للشاشة الرئيسية وشاشة المطعم.' : 'Recommended dimensions: 800 × 500 px (16:9 landscape) for optimal store banner & card quality.';
        const imgHint = ui.createElementWithText('span', imgHintText, [], { style: 'font-size: 0.75rem; color: var(--text-muted); display: block; margin-top: 0.25rem;' });
        photoBtnGroup.appendChild(imgHint);

        photoRow.appendChild(photoPreview);
        photoRow.appendChild(photoBtnGroup);
        infoPanel.appendChild(photoRow);

        const avatarRow = ui.createElement('div', [], { style: 'display: flex; align-items: center; gap: 1.25rem; margin-bottom: 1.25rem;' });
        let currentAvatar = user.avatar || '';
        const avatarPreview = ui.createElement('div', [], { style: 'width: 72px; height: 72px; border-radius: 50%; background: linear-gradient(135deg, var(--rest-color, #e74c3c), #f39c12); display: flex; align-items: center; justify-content: center; font-size: 1.8rem; flex-shrink: 0; overflow: hidden; border: 2px solid var(--border-color);' });
        if (currentAvatar) {
            const avImg = ui.createElement('img', [], { src: getImageUrl(currentAvatar), style: 'width: 100%; height: 100%; object-fit: cover;' });
            avImg.onerror = () => { avatarPreview.textContent = ''; };
            avatarPreview.appendChild(avImg);
        } else {
            avatarPreview.textContent = '';
        }

        const avatarInput = ui.createElement('input', [], { type: 'file', accept: 'image/*', style: 'display: none;' });
        const avatarBtn = ui.createElementWithText('button', isAr ? 'تغيير الأفاتار' : 'Change Avatar', ['btn', 'btn-secondary', 'btn-sm']);
        avatarBtn.addEventListener('click', () => avatarInput.click());

        avatarInput.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            avatarPreview.innerHTML = '';
            const avImg = ui.createElement('img', [], { src: URL.createObjectURL(file), style: 'width: 100%; height: 100%; object-fit: cover;' });
            avatarPreview.appendChild(avImg);
            try {
                const result = await uploadImage(file);
                if (result) {
                    currentAvatar = result;
                    avImg.src = getImageUrl(currentAvatar);
                }
            } catch (_) {
                ui.showToast(t('rest_profile_photo_upload_error'), 'error');
            }
        });

        const avatarBtnGroup = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
        avatarBtnGroup.appendChild(ui.createElementWithText('label', isAr ? 'الأفاتار / الشعار (الصغيرة)' : 'Restaurant Avatar (Small)', [], { style: 'font-size: 0.85rem; font-weight: 600;' }));
        avatarBtnGroup.appendChild(avatarBtn);
        avatarBtnGroup.appendChild(avatarInput);
        const avHintText = isAr ? 'الأبعاد الموصى بها: 300 × 300 بكسل (مربعة 1:1) للأفاتار والشعار.' : 'Recommended dimensions: 300 × 300 px (1:1 square) for restaurant avatar & logo.';
        avatarBtnGroup.appendChild(ui.createElementWithText('span', avHintText, [], { style: 'font-size: 0.75rem; color: var(--text-muted); display: block; margin-top: 0.25rem;' }));

        avatarRow.appendChild(avatarPreview);
        avatarRow.appendChild(avatarBtnGroup);
        infoPanel.appendChild(avatarRow);

        const lockHint = ui.createElementWithText(
            'div',
            isAr ? 'ملاحظة: يمكنك تعديل صورة الغلاف والأفاتار فقط. لتعديل الاسم أو الوصف أو القسم يرجى التواصل مع الإدارة.' : 'Note: Only Cover Image and Avatar can be edited. Contact Admin to update name, description, or category.',
            [],
            { style: 'font-size: 0.8rem; color: var(--text-muted); background: rgba(0,0,0,0.03); border: 1px solid var(--border-color); border-radius: 8px; padding: 0.6rem 0.85rem; margin-bottom: 1rem;' }
        );
        infoPanel.appendChild(lockHint);

        const nameWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem; margin-bottom: 1rem;' });
        nameWrap.appendChild(ui.createElementWithText('label', t('rest_profile_name_label'), [], { style: 'font-size: 0.85rem; font-weight: 600;' }));
        const nameIn = ui.createElement('input', ['search-input'], { type: 'text', value: user.name || '', placeholder: t('rest_profile_name_placeholder'), disabled: 'disabled', style: 'opacity: 0.7; cursor: not-allowed;' });
        nameWrap.appendChild(nameIn);
        infoPanel.appendChild(nameWrap);

        const descWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem; margin-bottom: 1.25rem;' });
        descWrap.appendChild(ui.createElementWithText('label', t('rest_profile_desc_label'), [], { style: 'font-size: 0.85rem; font-weight: 600;' }));
        const descIn = ui.createElement('textarea', ['search-input'], { placeholder: t('rest_profile_desc_placeholder'), disabled: 'disabled', style: 'min-height: 80px; font-family: inherit; resize: none; opacity: 0.7; cursor: not-allowed;' });
        descIn.value = user.description || '';
        descWrap.appendChild(descIn);
        infoPanel.appendChild(descWrap);

        const catWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem; margin-bottom: 1.25rem;' });
        catWrap.appendChild(ui.createElementWithText('label', isAr ? 'القسم الرئيسي للمطعم ' : 'Main Restaurant Category ', [], { style: 'font-size: 0.85rem; font-weight: 600;' }));
        const catSelect = ui.createElement('select', ['select-input'], { disabled: 'disabled', style: 'width: 100%; font-size: 0.9rem; padding: 0.6rem; opacity: 0.7; cursor: not-allowed;' });
        catSelect.innerHTML = `<option value="">${isAr ? 'جاري تحميل الأقسام...' : 'Loading categories...'}</option>`;
        catWrap.appendChild(catSelect);
        infoPanel.appendChild(catWrap);

        (async () => {
            try {
                const res = await apiFetch('/api/v1/main-categories', {
                    method: 'PATCH',
                    body: JSON.stringify({ pageNumber: 1, pageSize: 100, enablePagination: false })
                });
                const mainCats = Array.isArray(res) ? res : (res?.result ?? []);
                const restCats = mainCats.filter(c => c.userRole === 0 || c.userRole === 4 || c.userRole === 'Vendor' || c.userRole === undefined);
                let displayCats = restCats.length > 0 ? restCats : mainCats;

                const isQuickCategory = (c) => {
                    if (!c || !c.name) return false;
                    const n = c.name.toString().trim().toLowerCase();
                    return n === 'quick' || n === 'كويك' || n.includes('quick') || n.includes('كويك');
                };
                const isQuickUser = (u) => {
                    if (!u) return false;
                    const name = (u.name || '').toString().trim().toLowerCase();
                    const email = (u.email || '').toString().trim().toLowerCase();
                    return name.includes('quick') || name.includes('كويك') || email.includes('quick');
                };

                if (!isQuickUser(user)) {
                    displayCats = displayCats.filter(c => !isQuickCategory(c));
                }

                catSelect.replaceChildren();
                if (displayCats.length === 0) {
                    const opt = ui.createElement('option', [], { value: '' });
                    opt.textContent = isAr ? 'لا توجد أقسام متاحة' : 'No categories available';
                    catSelect.appendChild(opt);
                    return;
                }

                displayCats.forEach(c => {
                    const opt = ui.createElement('option', [], { value: String(c.id) });
                    opt.textContent = c.name;
                    if (user.categoryId == c.id || user.mainCategoryId == c.id) opt.selected = true;
                    catSelect.appendChild(opt);
                });
            } catch (err) {
                console.error('Failed to load main categories:', err);
                catSelect.innerHTML = `<option value="">${isAr ? 'فشل تحميل الأقسام' : 'Failed to load categories'}</option>`;
            }
        })();

        const saveInfoBtn = ui.createElementWithText('button', isAr ? 'حفظ الصور' : 'Save Images', ['btn', 'btn-primary']);
        const infoFeedback = ui.createElement('span', [], { style: 'font-size: 0.85rem; margin-left: 1rem;' });
        const infoFooter = ui.createElement('div', [], { style: 'display: flex; align-items: center;' });
        infoFooter.appendChild(saveInfoBtn);
        infoFooter.appendChild(infoFeedback);
        infoPanel.appendChild(infoFooter);

        saveInfoBtn.addEventListener('click', async () => {
            const name = (user.name || '').trim();
            saveInfoBtn.disabled = true;
            saveInfoBtn.textContent = isAr ? 'جارٍ الحفظ...' : 'Saving...';
            const lockedDesc = user.description || '';
            const lockedCatId = user.categoryId || user.mainCategoryId ? parseInt(user.categoryId || user.mainCategoryId, 10) : null;
            try {
                const currentBusy = bSwInput ? bSwInput.checked : !!(user.busy === true || user.busy === 1);
                const body = { name, photo: currentPhoto, avatar: currentAvatar, description: lockedDesc, busy: currentBusy };
                if (lockedCatId) body.categoryId = lockedCatId;

                await apiFetch('/api/v1/users/update-profile', { method: 'PUT', body: JSON.stringify(body) });
                const profile = JSON.parse(localStorage.getItem('qs_vendor_user') || '{}');
                profile.photo = currentPhoto; profile.avatar = currentAvatar; profile.busy = currentBusy;
                localStorage.setItem('qs_vendor_user', JSON.stringify(profile));
                updateHeaderVendorName();
                infoFeedback.textContent = ' ' + t('rest_profile_saved');
                infoFeedback.style.color = 'var(--color-success)';
                setTimeout(() => { infoFeedback.textContent = ''; }, 3000);
            } catch (err) {
                infoFeedback.textContent = ' ' + t('rest_profile_save_error');
                infoFeedback.style.color = 'var(--color-danger)';
            } finally {
                saveInfoBtn.disabled = false;
                saveInfoBtn.textContent = isAr ? 'حفظ الصور' : 'Save Images';
            }
        });

        wrapper.appendChild(infoPanel);
        parent.appendChild(wrapper);
    }

    return { renderProfileTab };
}
