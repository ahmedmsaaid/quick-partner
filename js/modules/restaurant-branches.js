/**
 * Extracted from restaurant.js (Refactor Phase D2 Branches)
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
                streetName: loc.streetName || '',
                floorNumber: loc.floorNumber || '',
                apartmentNumber: loc.apartmentNumber || '',
                landmark: loc.landmark || '',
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
    const isAr = getLanguage() === 'ar';
    const branchesList = getBranches();
    const wrapper = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 1rem; width: 100%;' });

    // Top Bar with Add Branch Button (Limited to 1 branch currently)
    const topBar = ui.createElement('div', [], { style: 'display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap;' });
    if (branchesList.length === 0) {
        topBar.style.justifyContent = 'flex-end';
        const addBtn = ui.createElementWithText('button', t('branch_add_btn'), ['btn', 'btn-primary']);
        addBtn.addEventListener('click', () => showAddBranchModal());
        topBar.appendChild(addBtn);
    } else {
        const limitNotice = ui.createElementWithText(
            'div',
            isAr
                ? 'حالياً مسموح بفرع واحد فقط — يمكنك تعديل بيانات الفرع الحالي.'
                : 'Currently limited to 1 branch — you can edit your existing branch.',
            ['text-secondary'],
            { style: 'font-size: 0.85rem; padding: 0.5rem 0.85rem; background: var(--bg-surface, rgba(0,0,0,0.03)); border: 1px solid var(--border-color); border-radius: 8px;' }
        );
        topBar.appendChild(limitNotice);
    }
    wrapper.appendChild(topBar);

    // Card Grid Container
    const grid = ui.createElement('div', ['analytics-grid'], { style: 'margin-top: 1rem; display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1.5rem; width: 100%;' });

    if (branchesList.length === 0) {
        const emptyState = ui.createElement('div', ['glass-panel'], { style: 'text-align: center; padding: 3rem 1.5rem; width: 100%; grid-column: 1 / -1;' });
        emptyState.appendChild(ui.createElementWithText('h3', t('branch_empty_title'), [], { style: 'margin-bottom: 0.5rem; font-size: 1.25rem;' }));
        emptyState.appendChild(ui.createElementWithText('p', t('branch_empty_desc'), ['text-secondary'], { style: 'font-size: 0.85rem;' }));
        grid.appendChild(emptyState);
    } else {
        const activeBranch = branchesList.find(x => x.base) || branchesList[0];
        [activeBranch].forEach(b => {
            const card = ui.createElement('div', ['summary-card'], { style: 'display: flex; flex-direction: column; justify-content: space-between; min-height: 180px; position: relative; overflow: hidden;' });

            const content = ui.createElement('div');

            // Branch Name
            const nameRow = ui.createElement('div', [], { style: 'display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.5rem;' });
            nameRow.appendChild(ui.createElementWithText('strong', b.name || (isAr ? 'فرع بدون اسم' : 'Unnamed Branch'), [], { style: 'font-size: 1.1rem;' }));

            if (b.base) {
                nameRow.appendChild(ui.createElementWithText('span', isAr ? 'الرئيسي' : 'Base', ['badge', 'badge-success']));
            }
            content.appendChild(nameRow);

            // Address & structured details
            if (b.address) {
                content.appendChild(ui.createElementWithText('p', b.address, ['text-secondary'], { style: 'font-size: 0.85rem; margin-bottom: 0.35rem; line-height: 1.4;' }));
            }
            const detailParts = [];
            if (b.streetName) detailParts.push((isAr ? 'شارع: ' : 'Street: ') + b.streetName);
            if (b.floorNumber) detailParts.push((isAr ? 'الدور: ' : 'Floor: ') + b.floorNumber);
            if (b.apartmentNumber) detailParts.push((isAr ? 'رقم الوحدة/الشقة: ' : 'Unit/Apt: ') + b.apartmentNumber);
            if (b.landmark) detailParts.push((isAr ? 'علامة مميزة: ' : 'Landmark: ') + b.landmark);
            if (detailParts.length > 0) {
                content.appendChild(ui.createElementWithText('p', detailParts.join(' • '), ['text-muted'], { style: 'font-size: 0.8rem; margin-bottom: 0.5rem; line-height: 1.4;' }));
            }

            // Coordinates
            content.appendChild(ui.createElementWithText('div', `Lat: ${Number(b.latitude || 0).toFixed(5)} | Lng: ${Number(b.longitude || 0).toFixed(5)}`, [], { style: 'font-size: 0.75rem; color: var(--text-muted); font-family: monospace; margin-bottom: 1rem;' }));

            card.appendChild(content);

            // Action Buttons
            const actions = ui.createElement('div', [], { style: 'display: flex; gap: 0.5rem; border-top: 1px solid var(--border-color); padding-top: 0.75rem; margin-top: auto;' });

            const editBtn = ui.createElementWithText('button', t('rest_menu_btn_edit'), ['btn', 'btn-secondary', 'btn-sm']);
            editBtn.addEventListener('click', () => showEditBranchModal(b));

            const deleteBtn = ui.createElementWithText('button', isAr ? 'حذف' : 'Delete', ['btn', 'btn-danger', 'btn-sm']);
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
        placeholder: getLanguage() === 'ar' ? 'اكتب اسم المدينة، الحي، أو الشارع للذهاب إليه...' : 'Type city, street or address name...',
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
    const helpP = ui.createElementWithText('p', getLanguage() === 'ar' ? 'يمكنك استخدام البحث أعلاه، أو سحب العلامة على الخريطة لتحديد المكان بوضوح.' : 'Use search above, or click/drag the marker on the map to set exact location.', [], {
        style: 'font-size: 0.78rem; color: var(--text-muted, #666); margin-bottom: 0.5rem;'
    });

    let mapInstance = null;
    let markerInstance = null;

    async function performAddressSearch() {
        const query = searchIn.value.trim();
        if (!query) return;

        searchBtn.disabled = true;
        const origText = searchBtn.textContent;
        searchBtn.textContent = getLanguage() === 'ar' ? "جاري البحث..." : "Searching...";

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
                ui.showToast(getLanguage() === 'ar' ? `تم الانتقال إلى: ${results[0].display_name.split(',')[0]}` : `Moved to: ${results[0].display_name.split(',')[0]}`, "success");
            } else {
                ui.showToast(getLanguage() === 'ar' ? "لم يتم العثور على موقع بهذا العنوان، يرجى تحريك الخريطة يدوياً" : "Location not found. Please locate manually on map.", "warning");
            }
        } catch (err) {
            console.error('Geocoding search failed:', err);
            ui.showToast(getLanguage() === 'ar' ? "فشل الاتصال بخدمة البحث" : "Location search failed.", "error");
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
        locateBtn.textContent = getLanguage() === 'ar' ? "جاري تحديث الموقع..." : "Locating...";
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
                locateBtn.textContent = getLanguage() === 'ar' ? "تم تحديد الموقع" : "Located";
                locateBtn.disabled = false;
                setTimeout(() => { locateBtn.textContent = originalText; }, 2000);
            },
            (err) => {
                console.error(err);
                ui.showToast(getLanguage() === 'ar' ? "تعذر جلب الموقع تلقائياً، يمكنك كتابة العنوان في خانة البحث أو تحديد المكان على الخريطة" : "Unable to detect location. Please use search box or pick on map.", "warning");
                locateBtn.textContent = originalText;
                locateBtn.disabled = false;
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
    });

    setTimeout(() => {
        if (typeof L !== 'undefined') {
            const initialLat = parseFloat(latIn.value) || 30.0444;
            const initialLng = parseFloat(lngIn.value) || 31.2357;
            mapInstance = L.map(mapDiv).setView([initialLat, initialLng], 14);

            L.tileLayer('https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', {
                subdomains: ['0', '1', '2', '3'],
                maxZoom: 20,
                attribution: 'Google Maps'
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
    const isAr = getLanguage() === 'ar';
    if (getBranches().length >= 1) {
        ui.showToast(isAr ? 'مسموح بإضافة فرع واحد فقط حالياً' : 'Only one branch is allowed currently', 'warning');
        return;
    }

    const form = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 1rem; min-width: 320px; max-width: 500px;' });

    const nameWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
    nameWrap.appendChild(ui.createElementWithText('label', t('branch_modal_name'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
    const nameIn = ui.createElement('input', ['search-input'], { type: 'text', placeholder: isAr ? 'مثال: الفرع الرئيسي' : 'e.g. Main Branch' });
    nameWrap.appendChild(nameIn);

    const addrWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
    addrWrap.appendChild(ui.createElementWithText('label', t('branch_modal_address'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
    const addrIn = ui.createElement('input', ['search-input'], { type: 'text', placeholder: isAr ? 'مثال: مدينة نصر، القاهرة' : 'e.g. Nasr City, Cairo' });
    addrWrap.appendChild(addrIn);

    const streetWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
    streetWrap.appendChild(ui.createElementWithText('label', isAr ? 'اسم الشارع *' : 'Street Name *', [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
    const streetIn = ui.createElement('input', ['search-input'], { type: 'text', placeholder: isAr ? 'مثال: شارع عباس العقاد' : 'e.g. Abbas El Akkad St' });
    streetWrap.appendChild(streetIn);

    const floorWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
    floorWrap.appendChild(ui.createElementWithText('label', isAr ? 'رقم الدور *' : 'Floor Number *', [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
    const floorIn = ui.createElement('input', ['search-input'], { type: 'text', placeholder: isAr ? 'مثال: 0 أو الأرضي' : 'e.g. 0 or Ground' });
    floorWrap.appendChild(floorIn);

    const aptWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
    aptWrap.appendChild(ui.createElementWithText('label', isAr ? 'رقم المحل / الوحدة *' : 'Unit / Apartment No. *', [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
    const aptIn = ui.createElement('input', ['search-input'], { type: 'text', placeholder: isAr ? 'مثال: 1' : 'e.g. 1' });
    aptWrap.appendChild(aptIn);

    const floorAptRow = ui.createElement('div', [], { style: 'display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;' });
    floorAptRow.appendChild(floorWrap);
    floorAptRow.appendChild(aptWrap);

    const landmarkWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
    landmarkWrap.appendChild(ui.createElementWithText('label', isAr ? 'علامة مميزة (اختياري)' : 'Landmark (Optional)', [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
    const landmarkIn = ui.createElement('input', ['search-input'], { type: 'text', placeholder: isAr ? 'مثال: بجوار سيتي ستارز' : 'e.g. Next to City Stars' });
    landmarkWrap.appendChild(landmarkIn);

    const latWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
    latWrap.appendChild(ui.createElementWithText('label', t('branch_modal_lat'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
    const latIn = ui.createElement('input', ['search-input'], { type: 'number', step: 'any', value: '30.0444' });
    latWrap.appendChild(latIn);

    const lngWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
    lngWrap.appendChild(ui.createElementWithText('label', t('branch_modal_lng'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
    const lngIn = ui.createElement('input', ['search-input'], { type: 'number', step: 'any', value: '31.2357' });
    lngWrap.appendChild(lngIn);

    const coordsRow = ui.createElement('div', [], { style: 'display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;' });
    coordsRow.appendChild(latWrap);
    coordsRow.appendChild(lngWrap);

    const locateBtn = ui.createElementWithText('button', t('branch_modal_locate_btn'), ['btn', 'btn-secondary'], { type: 'button', style: 'margin-top: 0.25rem; display: flex; align-items: center; justify-content: center; gap: 0.5rem;' });
    const mapPickerWrapper = attachBranchInteractiveMapPicker(latIn, lngIn, locateBtn);

    const baseLabel = ui.createElement('label', ['switch-container'], { style: 'margin-top: 0.5rem;' });
    const baseInput = ui.createElement('input', ['switch-input'], { type: 'checkbox', checked: 'checked' });
    baseLabel.appendChild(baseInput);
    baseLabel.appendChild(ui.createElement('span', ['switch-slider']));
    baseLabel.appendChild(ui.createElementWithText('span', t('branch_modal_base'), [], { style: 'font-size: 0.85rem;' }));

    form.appendChild(nameWrap);
    form.appendChild(addrWrap);
    form.appendChild(streetWrap);
    form.appendChild(floorAptRow);
    form.appendChild(landmarkWrap);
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
                const streetName = streetIn.value.trim();
                const floorNumber = floorIn.value.trim();
                const apartmentNumber = aptIn.value.trim();
                const landmark = landmarkIn.value.trim();
                const latVal = latIn.value.trim();
                const lngVal = lngIn.value.trim();

                let isValid = true;
                if (!name) {
                    ui.setInputInvalid(nameIn, isAr ? 'الاسم مطلوب' : 'Name is required');
                    isValid = false;
                }
                if (!address) {
                    ui.setInputInvalid(addrIn, isAr ? 'العنوان مطلوب' : 'Address is required');
                    isValid = false;
                }
                if (!streetName) {
                    ui.setInputInvalid(streetIn, isAr ? 'اسم الشارع مطلوب' : 'Street name is required');
                    isValid = false;
                }
                if (!floorNumber) {
                    ui.setInputInvalid(floorIn, isAr ? 'رقم الدور مطلوب' : 'Floor number is required');
                    isValid = false;
                }
                if (!apartmentNumber) {
                    ui.setInputInvalid(aptIn, isAr ? 'رقم المحل / الوحدة مطلوب' : 'Unit / apartment number is required');
                    isValid = false;
                }
                if (!latVal || isNaN(parseFloat(latVal))) {
                    ui.setInputInvalid(latIn, isAr ? 'خط العرض غير صحيح' : 'Invalid latitude');
                    isValid = false;
                }
                if (!lngVal || isNaN(parseFloat(lngVal))) {
                    ui.setInputInvalid(lngIn, isAr ? 'خط الطول غير صحيح' : 'Invalid longitude');
                    isValid = false;
                }

                if (!isValid) return;

                const latitude = parseFloat(latVal);
                const longitude = parseFloat(lngVal);
                const base = baseInput.checked;

                // Optimistic add
                const tempBranch = { id: 'temp-' + Date.now(), name, address, streetName, floorNumber, apartmentNumber, landmark, latitude, longitude, base };
                getBranches().push(tempBranch);
                renderActiveTab();
                ui.closeModal();

                try {
                    await apiFetch('/api/v1/locations', {
                        method: 'POST',
                        body: JSON.stringify({
                            name,
                            address,
                            streetName,
                            floorNumber,
                            apartmentNumber,
                            landmark: landmark || null,
                            latitude,
                            longitude,
                            base
                        })
                    });
                    ui.showToast(isAr ? 'تمت إضافة الفرع بنجاح' : 'Branch added successfully', 'success');
                    await refreshBranches();
                    if (getActiveTab() === 'branches') renderActiveTab();
                } catch (err) {
                    console.error('Failed to add branch:', err);
                    setBranches(getBranches().filter(b => b.id !== tempBranch.id));
                    renderActiveTab();
                    ui.showToast((isAr ? 'فشل إضافة الفرع: ' : 'Failed to add branch: ') + err.message, 'error');
                }
            }
        },
        { text: t('cancel'), type: 'secondary', onClick: ui.closeModal }
    ]);
}

function showEditBranchModal(b) {
    const isAr = getLanguage() === 'ar';
    const form = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 1rem; min-width: 320px; max-width: 500px;' });

    const nameWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
    nameWrap.appendChild(ui.createElementWithText('label', t('branch_modal_name'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
    const nameIn = ui.createElement('input', ['search-input'], { type: 'text', value: b.name || '' });
    nameWrap.appendChild(nameIn);

    const addrWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
    addrWrap.appendChild(ui.createElementWithText('label', t('branch_modal_address'), [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
    const addrIn = ui.createElement('input', ['search-input'], { type: 'text', value: b.address || '' });
    addrWrap.appendChild(addrIn);

    const streetWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
    streetWrap.appendChild(ui.createElementWithText('label', isAr ? 'اسم الشارع *' : 'Street Name *', [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
    const streetIn = ui.createElement('input', ['search-input'], { type: 'text', value: b.streetName || '' });
    streetWrap.appendChild(streetIn);

    const floorWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
    floorWrap.appendChild(ui.createElementWithText('label', isAr ? 'رقم الدور *' : 'Floor Number *', [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
    const floorIn = ui.createElement('input', ['search-input'], { type: 'text', value: b.floorNumber || '' });
    floorWrap.appendChild(floorIn);

    const aptWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
    aptWrap.appendChild(ui.createElementWithText('label', isAr ? 'رقم المحل / الوحدة *' : 'Unit / Apartment No. *', [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
    const aptIn = ui.createElement('input', ['search-input'], { type: 'text', value: b.apartmentNumber || '' });
    aptWrap.appendChild(aptIn);

    const floorAptRow = ui.createElement('div', [], { style: 'display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;' });
    floorAptRow.appendChild(floorWrap);
    floorAptRow.appendChild(aptWrap);

    const landmarkWrap = ui.createElement('div', [], { style: 'display: flex; flex-direction: column; gap: 0.35rem;' });
    landmarkWrap.appendChild(ui.createElementWithText('label', isAr ? 'علامة مميزة (اختياري)' : 'Landmark (Optional)', [], { style: 'font-weight: 600; font-size: 0.85rem;' }));
    const landmarkIn = ui.createElement('input', ['search-input'], { type: 'text', value: b.landmark || '' });
    landmarkWrap.appendChild(landmarkIn);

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
    form.appendChild(streetWrap);
    form.appendChild(floorAptRow);
    form.appendChild(landmarkWrap);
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
                const streetName = streetIn.value.trim();
                const floorNumber = floorIn.value.trim();
                const apartmentNumber = aptIn.value.trim();
                const landmark = landmarkIn.value.trim();
                const latVal = latIn.value.trim();
                const lngVal = lngIn.value.trim();

                let isValid = true;
                if (!name) {
                    ui.setInputInvalid(nameIn, isAr ? 'الاسم مطلوب' : 'Name is required');
                    isValid = false;
                }
                if (!address) {
                    ui.setInputInvalid(addrIn, isAr ? 'العنوان مطلوب' : 'Address is required');
                    isValid = false;
                }
                if (!streetName) {
                    ui.setInputInvalid(streetIn, isAr ? 'اسم الشارع مطلوب' : 'Street name is required');
                    isValid = false;
                }
                if (!floorNumber) {
                    ui.setInputInvalid(floorIn, isAr ? 'رقم الدور مطلوب' : 'Floor number is required');
                    isValid = false;
                }
                if (!apartmentNumber) {
                    ui.setInputInvalid(aptIn, isAr ? 'رقم المحل / الوحدة مطلوب' : 'Unit / apartment number is required');
                    isValid = false;
                }
                if (!latVal || isNaN(parseFloat(latVal))) {
                    ui.setInputInvalid(latIn, isAr ? 'خط العرض غير صحيح' : 'Invalid latitude');
                    isValid = false;
                }
                if (!lngVal || isNaN(parseFloat(lngVal))) {
                    ui.setInputInvalid(lngIn, isAr ? 'خط الطول غير صحيح' : 'Invalid longitude');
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
                b.streetName = streetName;
                b.floorNumber = floorNumber;
                b.apartmentNumber = apartmentNumber;
                b.landmark = landmark;
                b.latitude = latitude;
                b.longitude = longitude;
                b.base = base;
                renderActiveTab();
                ui.closeModal();

                try {
                    await apiFetch('/api/v1/locations', {
                        method: 'PUT',
                        body: JSON.stringify({
                            id: b.id,
                            name,
                            address,
                            streetName,
                            floorNumber,
                            apartmentNumber,
                            landmark: landmark || null,
                            latitude,
                            longitude,
                            base
                        })
                    });
                    ui.showToast(isAr ? 'تم تحديث الفرع بنجاح' : 'Branch updated successfully', 'success');
                    await refreshBranches();
                    if (getActiveTab() === 'branches') renderActiveTab();
                } catch (err) {
                    console.error('Failed to update branch:', err);
                    Object.assign(b, oldBranch);
                    renderActiveTab();
                    ui.showToast((isAr ? 'فشل تحديث الفرع: ' : 'Failed to update branch: ') + err.message, 'error');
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
                onClick: async () => {
                    ui.closeModal();
                    const originalBranches = [...getBranches()];
                    setBranches(getBranches().filter(x => x.id !== b.id));
                    renderActiveTab();

                    try {
                        await apiFetch(`/api/v1/locations/${b.id}`, {
                            method: 'DELETE'
                        });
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
