/**
 * Extracted from market.js (Refactor Phase D2 Schedules)
 */
export function createSchedulesModule(deps) {
    const { apiFetch, ui, getLanguage, t, getOwnerId, getSchedules, setSchedules } = deps;

function normalizeSchedule(raw) {
    if (!raw) return null;
    const id = raw.id != null ? Number(raw.id) : (raw.Id != null ? Number(raw.Id) : 0);
    const startTime = (raw.startTime || raw.StartTime || '09:00:00').toString();
    const endTime = (raw.endTime || raw.EndTime || '23:00:00').toString();
    const type = raw.type != null ? Number(raw.type) : (raw.Type != null ? Number(raw.Type) : 1);

    let days = [];
    const rawDays = raw.daysOfWeek ?? raw.DaysOfWeek;
    if (Array.isArray(rawDays)) {
        days = rawDays.map(d => Number(d)).filter(d => !isNaN(d) && d >= 0 && d <= 6);
    } else if (typeof rawDays === 'string') {
        try {
            const parsed = JSON.parse(rawDays);
            if (Array.isArray(parsed)) {
                days = parsed.map(d => Number(d)).filter(d => !isNaN(d) && d >= 0 && d <= 6);
            }
        } catch (_) {}
    }

    days = Array.from(new Set(days)).sort((a, b) => a - b);

    return {
        id,
        startTime,
        endTime,
        type,
        daysOfWeek: days,
        creatorId: raw.creatorId ?? raw.CreatorId ?? null
    };
}

async function refreshSchedules() {
    try {
        const userJson = localStorage.getItem('qs_vendor_user');
        let creatorId = null;
        try {
            if (userJson) {
                const u = JSON.parse(userJson);
                creatorId = u.id != null ? Number(u.id) : null;
            }
        } catch (_) {}

        const bodyObj = { pageNumber: 1, pageSize: 100, enablePagination: false };
        if (creatorId) {
            bodyObj.filters = { creatorId: creatorId };
        }

        const res = await apiFetch('/api/v1/schedules', {
            method: 'PATCH',
            body: JSON.stringify(bodyObj)
        });
        
        let list = [];
        if (res) {
            if (Array.isArray(res)) {
                list = res;
            } else if (res.result) {
                if (Array.isArray(res.result)) list = res.result;
                else if (Array.isArray(res.result.items)) list = res.result.items;
                else if (Array.isArray(res.result.data)) list = res.result.data;
            } else if (Array.isArray(res.data)) {
                list = res.data;
            } else if (Array.isArray(res.items)) {
                list = res.items;
            }
        }

        setSchedules(list.map(normalizeSchedule).filter(Boolean));
        return getSchedules();
    } catch (err) {
        console.error('Failed to fetch schedules:', err);
        setSchedules([]);
        schedulesLoaded = true;
        return [];
    }
}

async function createSchedule(reqData) {
    return await apiFetch('/api/v1/schedules', {
        method: 'POST',
        body: JSON.stringify(reqData)
    });
}

async function updateSchedule(reqData) {
    return await apiFetch('/api/v1/schedules', {
        method: 'PUT',
        body: JSON.stringify(reqData)
    });
}

async function deleteScheduleApi(id) {
    return await apiFetch(`/api/v1/schedules/${id}`, {
        method: 'DELETE'
    });
}

function formatScheduleTime(timeStr) {
    if (!timeStr) return '--:--';
    const parts = timeStr.toString().split(':');
    if (parts.length < 2) return timeStr;
    let h = parseInt(parts[0], 10);
    const m = parts[1];
    const ampm = h >= 12 ? (getLanguage() === 'ar' ? 'م' : 'PM') : (getLanguage() === 'ar' ? 'ص' : 'AM');
    h = h % 12 || 12;
    const formattedH = h < 10 ? `0${h}` : `${h}`;
    return `${formattedH}:${m} ${ampm}`;
}

function getDayName(dayNum) {
    return t(`sched_day_${dayNum}`) || `Day ${dayNum}`;
}

function renderScheduleTab(parent) {
    parent.replaceChildren();

    const isAr = getLanguage() === 'ar';
    const mainWrapper = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 1.5rem; width: 100%;' });

    // Top Controls Bar
    const topBar = ui.createElement('div', ['glass-panel'], { style: 'display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 1rem; padding: 1.25rem 1.5rem;' });
    
    const titleBlock = ui.createElement('div', []);
    titleBlock.appendChild(ui.createElementWithText('h3', t('mkt_section_schedule_title'), [], { style: 'margin: 0 0 0.25rem 0; font-size: 1.2rem; color: var(--color-text-main); font-weight: 700;' }));
    titleBlock.appendChild(ui.createElementWithText('p', t('mkt_section_schedule_sub'), ['text-secondary'], { style: 'margin: 0; font-size: 0.85rem;' }));
    topBar.appendChild(titleBlock);

    const addBtn = ui.createElementWithText('button', t('sched_add_btn'), ['btn', 'btn-primary'], { style: 'display: inline-flex; align-items: center; gap: 0.5rem; font-weight: 600; padding: 0.6rem 1.2rem; font-size: 0.9rem;' });
    addBtn.addEventListener('click', () => showScheduleModal(null, () => renderScheduleTab(parent)));
    topBar.appendChild(addBtn);

    mainWrapper.appendChild(topBar);

    // Schedule Cards Grid Container
    const gridContainer = ui.createElement('div', [], { style: 'display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 1.25rem; width: 100%;' });

    const renderGridContent = () => {
        gridContainer.replaceChildren();

        if (getSchedules().length === 0) {
            const emptyCard = ui.createElement('div', ['glass-panel'], { style: 'grid-column: 1 / -1; text-align: center; padding: 3rem 1.5rem; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1rem;' });
            emptyCard.appendChild(ui.createElementWithText('div', '🕒', [], { style: 'font-size: 3rem; margin-bottom: 0.5rem;' }));
            emptyCard.appendChild(ui.createElementWithText('h4', t('sched_empty_title'), [], { style: 'margin: 0; font-size: 1.15rem; font-weight: 700;' }));
            emptyCard.appendChild(ui.createElementWithText('p', t('sched_empty_sub'), ['text-secondary'], { style: 'margin: 0; max-width: 420px; font-size: 0.88rem;' }));
            
            const createBtn = ui.createElementWithText('button', t('sched_add_btn'), ['btn', 'btn-primary'], { style: 'margin-top: 0.5rem;' });
            createBtn.addEventListener('click', () => showScheduleModal(null, () => renderScheduleTab(parent)));
            emptyCard.appendChild(createBtn);

            gridContainer.appendChild(emptyCard);
            return;
        }

        getSchedules().forEach((item) => {
            const card = ui.createElement('div', ['glass-panel'], { style: 'padding: 1.25rem; display: flex; flex-direction: column; gap: 1rem; position: relative; border-top: 4px solid ' + (item.type === 1 ? '#2ed573' : '#ff4757') + ';' });

            // Card Header (Badge + Actions)
            const cardHeader = ui.createElement('div', [], { style: 'display: flex; align-items: center; justify-content: space-between;' });
            
            const badgeType = item.type === 1
                ? ui.createElementWithText('span', t('sched_type_working'), [], { style: 'background: rgba(46, 213, 115, 0.15); color: #2ed573; padding: 0.25rem 0.65rem; border-radius: 20px; font-size: 0.78rem; font-weight: 700;' })
                : ui.createElementWithText('span', t('sched_type_closed'), [], { style: 'background: rgba(255, 71, 87, 0.15); color: #ff4757; padding: 0.25rem 0.65rem; border-radius: 20px; font-size: 0.78rem; font-weight: 700;' });
            cardHeader.appendChild(badgeType);

            const actionsBox = ui.createElement('div', [], { style: 'display: flex; gap: 0.5rem;' });
            
            const editBtn = ui.createElementWithText('button', '✏️', ['btn', 'btn-secondary', 'btn-sm'], { title: t('sched_edit_title'), style: 'padding: 0.35rem 0.6rem;' });
            editBtn.addEventListener('click', () => showScheduleModal(item, () => renderScheduleTab(parent)));
            actionsBox.appendChild(editBtn);

            const delBtn = ui.createElementWithText('button', '🗑️', ['btn', 'btn-danger', 'btn-sm'], { title: 'Delete', style: 'padding: 0.35rem 0.6rem;' });
            delBtn.addEventListener('click', async () => {
                if (confirm(t('sched_delete_confirm'))) {
                    delBtn.disabled = true;
                    try {
                        await deleteScheduleApi(item.id);
                        ui.showToast(isAr ? 'تم حذف الموعد بنجاح' : 'Schedule deleted successfully', 'success');
                        await refreshSchedules();
                        renderScheduleTab(parent);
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

            // Time Window display
            const timeBox = ui.createElement('div', [], { style: 'display: flex; align-items: center; gap: 0.6rem; background: rgba(255,255,255,0.05); padding: 0.75rem; border-radius: 6px;' });
            timeBox.appendChild(ui.createElementWithText('span', '⏰', [], { style: 'font-size: 1.2rem;' }));
            timeBox.appendChild(ui.createElementWithText('span', `${formatScheduleTime(item.startTime)} — ${formatScheduleTime(item.endTime)}`, [], { style: 'font-weight: 700; font-size: 1.05rem; letter-spacing: 0.3px;' }));
            card.appendChild(timeBox);

            // Operating Days Pills (Show only active days)
            const daysWrapper = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.4rem;' });
            daysWrapper.appendChild(ui.createElementWithText('span', t('sched_days_label') + ':', ['text-secondary'], { style: 'font-size: 0.8rem;' }));

            const daysContainer = ui.createElement('div', [], { style: 'display: flex; flex-wrap: wrap; gap: 0.35rem;' });
            
            const activeDays = Array.isArray(item.daysOfWeek) ? item.daysOfWeek : [];
            const orderedDays = [6, 0, 1, 2, 3, 4, 5];
            const filteredActiveDays = orderedDays.filter(d => activeDays.includes(d));

            if (filteredActiveDays.length === 7) {
                const allPill = ui.createElementWithText('span', isAr ? '🌍 طوال أيام الأسبوع' : '🌍 All Week Days', [], {
                    style: 'background: var(--color-primary, #00796B); color: #ffffff; padding: 0.25rem 0.65rem; border-radius: 12px; font-size: 0.78rem; font-weight: 600;'
                });
                daysContainer.appendChild(allPill);
            } else if (filteredActiveDays.length > 0) {
                filteredActiveDays.forEach((d) => {
                    const dayPill = ui.createElementWithText('span', getDayName(d), [], {
                        style: 'background: var(--color-primary, #00796B); color: #ffffff; padding: 0.25rem 0.6rem; border-radius: 12px; font-size: 0.78rem; font-weight: 600;'
                    });
                    daysContainer.appendChild(dayPill);
                });
            } else {
                const emptyPill = ui.createElementWithText('span', isAr ? 'لا توجد أيام محددة' : 'No days selected', ['text-secondary'], {
                    style: 'font-size: 0.78rem; font-style: italic;'
                });
                daysContainer.appendChild(emptyPill);
            }

            daysWrapper.appendChild(daysContainer);
            card.appendChild(daysWrapper);

            gridContainer.appendChild(card);
        });
    };

    mainWrapper.appendChild(gridContainer);
    parent.appendChild(mainWrapper);

    // Fetch Live Schedules from API
    ui.renderShimmerGrid(gridContainer);
    refreshSchedules().then(() => renderGridContent());
}

function showScheduleModal(existingItem = null, onSuccessCallback = null) {
    const isAr = getLanguage() === 'ar';
    const normExisting = existingItem ? normalizeSchedule(existingItem) : null;
    const isEdit = Boolean(normExisting && normExisting.id);

    const titleStr = isEdit ? (isAr ? '✏️ تعديل الموعد' : '✏️ Edit Schedule') : (isAr ? '➕ إضافة موعد جديد' : '➕ Add New Schedule');
    const modalContent = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 1.25rem; width: 100%; max-width: 480px;' });

    // Helpful Tip Banner
    const tipBox = ui.createElement('div', [], { style: 'padding: 0.75rem 1rem; background: rgba(59, 130, 246, 0.08); border: 1px solid rgba(59, 130, 246, 0.25); border-radius: 8px; font-size: 0.8rem; color: var(--color-text-secondary, #94a3b8); line-height: 1.4;' });
    tipBox.textContent = isAr 
        ? '💡 ملحوظة: يمكنك تحديد الأيام التي تشترك في نفس ساعات العمل في ريكورد واحد. وإذا كانت هناك أيام أخرى بمواعيد مختلفة (مثل الجمعة)، قم بإضافتها في ريكورد جديد منفصل.'
        : '💡 Note: Select all days sharing identical working hours in a single record. For days with different operating hours, save them as separate schedule records.';
    modalContent.appendChild(tipBox);

    // 1. Schedule Type
    const typeGroup = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.4rem;' });
    typeGroup.appendChild(ui.createElementWithText('label', t('sched_type_label'), [], { style: 'font-size: 0.85rem; font-weight: 600;' }));
    
    const typeSelect = ui.createElement('select', ['select-input']);
    const optWorking = ui.createElementWithText('option', t('sched_type_working'), [], { value: '1' });
    const optClosed = ui.createElementWithText('option', t('sched_type_closed'), [], { value: '2' });
    typeSelect.appendChild(optWorking);
    typeSelect.appendChild(optClosed);
    typeSelect.value = normExisting ? String(normExisting.type || 1) : '1';
    typeGroup.appendChild(typeSelect);
    modalContent.appendChild(typeGroup);

    // 2. Days Multi-Select
    let selectedDays = normExisting && Array.isArray(normExisting.daysOfWeek) && normExisting.daysOfWeek.length > 0
        ? [...normExisting.daysOfWeek]
        : [6, 0, 1, 2, 3, 4, 5];

    const daysGroup = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.5rem;' });
    
    const daysHeader = ui.createElement('div', [], { style: 'display: flex; align-items: center; justify-content: space-between;' });
    daysHeader.appendChild(ui.createElementWithText('label', t('sched_days_label'), [], { style: 'font-size: 0.85rem; font-weight: 600;' }));
    
    const quickActions = ui.createElement('div', [], { style: 'display: flex; gap: 0.4rem;' });
    
    const btnAll = ui.createElementWithText('button', t('sched_select_all'), ['btn', 'btn-link', 'btn-xs'], { type: 'button', style: 'font-size: 0.75rem; text-decoration: underline;' });
    btnAll.addEventListener('click', () => {
        selectedDays = [6, 0, 1, 2, 3, 4, 5];
        updateDaysUI();
    });
    quickActions.appendChild(btnAll);

    const btnWeekdays = ui.createElementWithText('button', t('sched_select_weekdays'), ['btn', 'btn-link', 'btn-xs'], { type: 'button', style: 'font-size: 0.75rem; text-decoration: underline;' });
    btnWeekdays.addEventListener('click', () => {
        selectedDays = [6, 0, 1, 2, 3, 4];
        updateDaysUI();
    });
    quickActions.appendChild(btnWeekdays);

    daysHeader.appendChild(quickActions);
    daysGroup.appendChild(daysHeader);

    const daysPillsContainer = ui.createElement('div', [], { style: 'display: flex; flex-wrap: wrap; gap: 0.4rem;' });
    
    const orderedDays = [6, 0, 1, 2, 3, 4, 5];
    const updateDaysUI = () => {
        daysPillsContainer.replaceChildren();
        orderedDays.forEach(d => {
            const isSel = selectedDays.includes(d);
            const pill = ui.createElementWithText('button', getDayName(d), [], {
                type: 'button',
                style: isSel
                    ? 'background: var(--color-primary, #00796B); color: #ffffff; border: 1px solid var(--color-primary); border-radius: 20px; padding: 0.35rem 0.75rem; font-size: 0.82rem; font-weight: 600; cursor: pointer; transition: all 0.2s;'
                    : 'background: rgba(255,255,255,0.06); color: var(--color-text-secondary); border: 1px solid rgba(255,255,255,0.15); border-radius: 20px; padding: 0.35rem 0.75rem; font-size: 0.82rem; cursor: pointer; transition: all 0.2s;'
            });
            pill.addEventListener('click', () => {
                if (selectedDays.includes(d)) {
                    selectedDays = selectedDays.filter(day => day !== d);
                } else {
                    selectedDays.push(d);
                    selectedDays.sort((a, b) => a - b);
                }
                updateDaysUI();
            });
            daysPillsContainer.appendChild(pill);
        });
    };
    updateDaysUI();
    daysGroup.appendChild(daysPillsContainer);
    modalContent.appendChild(daysGroup);

    // 3. Time Range Inputs
    const timesGroup = ui.createElement('div', [], { style: 'display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;' });

    const extractHHMM = (str) => {
        if (!str) return '09:00';
        const match = str.toString().match(/(\d{1,2}):(\d{2})/);
        if (match) {
            return `${match[1].padStart(2, '0')}:${match[2]}`;
        }
        return '09:00';
    };

    const startInputBox = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.4rem;' });
    startInputBox.appendChild(ui.createElementWithText('label', t('sched_start_time'), [], { style: 'font-size: 0.85rem; font-weight: 600;' }));
    const startTimeInput = ui.createElement('input', ['search-input'], {
        type: 'time',
        value: normExisting ? extractHHMM(normExisting.startTime) : '09:00'
    });
    startInputBox.appendChild(startTimeInput);
    timesGroup.appendChild(startInputBox);

    const endInputBox = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.4rem;' });
    endInputBox.appendChild(ui.createElementWithText('label', t('sched_end_time'), [], { style: 'font-size: 0.85rem; font-weight: 600;' }));
    const endTimeInput = ui.createElement('input', ['search-input'], {
        type: 'time',
        value: normExisting ? extractHHMM(normExisting.endTime) : '23:00'
    });
    endInputBox.appendChild(endTimeInput);
    timesGroup.appendChild(endInputBox);

    modalContent.appendChild(timesGroup);

    // 4. Action Buttons
    const actionsRow = ui.createElement('div', [], { style: 'display: flex; justify-content: flex-end; gap: 0.75rem; margin-top: 0.5rem;' });
    
    const cancelBtn = ui.createElementWithText('button', isAr ? 'إلغاء' : 'Cancel', ['btn', 'btn-secondary']);
    cancelBtn.addEventListener('click', () => ui.closeModal());
    actionsRow.appendChild(cancelBtn);

    const saveBtn = ui.createElementWithText('button', isAr ? 'حفظ الموعد' : 'Save Schedule', ['btn', 'btn-primary']);
    saveBtn.addEventListener('click', async () => {
        if (selectedDays.length === 0) {
            ui.showToast(isAr ? 'يرجى اختيار يوم عمل واحد على الأقل' : 'Please select at least one day', 'warning');
            return;
        }
        if (!startTimeInput.value || !endTimeInput.value) {
            ui.showToast(isAr ? 'يرجى تحديد أوقات البدء والانتهاء' : 'Please specify start and end times', 'warning');
            return;
        }

        saveBtn.disabled = true;
        saveBtn.textContent = isAr ? 'جاري الحفظ...' : 'Saving...';

        const sVal = startTimeInput.value.trim();
        const eVal = endTimeInput.value.trim();
        const startTimeFull = sVal.length === 5 ? `${sVal}:00` : sVal;
        const endTimeFull = eVal.length === 5 ? `${eVal}:00` : eVal;

        const payload = {
            startTime: startTimeFull,
            endTime: endTimeFull,
            type: parseInt(typeSelect.value, 10),
            daysOfWeek: selectedDays.map(Number)
        };
        if (isEdit) {
            payload.id = Number(normExisting.id);
        }

        try {
            if (isEdit) {
                await updateSchedule(payload);
                ui.showToast(isAr ? 'تم تحديث الموعد بنجاح' : 'Schedule updated successfully', 'success');
            } else {
                await createSchedule(payload);
                ui.showToast(isAr ? 'تمت إضافة الموعد بنجاح' : 'Schedule added successfully', 'success');
            }
            ui.closeModal();
            await refreshSchedules();
            if (onSuccessCallback) onSuccessCallback();
        } catch (err) {
            console.error('Save schedule error:', err);
            ui.showToast(t('error_generic') + ': ' + (err.message || err), 'error');
        } finally {
            saveBtn.disabled = false;
            saveBtn.textContent = isAr ? 'حفظ الموعد' : 'Save Schedule';
        }
    });
    actionsRow.appendChild(saveBtn);

    modalContent.appendChild(actionsRow);

    ui.showModal(titleStr, modalContent);
}

    return { renderScheduleTab, refreshSchedules, deleteScheduleApi, formatScheduleTime, showScheduleModal, getDayName };
}
