let plants = [];
// ── TRACKER SORT STATE ─────────────────────────────────
let _plantSortState = null;
// ════════════════════════════════════════════════════════
// PEPPER TRACKER — CORE
// ════════════════════════════════════════════════════════

async function loadFromSupabase() {
    const events = await _supabase.from('plant_events').select('*')
        .order('data', { ascending: false }).order('id', { ascending: false });
    if (dbOk(events, 'Erro ao carregar eventos')) scEvents = events.data || [];
    const { data, error } = await _supabase
        .from('plants')
        .select('*')
        .order('sort_order', { ascending: true, nullsFirst: false })
        .order('id', { ascending: false });
    if (dbOk({ error }, 'Erro ao carregar plantas')) { plants = data; render(); }
}
async function savePlantOrder() {
    const updates = plants.map((p, i) =>
        _supabase.from('plants').update({ sort_order: i }).eq('id', p.id)
    );
    dbOk(await Promise.all(updates), 'Erro ao guardar a ordem');
}
function plantDragStart(e, plantId) {
    e.stopPropagation();
    e.preventDefault();
    const container = document.getElementById('plantList');
    const srcEl = e.currentTarget.closest('.plant-sortable');
    if (!srcEl) return;

    const ghost = srcEl.cloneNode(true);
    ghost.style.cssText = `
        position:fixed; z-index:9000; pointer-events:none; opacity:0.88;
        width:${srcEl.offsetWidth}px; border-radius:12px;
        box-shadow:0 8px 32px rgba(0,0,0,0.28); transition:none;
        background:var(--bg-card); border:2px solid var(--green);
    `;
    document.body.appendChild(ghost);
    const rect = srcEl.getBoundingClientRect();
    const offsetY = e.clientY - rect.top;
    ghost.style.left = rect.left + 'px';
    ghost.style.top  = rect.top  + 'px';
    srcEl.style.opacity = '0.35';
    srcEl.style.pointerEvents = 'none';
    _plantSortState = { plantId, srcEl, ghost, offsetY, container };
    document.addEventListener('pointermove', _plantSortMove, { passive: false });
    document.addEventListener('pointerup',   _plantSortEnd,  { once: true });
}
function _plantSortMove(e) {
    e.preventDefault();
    if (!_plantSortState) return;
    const { ghost, offsetY, container, srcEl } = _plantSortState;
    const y = e.clientY;
    ghost.style.top = (y - offsetY) + 'px';
    const items = [...container.querySelectorAll('.plant-sortable')].filter(el => el !== srcEl);
    let target = null, insertBefore = true;
    for (const el of items) {
        const r = el.getBoundingClientRect();
        if (y >= r.top && y <= r.bottom) {
            target = el; insertBefore = y < r.top + r.height / 2; break;
        }
    }
    container.querySelectorAll('.plant-drop-line').forEach(l => l.remove());
    if (target) {
        const line = document.createElement('div');
        line.className = 'plant-drop-line';
        line.style.cssText = 'height:3px;background:var(--green);border-radius:2px;margin:2px 0;transition:none';
        if (insertBefore) target.before(line);
        else target.after(line);
        _plantSortState.target = target;
        _plantSortState.insertBefore = insertBefore;
    } else {
        _plantSortState.target = null;
    }
}
async function _plantSortEnd(e) {
    document.removeEventListener('pointermove', _plantSortMove);
    if (!_plantSortState) return;
    const { plantId, srcEl, ghost, container, target, insertBefore } = _plantSortState;
    _plantSortState = null;
    ghost.remove();
    container.querySelectorAll('.plant-drop-line').forEach(l => l.remove());
    srcEl.style.opacity = '';
    srcEl.style.pointerEvents = '';
    if (!target) return;

    // Only reorder active (non-archived) plants
    const activePlants  = plants.filter(p => !p.archived);
    const archivedPlants = plants.filter(p => p.archived);
    const fromIdx = activePlants.findIndex(p => p.id === plantId);
    const toId    = parseInt(target.dataset.plantId);
    let   toIdx   = activePlants.findIndex(p => p.id === toId);
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;
    const [moved] = activePlants.splice(fromIdx, 1);
    toIdx = activePlants.findIndex(p => p.id === toId);
    if (insertBefore) activePlants.splice(toIdx, 0, moved);
    else              activePlants.splice(toIdx + 1, 0, moved);

    plants = [...activePlants, ...archivedPlants];
    render();
    await savePlantOrder();
}
function updateQtyLabel() {
    const stage = document.getElementById('stage').value;
    const label = document.getElementById('labelQty');
    const hc    = document.getElementById('harvestInputContainer');
    if (stage === 'Germinação') {
        label.innerText = 'Sementes';
        hc.style.display = 'none';
    } else if (stage === 'Plantação') {
        label.innerText = 'Nº Plantas';
        hc.style.display = 'none';
    } else {
        label.innerText = 'Plantas Vivas';
        hc.style.display = '';
        renderHarvestInputs('quantity', 'individualPlantsContainer', 'harvest-plant-input');
    }
}
function renderHarvestInputs(qtyId, containerId, cls) {
    const num       = parseInt(document.getElementById(qtyId).value) || 0;
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = '';
    document.getElementById('totalHarvestCalc').innerText = '0';
    for (let i = 1; i <= num; i++) {
        container.innerHTML += `
            <div>
                <label style="font-size:9px;color:var(--text-faint);display:block;text-align:center;margin-bottom:2px">P${i}</label>
                <input type="number" class="${cls}" data-index="${i}" placeholder="0"
                    oninput="calculateTotalHarvest(this)"
                    style="font-size:12px;padding:6px;height:36px">
            </div>`;
    }
}
function calculateTotalHarvest(input) {
    const area = input.closest('.incard-form, #harvestInputContainer');
    const total = [...area.querySelectorAll('input[class*="harvest"]')]
        .reduce((sum, i) => sum + (parseInt(i.value) || 0), 0);
    area.querySelector('[id^="total-harvest-display-"], #totalHarvestCalc').innerText = total;
}
function readFruits(selector) {
    return [...document.querySelectorAll(selector)].map(i => Math.max(0, parseInt(i.value) || 0));
}
// ── IN-CARD FORMS (ADVANCE + EDIT) ────────────────────

function openInCardForm(id, type, historyId = null) {
    const p    = plants.find(x => x.id == id);
    const area = document.getElementById(`in-card-area-${id}`);
    area.classList.remove('hidden');

    let title = '', defaultQty = p.quantity;
    let defaultDate = new Date().toISOString().split('T')[0];
    let action = '', isHarvest = false, minDateStr = '';

    let editFruits = [], editWeight = '';
    if (type === 'next') {
        const nextStage = p.stage === 'Germinação' ? 'Plantação' : 'Colheita';
        isHarvest   = nextStage === 'Colheita';
        title       = p.stage === 'Colheita' ? 'Nova Colheita' : `Avançar → ${nextStage}`;
        action      = `submitNextStage(${id}, '${nextStage}')`;
        minDateStr  = p.lastUpdated;
    } else {
        const hIndex = p.history.findIndex(h => h.id === historyId);
        const hItem  = p.history[hIndex];
        isHarvest    = historyType(hItem) === 'colheita';
        title        = 'Corrigir Etapa';
        defaultQty   = historyQty(hItem);
        defaultDate  = hItem.date;
        action       = `submitHistoryEdit(${id}, ${historyId})`;
        if (isHarvest) { editFruits = historyFruits(hItem); editWeight = hItem.peso_g || ''; }
        if (hIndex > 0) minDateStr = p.history[hIndex - 1].date;
    }

    area.innerHTML = `
        <div class="incard-form">
            <div style="font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:var(--text-muted);margin-bottom:12px">${title}</div>
            <div class="form-grid-2" style="margin-bottom:10px">
                <div class="${isHarvest ? 'hidden' : ''}">
                    <label class="field-label">Quantidade</label>
                    <input type="number" id="incard-qty-${id}" value="${defaultQty}" style="height:40px;font-size:13px">
                </div>
                <div>
                    <label class="field-label">Data</label>
                    <input type="date" id="incard-date-${id}" value="${defaultDate}"
                        ${minDateStr ? `min="${minDateStr}"` : ''}
                        style="height:40px;font-size:13px">
                </div>
            </div>
            <div id="incard-harvest-area-${id}" class="${isHarvest ? '' : 'hidden'}" style="margin-bottom:10px">
                <label class="field-label" style="color:var(--orange)">Frutos por planta</label>
                <div id="incard-harvest-grid-${id}" style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:8px 0"></div>
                <input type="number" min="0" id="incard-weight-${id}" value="${editWeight}" placeholder="Peso total (g)" style="margin-bottom:8px;height:36px;font-size:12px">
                <div style="font-size:10px;font-weight:700;background:var(--orange-bg);color:var(--orange);padding:8px 12px;border-radius:8px;display:flex;justify-content:space-between;border:1px solid #f0b070">
                    <span>TOTAL</span><span id="total-harvest-display-${id}">0</span>
                </div>
            </div>
            <div style="display:flex;gap:8px">
                <button onclick="${action}" class="btn-primary" style="padding:10px;font-size:12px">Confirmar</button>
                <button onclick="document.getElementById('in-card-area-${id}').classList.add('hidden')"
                    class="btn-ghost" style="font-size:12px;padding:10px">Cancelar</button>
            </div>
        </div>`;

    if (isHarvest) {
        const grid = document.getElementById(`incard-harvest-grid-${id}`);
        grid.innerHTML = '';
        const numPlants = editFruits.length || p.quantity;
        for (let i = 1; i <= numPlants; i++) {
            grid.innerHTML += `
                <input type="number" min="0" class="incard-harvest-input" placeholder="P${i}"
                    value="${editFruits[i - 1] ?? ''}" oninput="calculateTotalHarvest(this)"
                    style="background:var(--orange-bg);border:1px solid #f0b070;border-radius:8px;
                           padding:4px;height:34px;text-align:center;font-size:12px;width:100%">`;
        }
        if (type === 'edit') {
            document.getElementById(`total-harvest-display-${id}`).innerText = editFruits.reduce((a, b) => a + b, 0);
        }
    }
}
async function submitNextStage(id, nextStage) {
    const p    = plants.find(x => x.id == id);
    const date = document.getElementById(`incard-date-${id}`).value;
    if (!date) return alert('Indica a data!');

    // Numa nova colheita é permitido repetir a data da anterior
    const repeatHarvest = p.stage === 'Colheita';
    if (repeatHarvest ? date < p.lastUpdated : date <= p.lastUpdated)
        return alert(`⚠️ A data (${date}) tem de ser posterior à etapa anterior (${p.lastUpdated})!`);

    const entry = { id: Date.now(), date };
    if (nextStage === 'Colheita') {
        entry.tipo   = 'colheita';
        entry.frutos = readFruits(`#incard-harvest-grid-${id} input`);
        entry.peso_g = parseInt(document.getElementById(`incard-weight-${id}`).value) || 0;
    } else {
        entry.tipo = 'plantacao';
        entry.qty  = parseInt(document.getElementById(`incard-qty-${id}`).value) || 0;
        if (entry.qty > p.quantity) return alert('⚠️ Não podes plantar mais do que germinou!');
    }
    entry.text = '';

    const res = await _supabase.from('plants').update(plantFromHistory([...p.history, entry])).eq('id', id);
    if (dbOk(res, 'Erro ao guardar')) loadFromSupabase();
}
async function submitHistoryEdit(pId, hId) {
    const p       = plants.find(x => x.id == pId);
    const newDate = document.getElementById(`incard-date-${pId}`).value;
    const index   = p.history.findIndex(h => h.id === hId);
    const prev    = p.history[index - 1];
    const next    = p.history[index + 1];
    if (!newDate) return alert('Indica a data!');
    if ((prev && newDate < prev.date) || (next && newDate > next.date))
        return alert('⚠️ A data tem de ficar entre o registo anterior e o seguinte!');

    const tipo  = historyType(p.history[index]);
    const entry = { ...p.history[index], tipo, date: newDate };
    if (tipo === 'colheita') {
        entry.frutos = readFruits(`#incard-harvest-grid-${pId} input`);
        entry.peso_g = parseInt(document.getElementById(`incard-weight-${pId}`).value) || 0;
    }
    else entry.qty = parseInt(document.getElementById(`incard-qty-${pId}`).value) || 0;

    const history = [...p.history];
    history[index] = entry;

    const res = await _supabase.from('plants').update(plantFromHistory(history)).eq('id', pId);
    if (dbOk(res, 'Erro ao guardar')) loadFromSupabase();
}
// ── CRUD ──────────────────────────────────────────────

async function handleAction() {
    const variety = document.getElementById('variety').value.trim();
    const qty     = parseInt(document.getElementById('quantity').value) || 0;
    const date    = document.getElementById('startDate').value;
    const stage   = document.getElementById('stage').value;
    if (!variety) return alert('Indica a variedade!');

    if (!date) return alert('Indica a data!');

    const entry = { id: Date.now(), date, text: '' };
    if (stage === 'Colheita') {
        entry.tipo   = 'colheita';
        entry.frutos = readFruits('.harvest-plant-input');
        entry.peso_g = parseInt(document.getElementById('harvestWeight').value) || 0;
        if (!entry.frutos.length) return alert('Indica o número de plantas!');
    } else {
        entry.tipo = stage === 'Plantação' ? 'plantacao' : 'germinacao';
        entry.qty  = qty;
    }

    const match   = CATALOGO.find(p => p.nome.toLowerCase() === variety.toLowerCase());
    const payload = {
        variety,
        imgUrl:   match ? match.img : IMG_DEFAULT,
        archived: false,
        ...plantFromHistory([entry])
    };

    const res = await _supabase.from('plants').insert([payload]);
    if (!dbOk(res, 'Erro ao gravar')) return;
    resetForm();
    loadFromSupabase();
}
function render() {
    const list    = document.getElementById('plantList');
    const archive = document.getElementById('archiveList');
    const open = new Map([...document.querySelectorAll('details[data-plant-id]')].map(d => [d.dataset.plantId, d.open]));
    list.innerHTML = ''; archive.innerHTML = '';
    let activeIdx = 0, archiveIdx = 0;

    plants.forEach(p => {
        const days       = calculateDays(p.startDate, new Date());
        const stageColor = p.stage === 'Colheita' ? 'badge-orange' : 'badge-green';

        const historyHTML = p.history.map(h => `
            <div class="timeline-item">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;opacity:0.65">
                    <span style="font-family:'DM Mono',monospace;font-size:10px;font-weight:600">${h.date}</span>
                    <div style="display:flex;gap:10px">
                        <span onclick="openInCardForm(${p.id}, 'edit', ${h.id})"
                            style="cursor:pointer;font-size:10px;font-weight:700;color:#26c800">Editar</span>
                        <span onclick="deleteHistory(${p.id}, ${h.id})"
                            style="cursor:pointer;font-size:10px;font-weight:700;color:var(--red)">Apagar</span>
                    </div>
                </div>
                <div class="timeline-text">${h.text}</div>
            </div>`).join('');

        const cardInner = `
            <div class="plant-card ${p.archived ? 'archived' : ''} fade-in" style="border-top-left-radius:0;border-top-right-radius:0;border-top:none;margin-top:0">
                <div style="display:flex;gap:14px;align-items:center;margin-bottom:14px">
                    <div class="plant-img-wrap">
                        <img src="${p.imgUrl}" onerror="this.src='${IMG_DEFAULT}'">
                    </div>
                    <div style="flex:1">
                        <div style="font-family:'Lora',serif;font-size:16px;font-weight:700">${p.variety}</div>
                        <div style="font-size:11px;color:var(--text-muted);margin-top:3px;font-weight:600">${p.quantity} unid.${p.stage === 'Colheita' ? ` · ${p.history.filter(h => historyType(h) === 'colheita').flatMap(historyFruits).reduce((a, b) => a + b, 0)} frutos no total` : ''}</div>
                    </div>
                    ${!p.archived
                        ? `<button onclick="openInCardForm(${p.id}, 'next')" class="btn-primary"
                               style="flex:0;padding:9px 14px;font-size:11px;white-space:nowrap">${p.stage === 'Colheita' ? '+ Colheita' : 'Próxima →'}</button>`
                        : ''}
                </div>
                <div id="in-card-area-${p.id}" class="hidden"></div>
                <div style="border-top:1px solid var(--border);padding-top:12px;margin-top:4px">${historyHTML}</div>
                <div style="display:flex;justify-content:space-between;margin-top:12px;padding-top:10px;border-top:1px solid var(--border)">
                    <button onclick="deletePlant(${p.id})"
                        style="background:none;border:none;cursor:pointer;font-size:11px;font-weight:600;color:var(--text-faint)"
                        onmouseover="this.style.color='var(--red)'"
                        onmouseout="this.style.color='var(--text-faint)'">Eliminar</button>
                    <button onclick="toggleArchive(${p.id})"
                        style="background:none;border:none;cursor:pointer;font-size:11px;font-weight:600;color:var(--text-muted)">
                        ${p.archived ? '📤 Restaurar' : '📥 Arquivar'}</button>
                </div>
            </div>`;

        const isFirst = p.archived ? archiveIdx === 0 : activeIdx === 0;
        const dragHandle = !p.archived ? `
            <span class="tray-drag-handle" title="Arrastar para reordenar"
                onpointerdown="plantDragStart(event, ${p.id})"
                onclick="event.stopPropagation();event.preventDefault()">⠿</span>` : '';
        const card = `
            <details class="collapsible-section ${!p.archived ? 'plant-sortable' : ''}" data-plant-id="${p.id}" ${isFirst ? 'open' : ''}>
                <summary class="collapsible-header">
                    <div style="display: flex; align-items: center; gap: 8px;">
                        ${dragHandle}
                        <div style="display: flex; flex-direction: column; align-items: flex-start;">
                            <span style="font-family:'Lora',serif;font-size:14px;font-weight:700;color:var(--text);text-transform:none;letter-spacing:0">${p.variety}</span>
                            <span class="badge badge-muted badge-tracker">${p.startDate}</span>
                        </div>
                    </div>
                    <div style="display:flex;gap:8px;align-items:center">
                        <span class="badge ${stageColor}">${p.stage}</span>
                        <span class="badge badge-muted">${days}d</span>
                        <span class="collapsible-arrow">▾</span>
                    </div>
                </summary>
                ${cardInner}
            </details>`;

        if (p.archived) { archive.innerHTML += card; archiveIdx++; }
        else            { list.innerHTML    += card; activeIdx++; }
    });

    document.getElementById('archiveCount').innerText =
        `(${document.getElementById('archiveList').childElementCount})`;

    document.querySelectorAll('details[data-plant-id]').forEach(d => {
        if (open.has(d.dataset.plantId)) d.open = open.get(d.dataset.plantId);
        const p = plants.find(x => x.id == d.dataset.plantId);
        d.querySelector('.plant-card').insertAdjacentHTML('beforeend', scCardHTML(p));
    });
    scLoadPhotos();
}
function resetForm() {
    document.getElementById('variety').value  = '';
    document.getElementById('harvestWeight').value = '';
    document.getElementById('quantity').value = '1';
    document.getElementById('startDate').valueAsDate = new Date();
    document.getElementById('stage').value    = 'Germinação';
    document.getElementById('cancelBtn').style.display = 'none';
    document.getElementById('formTitle').innerText     = 'Novo Registo';
    updateQtyLabel();
}
async function deleteHistory(pId, hId) {
    const p = plants.find(x => x.id == pId);
    if (p.history.length === 1) return alert('Este é o único registo. Usa "Eliminar" para apagar a planta.');
    if (!confirm('Apagar registo?')) return;
    const history = p.history.filter(h => h.id !== hId);
    const res = await _supabase.from('plants').update(plantFromHistory(history)).eq('id', pId);
    if (dbOk(res, 'Erro ao apagar')) loadFromSupabase();
}
async function deletePlant(id) {
    if (!confirm('Apagar permanentemente?')) return;
    const fotos = scEvents.filter(e => e.plant_id === id && e.foto_path).map(e => e.foto_path);
    const res = await _supabase.from('plants').delete().eq('id', id);
    if (!dbOk(res, 'Erro ao apagar')) return;
    if (fotos.length) await _supabase.storage.from('plant-photos').remove(fotos);
    loadFromSupabase();
}
async function toggleArchive(id) {
    const p = plants.find(x => x.id == id);
    const res = await _supabase.from('plants').update({ archived: !p.archived }).eq('id', id);
    if (dbOk(res, 'Erro ao arquivar')) loadFromSupabase();
}
