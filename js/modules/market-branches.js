/**
 * Extracted from market.js (Refactor Phase D2 Branches)
 */
export function createBranchesModule(deps) {
    const { apiFetch, ui, getLanguage, t, getOwnerId, getBranches, setBranches, getActiveTab, renderActiveTab } = deps;

async function refreshBranches() {
    try {
        const data = await apiFetch('/api/v1/locations', {
            method: 'PATCH',
            body: JSON.stringify({
                pageNumber: 1,
                pageSize: 1000,
                enablePagination: false,
                filters: {
                    creatorId: getOwnerId() ? parseInt(getOwnerId()) : 0
                }
            })
        });
        if (data && data.result) {
            setBranches(data.result.map(loc => ({
                id: loc.id,
                name: loc.name || '',
                address: loc.address || '',
                latitude: loc.latitude || 0,
                longitude: loc.longitude || 0,
                base: loc.base || false
            })));
        }
    } catch (e) {
        console.error('Failed to load branches:', e);
    }
}

function renderBranchesTab(parent) {
    const wrapper = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 1rem; width: 100%;' });

    // Top Bar with Add Branch Button
    const topBar = ui.createElement('div', [], { style: 'display: flex; justify-content: flex-end;' });
    const addBtn = ui.createElementWithText('button', t('branch_add_btn'), ['btn', 'btn-primary']);
    addBtn.addEventListener('click', () => showAddBranchModal());
    topBar.appendChild(addBtn);
    wrapper.appendChild(topBar);

    // Card Grid Container
    const grid = ui.createElement('div', ['analytics-grid'], { style: 'margin-top: 1rem; display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1.5rem; width: 100%;' });

    if (getBranches().length === 0) {
        const emptyState = ui.createElement('div', ['glass-panel'], { style: 'text-align: center; padding: 3rem 1.5rem; width: 100%; grid-column: 1 / -1;' });
        emptyState.appendChild(ui.createElementWithText('h3', t('branch_empty_title'), [], { style: 'margin-bottom: 0.5rem; font-size: 1.25rem;' }));
        emptyState.appendChild(ui.createElementWithText('p', t('branch_empty_desc'), ['text-secondary'], { style: 'font-size: 0.85rem;' }));
        grid.appendChild(emptyState);
    } else {
        getBranches().forEach(b => {
            const card = ui.createElement('div', ['summary-card'], { style: 'display: flex; flex-direction: column; justify-content: space-between; min-height: 180px; position: relative; overflow: hidden;' });

            const content = ui.createElement('div');
            
            // Branch Name
            const nameRow = ui.createElement('div', [], { style: 'display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.5rem;' });
            nameRow.appendChild(ui.createElementWithText('strong', b.name || (getLanguage() === 'ar' ? 'فرع بدون اسم' : 'Unnamed Branch'), [], { style: 'font-size: 1.1rem;' }));
            
            if (b.base) {
                nameRow.appendChild(ui.createElementWithText('span', getLanguage() === 'ar' ? 'الرئيسي' : 'Base', ['badge', 'badge-success']));
            }
            content.appendChild(nameRow);

            // Address
            content.appendChild(ui.createElementWithText('p', b.address || '', ['text-secondary'], { style: 'font-size: 0.85rem; margin-bottom: 0.5rem; line-height: 1.4;' }));

            // Coordinates
            content.appendChild(ui.createElementWithText('div', `📍 Lat: ${b.latitude.toFixed(5)} | Lng: ${b.longitude.toFixed(5)}`, [], { style: 'font-size: 0.75rem; color: var(--text-muted); font-family: monospace; margin-bottom: 1rem;' }));

            card.appendChild(content);

            // Action Buttons
            const actions = ui.createElement('div', [], { style: 'display: flex; gap: 0.5rem; border-top: 1px solid var(--border-color); padding-top: 0.75rem; margin-top: auto;' });
            
            const editBtn = ui.createElementWithText('button', t('rest_menu_btn_edit'), ['btn', 'btn-secondary', 'btn-sm']);
            editBtn.addEventListener('click', () => showEditBranchModal(b));
            
            const deleteBtn = ui.createElementWithText('button', getLanguage() === 'ar' ? 'حذف' : 'Delete', ['btn', 'btn-danger', 'btn-sm']);
            deleteBtn.addEventListener('click', () => handleDeleteBranch(b));

            actions.appendChild(editBtn);
            actions.appendChild(deleteBtn);
            card.appendChild(actions);

            grid.appendChild(card);
        });
    }

    wrapper.appendChild(grid);
    parent.appendChild(wrapper);
}

function attachBranchInteractiveMapPicker(latIn, lngIn, locateBtn) {
    const searchRow = ui.createElement('div', [], { style: 'display: flex; gap: 0.5rem; margin-top: 0.5rem; margin-bottom: 0.35rem;' });
    const searchIn = ui.createElement('input', ['search-input'], {
        type: 'text',
        placeholder: getLanguage() === 'ar' ? '🔍 اكتب اسم المدينة، الحي، أو الشارع للذهاب إليه...' : '🔍 Type city, street or address name...',
        style: 'flex: 1; font-size: 0.85rem;'
    });
    const searchBtn = ui.createElementWithText('button', getLanguage() === 'ar' ? 'انتقال للموقع' : 'Go to location', ['btn', 'btn-primary'], {
        type: 'button',
        style: 'white-space: nowrap; font-size: 0.85rem; padding: 0.4rem 0.85rem;'
    });

    searchRow.appendChild(searchIn);
    searchRow.appendChild(searchBtn);

    const mapDiv = ui.createElement('div', [], {
        style: 'height: 220px; width: 100%; border-radius: 10px; margin-top: 0.25rem; margin-bottom: 0.35rem; border: 1px solid var(--border-color, #d0d7de); z-index: 1;'
    });
    const helpP = ui.createElementWithText('p', getLanguage() === 'ar' ? '💡 يمكنك استخدام البحث أعلاه، أو سحب العلامة على الخريطة لتحديد المكان بوضوح.' : '💡 Use search above, or click/drag the marker on the map to set exact location.', [], {
        style: 'font-size: 0.78rem; color: var(--text-muted, #666); margin-bottom: 0.5rem;'
    });

    let mapInstance = null;
    let markerInstance = null;

    async function performAddressSearch() {
        const query = searchIn.value.trim();
        if (!query) return;

        searchBtn.disabled = true;
        const origText = searchBtn.textContent;
        searchBtn.textContent = getLanguage() === 'ar' ? "⌛ جاري البحث..." : "⌛ Searching...";

        try {
            const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1`);
            const results = await response.json();
            if (results && results.length > 0) {
                const lat = parseFloat(results[0].lat);
                const lng = parseFloat(results[0].lon);
                latIn.value = lat.toFixed(6);
                lngIn.value = lng.toFixed(6);
                if (mapInstance && markerInstance) {
                    markerInstance.setLatLng([lat, lng]);
                    mapInstance.setView([lat, lng], 16);
                }
                ui.showToast(getLanguage() === 'ar' ? `📍 تم الانتقال إلى: ${results[0].display_name.split(',')[0]}` : `📍 Moved to: ${results[0].display_name.split(',')[0]}`, "success");
            } else {
                ui.showToast(getLanguage() === 'ar' ? "⚠️ لم يتم العثور على موقع بهذا العنوان، يرجى تحريك الخريطة يدوياً" : "⚠️ Location not found. Please locate manually on map.", "warning");
            }
        } catch (err) {
            console.error('Geocoding search failed:', err);
            ui.showToast(getLanguage() === 'ar' ? "❌ فشل الاتصال بخدمة البحث" : "❌ Location search failed.", "error");
        } finally {
            searchBtn.textContent = origText;
            searchBtn.disabled = false;
        }
    }

    searchBtn.addEventListener('click', performAddressSearch);
    searchIn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            performAddressSearch();
        }
    });

    locateBtn.addEventListener('click', () => {
        locateBtn.disabled = true;
        const originalText = locateBtn.textContent;
        locateBtn.textContent = getLanguage() === 'ar' ? "⌛ جاري تحديث الموقع..." : "⌛ Locating...";
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const lat = pos.coords.latitude;
                const lng = pos.coords.longitude;
                latIn.value = lat.toFixed(6);
                lngIn.value = lng.toFixed(6);
                if (mapInstance && markerInstance) {
                    markerInstance.setLatLng([lat, lng]);
                    mapInstance.setView([lat, lng], 16);
                }
                locateBtn.textContent = getLanguage() === 'ar' ? "✅ تم تحديد الموقع" : "✅ Located";
                locateBtn.disabled = false;
                setTimeout(() => { locateBtn.textContent = originalText; }, 2000);
            },
            (err) => {
                console.error(err);
                ui.showToast(getLanguage() === 'ar' ? "⚠️ تعذر جلب الموقع تلقائياً، يمكنك كتابة العنوان في خانة البحث أو تحديد المكان على الخريطة" : "⚠️ Unable to detect location. Please use search box or pick on map.", "warning");
                locateBtn.textContent = originalText;
                locateBtn.disabled = false;
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
    });

    setTimeout(() => {
        if (typeof L !== 'undefined') {
            const initialLat = parseFloat(latIn.value) || 24.7136;
            const initialLng = parseFloat(lngIn.value) || 46.6753;
            mapInstance = L.map(mapDiv).setView([initialLat, initialLng], 14);

            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '© OpenStreetMap contributors'
            }).addTo(mapInstance);

            markerInstance = L.marker([initialLat, initialLng], { draggable: true }).addTo(mapInstance);

            markerInstance.on('dragend', (e) => {
                const p = e.target.getLatLng();
                latIn.value = p.lat.toFixed(6);
                lngIn.value = p.lng.toFixed(6);
            });

            mapInstance.on('click', (e) => {
                markerInstance.setLatLng(e.latlng);
                latIn.value = e.latlng.lat.toFixed(6);
                lngIn.value = e.latlng.lng.toFixed(6);
            });

            const onInputSync = () => {
                const la = parseFloat(latIn.value);
                const ln = parseFloat(lngIn.value);
                if (!isNaN(la) && !isNaN(ln)) {
                    markerInstance.setLatLng([la, ln]);
                    mapInstance.panTo([la, ln]);
                }
            };
            latIn.addEventListener('change', onInputSync);
            lngIn.addEventListener('change', onInputSync);

            setTimeout(() => {
                mapInstance.invalidateSize();
            }, 300);
        }
    }, 150);

    const container = ui.createElement('div', [], { style: 'display: flex; flex-direction: column;' });
    container.appendChild(searchRow);
    container.appendChild(mapDiv);
    container.appendChild(helpP);
    return container;
}

function showAddBranchModal() {
    const form = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 1rem; min-width: 320px; max-width: 500px;' });

    const nameWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
    nameWrap.appendChild(ui.createElementWithText('label', t('branch_modal_name'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
    const nameIn = ui.createElement('input', ['search-input'], { type: 'text', placeholder: getLanguage() === 'ar' ? 'مثال: فرع العليا' : 'e.g. Olaya Branch' });
    nameWrap.appendChild(nameIn);

    const addrWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
    addrWrap.appendChild(ui.createElementWithText('label', t('branch_modal_address'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
    const addrIn = ui.createElement('input', ['search-input'], { type: 'text', placeholder: getLanguage() === 'ar' ? 'شارع العليا، الرياض' : 'Olaya St, Riyadh' });
    addrWrap.appendChild(addrIn);

    const latWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
    latWrap.appendChild(ui.createElementWithText('label', t('branch_modal_lat'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
    const latIn = ui.createElement('input', ['search-input'], { type: 'number', step: 'any', value: '24.7136' });
    latWrap.appendChild(latIn);

    const lngWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
    lngWrap.appendChild(ui.createElementWithText('label', t('branch_modal_lng'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
    const lngIn = ui.createElement('input', ['search-input'], { type: 'number', step: 'any', value: '46.6753' });
    lngWrap.appendChild(lngIn);

    const coordsRow = ui.createElement('div', [], { style: 'display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;' });
    coordsRow.appendChild(latWrap);
    coordsRow.appendChild(lngWrap);

    const locateBtn = ui.createElementWithText('button', t('branch_modal_locate_btn'), ['btn', 'btn-secondary'], { type: 'button', style: 'margin-top: 0.25rem; display: flex; align-items: center; justify-content: center; gap: 0.5rem;' });
    const mapPickerWrapper = attachBranchInteractiveMapPicker(latIn, lngIn, locateBtn);

    const baseLabel = ui.createElement('label', ['switch-container'], { style: 'margin-top: 0.5rem;' });
    const baseInput = ui.createElement('input', ['switch-input'], { type: 'checkbox' });
    baseLabel.appendChild(baseInput);
    baseLabel.appendChild(ui.createElement('span', ['switch-slider']));
    baseLabel.appendChild(ui.createElementWithText('span', t('branch_modal_base'), [], { style: 'font-size: 0.85rem;' }));

    form.appendChild(nameWrap);
    form.appendChild(addrWrap);
    form.appendChild(coordsRow);
    form.appendChild(locateBtn);
    form.appendChild(mapPickerWrapper);
    form.appendChild(baseLabel);

    ui.showModal(t('branch_modal_add_title'), form, [
        {
            text: t('save'),
            type: 'success',
            closeOnClick: false,
            onClick: async () => {
                const name = nameIn.value.trim();
                const address = addrIn.value.trim();
                const latVal = latIn.value.trim();
                const lngVal = lngIn.value.trim();

                let isValid = true;
                if (!name) {
                    ui.setInputInvalid(nameIn, getLanguage() === 'ar' ? 'الاسم مطلوب' : 'Name is required');
                    isValid = false;
                }
                if (!address) {
                    ui.setInputInvalid(addrIn, getLanguage() === 'ar' ? 'العنوان مطلوب' : 'Address is required');
                    isValid = false;
                }
                if (!latVal || isNaN(parseFloat(latVal))) {
                    ui.setInputInvalid(latIn, getLanguage() === 'ar' ? 'خط العرض غير صحيح' : 'Invalid latitude');
                    isValid = false;
                }
                if (!lngVal || isNaN(parseFloat(lngVal))) {
                    ui.setInputInvalid(lngIn, getLanguage() === 'ar' ? 'خط الطول غير صحيح' : 'Invalid longitude');
                    isValid = false;
                }

                if (!isValid) return;

                const latitude = parseFloat(latVal);
                const longitude = parseFloat(lngVal);
                const base = baseInput.checked;

                // Optimistic add
                const tempBranch = { id: 'temp-' + Date.now(), name, address, latitude, longitude, base };
                getBranches().push(tempBranch);
                renderActiveTab();
                ui.closeModal();

                try {
                    await apiFetch('/api/v1/locations', {
                        method: 'POST',
                        body: JSON.stringify({ name, address, latitude, longitude, base })
                    });
                    ui.showToast(getLanguage() === 'ar' ? 'تمت إضافة الفرع بنجاح' : 'Branch added successfully', 'success');
                    await refreshBranches();
                    if (getActiveTab() === 'branches') renderActiveTab();
                } catch (err) {
                    console.error('Failed to add branch:', err);
                    setBranches(getBranches().filter(b => b.id !== tempBranch.id));
                    renderActiveTab();
                    ui.showToast((getLanguage() === 'ar' ? 'فشل إضافة الفرع: ' : 'Failed to add branch: ') + err.message, 'error');
                }
            }
        },
        { text: t('cancel'), type: 'secondary', onClick: ui.closeModal }
    ]);
}

function showEditBranchModal(b) {
    const form = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 1rem; min-width: 320px; max-width: 500px;' });

    const nameWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
    nameWrap.appendChild(ui.createElementWithText('label', t('branch_modal_name'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
    const nameIn = ui.createElement('input', ['search-input'], { type: 'text', value: b.name });
    nameWrap.appendChild(nameIn);

    const addrWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
    addrWrap.appendChild(ui.createElementWithText('label', t('branch_modal_address'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
    const addrIn = ui.createElement('input', ['search-input'], { type: 'text', value: b.address });
    addrWrap.appendChild(addrIn);

    const latWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
    latWrap.appendChild(ui.createElementWithText('label', t('branch_modal_lat'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
    const latIn = ui.createElement('input', ['search-input'], { type: 'number', step: 'any', value: b.latitude });
    latWrap.appendChild(latIn);

    const lngWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
    lngWrap.appendChild(ui.createElementWithText('label', t('branch_modal_lng'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
    const lngIn = ui.createElement('input', ['search-input'], { type: 'number', step: 'any', value: b.longitude });
    lngWrap.appendChild(lngIn);

    const coordsRow = ui.createElement('div', [], { style: 'display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;' });
    coordsRow.appendChild(latWrap);
    coordsRow.appendChild(lngWrap);

    const locateBtn = ui.createElementWithText('button', t('branch_modal_locate_btn'), ['btn', 'btn-secondary'], { type: 'button', style: 'margin-top: 0.25rem; display: flex; align-items: center; justify-content: center; gap: 0.5rem;' });
    const mapPickerWrapper = attachBranchInteractiveMapPicker(latIn, lngIn, locateBtn);

    const baseLabel = ui.createElement('label', ['switch-container'], { style: 'margin-top: 0.5rem;' });
    const baseInput = ui.createElement('input', ['switch-input'], { type: 'checkbox', checked: b.base ? 'checked' : '' });
    baseLabel.appendChild(baseInput);
    baseLabel.appendChild(ui.createElement('span', ['switch-slider']));
    baseLabel.appendChild(ui.createElementWithText('span', t('branch_modal_base'), [], { style: 'font-size: 0.85rem;' }));

    form.appendChild(nameWrap);
    form.appendChild(addrWrap);
    form.appendChild(coordsRow);
    form.appendChild(locateBtn);
    form.appendChild(mapPickerWrapper);
    form.appendChild(baseLabel);

    ui.showModal(t('branch_modal_edit_title'), form, [
        {
            text: t('save'),
            type: 'success',
            closeOnClick: false,
            onClick: async () => {
                const name = nameIn.value.trim();
                const address = addrIn.value.trim();
                const latVal = latIn.value.trim();
                const lngVal = lngIn.value.trim();

                let isValid = true;
                if (!name) {
                    ui.setInputInvalid(nameIn, getLanguage() === 'ar' ? 'الاسم مطلوب' : 'Name is required');
                    isValid = false;
                }
                if (!address) {
                    ui.setInputInvalid(addrIn, getLanguage() === 'ar' ? 'العنوان مطلوب' : 'Address is required');
                    isValid = false;
                }
                if (!latVal || isNaN(parseFloat(latVal))) {
                    ui.setInputInvalid(latIn, getLanguage() === 'ar' ? 'خط العرض غير صحيح' : 'Invalid latitude');
                    isValid = false;
                }
                if (!lngVal || isNaN(parseFloat(lngVal))) {
                    ui.setInputInvalid(lngIn, getLanguage() === 'ar' ? 'خط الطول غير صحيح' : 'Invalid longitude');
                    isValid = false;
                }

                if (!isValid) return;

                const latitude = parseFloat(latVal);
                const longitude = parseFloat(lngVal);
                const base = baseInput.checked;

                // Optimistic edit
                const oldBranch = { ...b };
                b.name = name;
                b.address = address;
                b.latitude = latitude;
                b.longitude = longitude;
                b.base = base;
                renderActiveTab();
                ui.closeModal();

                try {
                    await apiFetch('/api/v1/locations', {
                        method: 'PUT',
                        body: JSON.stringify({ id: b.id, name, address, latitude, longitude, base })
                    });
                    ui.showToast(getLanguage() === 'ar' ? 'تم تحديث الفرع بنجاح' : 'Branch updated successfully', 'success');
                    await refreshBranches();
                    if (getActiveTab() === 'branches') renderActiveTab();
                } catch (err) {
                    console.error('Failed to update branch:', err);
                    Object.assign(b, oldBranch);
                    renderActiveTab();
                    ui.showToast((getLanguage() === 'ar' ? 'فشل تحديث الفرع: ' : 'Failed to update branch: ') + err.message, 'error');
                }
            }
        },
        { text: t('cancel'), type: 'secondary', onClick: ui.closeModal }
    ]);
}

function handleDeleteBranch(b) {
    const confirmMsg = getLanguage() === 'ar' 
        ? `هل أنت متأكد من حذف الفرع "${b.name}"؟`
        : `Are you sure you want to delete branch "${b.name}"?`;
        
    const body = ui.createElementWithText('p', confirmMsg);
    ui.showModal(
        getLanguage() === 'ar' ? 'تأكيد الحذف' : 'Confirm Delete',
        body,
        [
            {
                text: getLanguage() === 'ar' ? 'حذف' : 'Delete',
                type: 'danger',
                closeOnClick: false,
                onClick: async () => {
                    const originalBranches = [...getBranches()];
                    try {
                        setBranches(getBranches().filter(x => x.id !== b.id));
                        renderActiveTab();
                        ui.closeModal();
                        await apiFetch(`/api/v1/locations/${b.id}`, { method: 'DELETE' });
                        ui.showToast(getLanguage() === 'ar' ? 'تم حذف الفرع بنجاح' : 'Branch deleted successfully', 'success');
                        await refreshBranches();
                        if (getActiveTab() === 'branches') renderActiveTab();
                    } catch (err) {
                        console.error('Failed to delete branch:', err);
                        setBranches(originalBranches);
                        renderActiveTab();
                        ui.showToast((getLanguage() === 'ar' ? 'فشل حذف الفرع: ' : 'Failed to delete branch: ') + err.message, 'error');
                    }
                }
            },
            {
                text: t('cancel'),
                type: 'secondary',
                onClick: ui.closeModal
            }
        ]
    );
}

    return { refreshBranches, renderBranchesTab, showAddBranchModal, showEditBranchModal, handleDeleteBranch };
}
