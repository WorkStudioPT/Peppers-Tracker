// ════════════════════════════════════════════════════════
// TABULEIROS — sincronizado com Supabase
// Usa imagens do CATALOGO em vez de emojis
// ════════════════════════════════════════════════════════

let tState = { seeds: [], trays: [] };
let tDrag  = {};
let tCellModal = {};
let tSelectedCatalogIdx = 0; // índice seleccionado no picker do catálogo
const T_COLORS = [
    '#e53e3e','#e8a020','#f6c90e','#5d9b3c','#27ae60','#2980b9',
    '#8e44ad','#e74c3c','#d35400','#16a085','#c0392b','#7f8c8d',
    '#ff6b9d','#a0522d','#1abc9c'
];
let tSelectedColor = '#5d9b3c';
let tCustomColor = null;
// ── SUPABASE: SEEDS ────────────────────────────────────

async function tLoadSeeds() {
    const { data, error } = await _supabase
        .from('tray_seeds')
        .select('*')
        .order('id', { ascending: true });
    if (dbOk({ error }, 'Erro ao carregar sementes') && data) {
        tState.seeds = data;
        tRenderSeeds();
        tRenderTrays();
    }
}
async function tAddSeedDB() {
    const name = document.getElementById('tSeedName').value.trim();
    if (!name) return;
    const selectedCatalog = CATALOGO[tSelectedCatalogIdx] || CATALOGO[0];
    const payload = {
        user_id: currentUserId,
        name:    name,
        variety: '',
        img:     selectedCatalog.img,
        color:   tSelectedColor
    };
    const { data, error } = await _supabase.from('tray_seeds').insert([payload]).select().single();
    if (error) return alert('Erro ao guardar semente: ' + error.message);
    tState.seeds.push(data);
    // Reset button in case it was in edit mode
    const btn = document.getElementById('tSeedAddBtn');
    if (btn) { btn.textContent = '+ Adicionar'; btn.onclick = tAddSeed; }
    tRenderSeeds();
    // Re-render trays but preserve open state (tRenderTrays already handles this)
    tRenderTrays();
    document.getElementById('tSeedName').value = '';
}
async function tDeleteSeed(id) {
    const { error } = await _supabase.from('tray_seeds').delete().eq('id', id);
    if (error) return alert('Erro ao apagar semente: ' + error.message);
    tState.seeds = tState.seeds.filter(s => s.id !== id);
    tRenderSeeds();
    tRenderTrays();
}
function tEditSeed(id) {
    const s = tState.seeds.find(s => s.id === id);
    if (!s) return;
    // Fill the "Nova Semente" form with the seed data for editing
    document.getElementById('tSeedName').value = s.name;
    tSelectedCatalogIdx = CATALOGO.findIndex(c => c.img === s.img);
    if (tSelectedCatalogIdx < 0) tSelectedCatalogIdx = 0;
    tSelectedColor = s.color;
    tCustomColor   = T_COLORS.includes(s.color) ? null : s.color;
    tRenderCatalogPicker();
    tRenderColorRow();
    // Switch the add button to "save edit" mode
    const btn = document.getElementById('tSeedAddBtn');
    btn.textContent = '✓ Guardar Alterações';
    btn.onclick = () => tSaveEditSeed(id);
    // Expand the "Nova Semente" section
    const det = btn.closest('details');
    if (det) det.open = true;
    // Scroll to form
    btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
async function tSaveEditSeed(id) {
    const name = document.getElementById('tSeedName').value.trim();
    if (!name) return;
    const selectedCatalog = CATALOGO[tSelectedCatalogIdx] || CATALOGO[0];
    const payload = { name, img: selectedCatalog.img, color: tSelectedColor };
    const { error } = await _supabase.from('tray_seeds').update(payload).eq('id', id);
    if (error) return alert('Erro ao guardar: ' + error.message);
    const s = tState.seeds.find(s => s.id === id);
    if (s) Object.assign(s, payload);
    // Reset add button
    const btn = document.getElementById('tSeedAddBtn');
    btn.textContent = '+ Adicionar';
    btn.onclick = tAddSeed;
    document.getElementById('tSeedName').value = '';
    tRenderSeeds();
    tRenderTrays();
}
// ── SUPABASE: TRAYS ────────────────────────────────────

async function tLoadTrays() {
    const { data, error } = await _supabase
        .from('trays')
        .select('*')
        .order('sort_order', { ascending: true, nullsFirst: false })
        .order('id', { ascending: false });
    if (dbOk({ error }, 'Erro ao carregar tabuleiros') && data) {
        tState.trays = data;
        tRenderTrays();
    }
}
async function tCreateTrayDB() {
    const name = document.getElementById('newTrayName').value.trim() || `Tabuleiro`;
    const cols = Math.max(1, Math.min(20, parseInt(document.getElementById('newTrayCols').value) || 4));
    const rows = Math.max(1, Math.min(20, parseInt(document.getElementById('newTrayRows').value) || 4));
    const cells = Array.from({ length: rows }, () => Array(cols).fill(null));
    // Assign sort_order = current minimum - 1 so it appears first
    const minOrder = tState.trays.length > 0
        ? Math.min(...tState.trays.map(t => t.sort_order ?? 0))
        : 0;
    const payload = {
        user_id: currentUserId,
        name, cols, rows, cells,
        sort_order: minOrder - 1,
        created: new Date().toISOString().split('T')[0]
    };
    const { data, error } = await _supabase.from('trays').insert([payload]).select().single();
    if (error) return alert('Erro ao criar tabuleiro: ' + error.message);
    tState.trays.unshift(data); // prepend so it shows first
    closeNewTrayModal();
    tRenderTrays();
}
async function tDeleteTrayDB(id) {
    if (!confirm('Apagar este tabuleiro?')) return;
    const { error } = await _supabase.from('trays').delete().eq('id', id);
    if (error) return alert('Erro ao apagar: ' + error.message);
    tState.trays = tState.trays.filter(t => t.id !== id);
    tRenderTrays();
}
async function tRenameTrayDB(id, val) {
    const name = val || `Tabuleiro`;
    const { error } = await _supabase.from('trays').update({ name }).eq('id', id);
    if (dbOk({ error }, 'Erro ao mudar o nome')) {
        const t = tState.trays.find(t => t.id === id);
        if (t) t.name = name;
    }
}
async function tSaveCells(trayId, cells) {
    const { error } = await _supabase.from('trays').update({ cells }).eq('id', trayId);
    if (error) alert('Erro ao guardar células: ' + error.message);
}
async function tSaveTrayOrder() {
    // Write sort_order = index for each tray in current order
    const updates = tState.trays.map((t, i) =>
        _supabase.from('trays').update({ sort_order: i }).eq('id', t.id)
    );
    dbOk(await Promise.all(updates), 'Erro ao guardar a ordem');
}
// ── TRAY SORT (pointer-events drag, works on touch + mouse) ───────────────

let _tSortState = null;
function tTrayDragStart(e, trayId) {
    e.stopPropagation();
    e.preventDefault();

    const container = document.getElementById('tTraysContainer');
    const srcEl = e.currentTarget.closest('.tray-sortable');
    if (!srcEl) return;

    // Clone as visual drag ghost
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
    ghost.style.top  = rect.top + 'px';

    srcEl.style.opacity = '0.35';
    srcEl.style.pointerEvents = 'none';

    _tSortState = { trayId, srcEl, ghost, offsetY, container };

    document.addEventListener('pointermove', _tSortMove, { passive: false });
    document.addEventListener('pointerup',   _tSortEnd,  { once: true });
}
function _tSortMove(e) {
    e.preventDefault();
    if (!_tSortState) return;
    const { ghost, offsetY, container, srcEl } = _tSortState;

    const y = e.clientY;
    ghost.style.top = (y - offsetY) + 'px';

    // Find which tray we're hovering over
    const items = [...container.querySelectorAll('.tray-sortable')].filter(el => el !== srcEl);
    let target = null;
    let insertBefore = true;
    for (const el of items) {
        const r = el.getBoundingClientRect();
        if (y >= r.top && y <= r.bottom) {
            target = el;
            insertBefore = y < r.top + r.height / 2;
            break;
        }
    }

    // Visual drop indicator
    container.querySelectorAll('.tray-drop-line').forEach(l => l.remove());
    if (target) {
        const line = document.createElement('div');
        line.className = 'tray-drop-line';
        line.style.cssText = 'height:3px;background:var(--green);border-radius:2px;margin:2px 0;transition:none';
        if (insertBefore) target.before(line);
        else target.after(line);
        _tSortState.target = target;
        _tSortState.insertBefore = insertBefore;
    } else {
        _tSortState.target = null;
    }
}
async function _tSortEnd(e) {
    document.removeEventListener('pointermove', _tSortMove);
    if (!_tSortState) return;

    const { trayId, srcEl, ghost, container, target, insertBefore } = _tSortState;
    _tSortState = null;

    // Cleanup visuals
    ghost.remove();
    container.querySelectorAll('.tray-drop-line').forEach(l => l.remove());
    srcEl.style.opacity = '';
    srcEl.style.pointerEvents = '';

    if (!target) return; // dropped in place, no change

    // Reorder tState.trays array
    const fromIdx = tState.trays.findIndex(t => t.id === trayId);
    const toId    = parseInt(target.dataset.trayId);
    let   toIdx   = tState.trays.findIndex(t => t.id === toId);
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;

    const [moved] = tState.trays.splice(fromIdx, 1);
    // Recalculate toIdx after splice
    toIdx = tState.trays.findIndex(t => t.id === toId);
    if (insertBefore) tState.trays.splice(toIdx, 0, moved);
    else              tState.trays.splice(toIdx + 1, 0, moved);

    tRenderTrays();
    await tSaveTrayOrder();
}
async function tInit() {
    tRenderCatalogPicker();
    tRenderColorRow();
    tRenderSeeds();
    tRenderTrays();
    // Load seeds and trays in parallel
    const [seedsResult] = await Promise.all([tLoadSeeds(), tLoadTrays()]);
    if (tState.seeds.length === 0) await tDefaultSeeds();
}
async function tDefaultSeeds() {
    // Sementes iniciais baseadas no catálogo com imagens
    const defaults = [
        { name: 'Tomate',   variety: 'Cherry',  img: 'imagens/tomate.webp',            color: '#c0392b' },
        { name: 'Jalapeño', variety: 'Jalapeño', img: 'imagens/jalapeno.webp',           color: '#5d9b3c' },
        { name: 'Pimento',  variety: 'Vermelho', img: 'imagens/pimento_vermelho.webp',   color: '#e8a020' },
    ];
    for (const s of defaults) {
        const { data, error } = await _supabase
            .from('tray_seeds')
            .insert([{ user_id: currentUserId, ...s }])
            .select().single();
        if (!dbOk({ error }, 'Erro ao criar sementes iniciais')) break;
        if (data) tState.seeds.push(data);
    }
    tRenderSeeds();
}
// ── CATALOG PICKER (substitui o emoji grid) ────────────

function tRenderCatalogPicker() {
    const grid = document.getElementById('tEmojiGrid');
    if (!grid) return;
    if (CATALOGO.length === 0) return; // ainda a carregar
    if (tSelectedCatalogIdx >= CATALOGO.length) tSelectedCatalogIdx = 0;
    grid.innerHTML = CATALOGO.map((c, i) => `
        <div onclick="tSelectCatalog(${i})" title="${c.nome}"
            style="cursor:pointer;border-radius:8px;padding:4px;border:2px solid ${i === tSelectedCatalogIdx ? 'var(--green)' : 'transparent'};
                   background:${i === tSelectedCatalogIdx ? 'var(--green-bg)' : 'transparent'};transition:all 0.1s;text-align:center">
            <img src="${c.img}" alt="${c.nome}"
                style="width:32px;height:32px;object-fit:contain;border-radius:4px;display:block;margin:0 auto"
                onerror="this.src='${IMG_DEFAULT}'">
            <div style="font-size:8px;color:var(--text-faint);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:40px">${c.nome.split(' ')[0]}</div>
        </div>`).join('');

    // Atualiza o input de nome automaticamente ao selecionar
    const nameInput = document.getElementById('tSeedName');
    if (nameInput && !nameInput.value && CATALOGO[tSelectedCatalogIdx]) nameInput.value = CATALOGO[tSelectedCatalogIdx].nome;
}
function tSelectCatalog(idx) {
    tSelectedCatalogIdx = idx;
    tRenderCatalogPicker();
    // Auto-preenche o nome
    const nameInput = document.getElementById('tSeedName');
    if (nameInput && CATALOGO[idx]) nameInput.value = CATALOGO[idx].nome;
}
function tRenderColorRow() {
    const row = document.getElementById('tColorRow');
    if (!row) return;
    const swatches = T_COLORS.map(c =>
        `<div class="color-swatch ${c === tSelectedColor ? 'selected' : ''}"
              style="background:${c}" onclick="tSelectColor('${c}')"></div>`
    ).join('');
    // Custom color swatch (shown if a custom color is active)
    const customSwatch = tCustomColor
        ? `<div class="color-swatch ${tCustomColor === tSelectedColor ? 'selected' : ''}"
                style="background:${tCustomColor}" onclick="tSelectColor('${tCustomColor}')"></div>`
        : '';
    // "+" button to open native color picker
    const addBtn = `<label title="Cor personalizada" style="width:22px;height:22px;border-radius:50%;border:2px dashed var(--border);cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:13px;color:var(--text-faint);transition:all 0.15s;flex-shrink:0" onmouseover="this.style.borderColor='var(--green)'" onmouseout="this.style.borderColor='var(--border)'">
        +<input type="color" id="tColorPicker" style="position:absolute;width:0;height:0;opacity:0;pointer-events:none" onchange="tApplyCustomColor(this.value)">
    </label>`;
    row.innerHTML = swatches + customSwatch + addBtn;
}
function tApplyCustomColor(hex) {
    tCustomColor = hex;
    tSelectedColor = hex;
    tRenderColorRow();
}
function tSelectColor(c) { tSelectedColor = c; tRenderColorRow(); }
// ── PUBLIC ALIASES (chamados pelo HTML) ────────────────

function tAddSeed()           { tAddSeedDB(); }
function createTray()         { tCreateTrayDB(); }
function tDeleteTray(id)      { tDeleteTrayDB(id); }
function tRenameTray(id, val) { tRenameTrayDB(id, val); }
function openEditTrayModal(id) {
    const tray = tState.trays.find(t => t.id === id);
    if (!tray) return;
    document.getElementById('editTrayId').value   = id;
    document.getElementById('editTrayName').value = tray.name;
    document.getElementById('editTrayCols').value = tray.cols;
    document.getElementById('editTrayRows').value = tray.rows;
    document.getElementById('editTrayModal').classList.add('open');
    setTimeout(() => document.getElementById('editTrayName').focus(), 100);
}
function closeEditTrayModal() { document.getElementById('editTrayModal').classList.remove('open'); }
async function saveEditTray() {
    const id   = parseInt(document.getElementById('editTrayId').value);
    const name = document.getElementById('editTrayName').value.trim() || 'Tabuleiro';
    const cols = Math.max(1, Math.min(20, parseInt(document.getElementById('editTrayCols').value) || 4));
    const rows = Math.max(1, Math.min(20, parseInt(document.getElementById('editTrayRows').value) || 4));

    const tray = tState.trays.find(t => t.id === id);
    if (!tray) return;

    // Redimensionar células mantendo as existentes
    const newCells = Array.from({ length: rows }, (_, ri) =>
        Array.from({ length: cols }, (_, ci) =>
            (tray.cells[ri] && tray.cells[ri][ci]) ? tray.cells[ri][ci] : null
        )
    );

    const { error } = await _supabase.from('trays').update({ name, cols, rows, cells: newCells }).eq('id', id);
    if (error) return alert('Erro ao guardar: ' + error.message);

    tray.name  = name;
    tray.cols  = cols;
    tray.rows  = rows;
    tray.cells = newCells;

    closeEditTrayModal();
    tRenderTrays();
}
// ── HELPERS: imagem de uma seed ────────────────────────



// ── SEED RENDER ────────────────────────────────────────

function tRenderSeeds() {
    const lib = document.getElementById('tray-seed-library');
    if (!lib) return;
    if (tState.seeds.length === 0) {
        lib.innerHTML = '<div style="font-size:11px;color:var(--text-faint);text-align:center;margin:16px">Adiciona sementes</div>';
        return;
    }
    lib.innerHTML = tState.seeds.map(s => {
        const img = getSeedImg(s);
        return `
        <div class="seed-item" draggable="true"
            ondragstart="tOnSeedDragStart(event, ${s.id})"
            ondragend="tOnSeedDragEnd(event)">
            <div style="width:32px;height:32px;border-radius:6px;overflow:hidden;flex-shrink:0;background:var(--bg-subtle);border:1px solid var(--border)">
                <img src="${img}" alt="${s.name}"
                    style="width:100%;height:100%;object-fit:contain"
                    onerror="this.src='${IMG_DEFAULT}'">
            </div>
            <div style="flex:1;min-width:0">
                <div style="font-size:12px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                    ${s.name}${s.variety ? ` <span style="color:var(--text-faint);font-size:10px">${s.variety}</span>` : ''}
                </div>
            </div>
            <div style="width:8px;height:8px;border-radius:50%;background:${s.color};flex-shrink:0"></div>
            <div onclick="event.stopPropagation();tEditSeed(${s.id})"
                style="cursor:pointer;font-size:11px;color:var(--text-faint);padding:2px 5px;border-radius:4px;transition:all 0.1s"
                onmouseover="this.style.color='var(--green)'"
                onmouseout="this.style.color='var(--text-faint)'"
                title="Editar">✏️</div>
            <div onclick="event.stopPropagation();tDeleteSeed(${s.id})"
                style="cursor:pointer;font-size:11px;color:var(--text-faint);padding:2px 4px;border-radius:4px;transition:all 0.1s"
                onmouseover="this.style.color='var(--red)'"
                onmouseout="this.style.color='var(--text-faint)'"
                title="Remover">✕</div>
        </div>`;
    }).join('');
}
// ── TRAY MODAL ─────────────────────────────────────────

function openNewTrayModal() {
    document.getElementById('newTrayName').value = '';
    document.getElementById('newTrayCols').value = 4;
    document.getElementById('newTrayRows').value = 4;
    document.getElementById('newTrayModal').classList.add('open');
    setTimeout(() => document.getElementById('newTrayName').focus(), 100);
}
function closeNewTrayModal() { document.getElementById('newTrayModal').classList.remove('open'); }
// ── TRAY RENDER ────────────────────────────────────────

function tRenderTrays() {
    const c = document.getElementById('tTraysContainer');
    if (!c) return;

    // Save which trays are currently open by their id
    const openIds = new Set();
    c.querySelectorAll('details[data-tray-id]').forEach(d => {
        if (d.open) openIds.add(parseInt(d.dataset.trayId));
    });

    if (tState.trays.length === 0) {
        c.innerHTML = `
            <div class="no-trays">
                <div style="font-size:48px;margin-bottom:12px">🌿</div>
                <div style="font-family:'Lora',serif;font-size:18px;font-weight:600;margin-bottom:8px">Sem tabuleiros</div>
                <div style="font-size:13px;color:var(--text-faint)">Cria um tabuleiro para começar</div>
            </div>`;
        return;
    }

    c.innerHTML = tState.trays.map((tray, trayIdx) => {
        const filled = tray.cells.flat().filter(Boolean).length;
        const total  = tray.rows * tray.cols;

        // Determine if this tray should be open:
        // - if we have saved state, use it; otherwise open the first one
        const shouldBeOpen = openIds.size > 0 ? openIds.has(tray.id) : trayIdx === 0;

        let legendSeeds = {};
        tray.cells.flat().forEach(cell => {
            if (cell) {
                const s = tState.seeds.find(s => s.id === cell.seedId);
                if (s) legendSeeds[s.id] = s;
            }
        });

        const cellsHTML = tray.cells.map((row, ri) => row.map((cell, ci) => {
            const pos = `${String.fromCharCode(65 + ci)}${ri + 1}`;
            if (cell) {
                const s = tState.seeds.find(s => s.id === cell.seedId);
                if (!s) return tEmptyCell(tray.id, ri, ci, pos);
                const img = getSeedImg(s);
                return `
                    <div class="tray-cell filled"
                        style="border-color:${s.color}55;background:${s.color}14"
                        draggable="true"
                        ondragstart="tOnCellDragStart(event,${tray.id},${ri},${ci})"
                        ondragend="tOnCellDragEnd(event)"
                        ondragover="tOnDragOver(event)"
                        ondragleave="tOnDragLeave(event)"
                        ondrop="tOnDrop(event,${tray.id},${ri},${ci})"
                        onclick="tOpenCellModal(${tray.id},${ri},${ci})">
                        <span class="cell-pos">${pos}</span>
                        <div class="cell-remove" onclick="tRemoveCell(event,${tray.id},${ri},${ci})">✕</div>
                        <img src="${img}" alt="${s.name}"
                            style="width:36px;height:36px;object-fit:contain;transition:transform 0.15s"
                            onerror="this.src='${IMG_DEFAULT}'"
                            class="cell-img">
                        <span class="cell-label" style="color:${s.color}">${s.name}</span>
                    </div>`;
            }
            return tEmptyCell(tray.id, ri, ci, pos);
        }).join('')).join('');

        const legend = Object.values(legendSeeds).map(s => {
            const img = getSeedImg(s);
            return `
            <div style="display:flex;align-items:center;gap:6px;font-size:11px;color:var(--text-muted)">
                <img src="${img}" alt="${s.name}"
                    style="width:16px;height:16px;object-fit:contain;border-radius:3px"
                    onerror="this.src='${IMG_DEFAULT}'">
                ${s.name}${s.variety ? ' · ' + s.variety : ''}
            </div>`;
        }).join('');

        return `
            <details class="collapsible-section tray-sortable" data-tray-id="${tray.id}" ${shouldBeOpen ? 'open' : ''}>
                <summary class="collapsible-header">
                    <div style="display:flex;align-items:center;gap:8px;flex:1;min-width:0">
                        <span class="tray-drag-handle" title="Arrastar para reordenar"
                            onpointerdown="tTrayDragStart(event, ${tray.id})"
                            onclick="event.stopPropagation();event.preventDefault()">⠿</span>
                        <span class="badge badge-muted">${tray.cols}×${tray.rows}</span>
                        <input class="tray-name-input" value="${tray.name}"
                            onclick="event.stopPropagation()"
                            onblur="tRenameTray(${tray.id},this.value)"
                            onkeydown="if(event.key==='Enter')this.blur()">
                    </div>
                    <div style="display:flex;align-items:center;gap:12px">
                        <span style="font-family:'DM Mono',monospace;font-size:10px;color:var(--text-faint)">${filled}/${total}</span>
                        <button onclick="event.stopPropagation();openEditTrayModal(${tray.id})"
                            style="background:none;border:none;cursor:pointer;font-size:13px;color:var(--text-faint)"
                            onmouseover="this.style.color='var(--green)'"
                            onmouseout="this.style.color='var(--text-faint)'" title="Editar">✏️</button>
                        <button onclick="event.stopPropagation();tDeleteTray(${tray.id})"
                            style="background:none;border:none;cursor:pointer;font-size:13px;color:var(--text-faint)"
                            onmouseover="this.style.color='var(--red)'"
                            onmouseout="this.style.color='var(--text-faint)'">🗑</button>
                        <span class="collapsible-arrow">▾</span>
                    </div>
                </summary>
                <div class="tray-wrapper" style="border-top-left-radius:0;border-top-right-radius:0;border-top:none;margin-top:0">
                    <div style="margin:16px;overflow-x:auto">
                        <div class="tray-grid" style="--tray-cols:${tray.cols}">
                            ${cellsHTML}
                        </div>
                    </div>
                    ${legend ? `<div style="padding:10px 16px;border-top:1px solid var(--border);display:flex;flex-wrap:wrap;gap:12px">${legend}</div>` : ''}
                </div>
            </details>`;
    }).join('');
}
function tEmptyCell(trayId, ri, ci, pos) {
    return `
        <div class="tray-cell"
            ondragover="tOnDragOver(event)"
            ondragleave="tOnDragLeave(event)"
            ondrop="tOnDrop(event,${trayId},${ri},${ci})"
            onclick="tOpenCellModal(${trayId},${ri},${ci})">
            <span class="cell-pos">${pos}</span>
            <span style="font-size:16px;color:var(--text-faint)">+</span>
        </div>`;
}
async function tRemoveCell(e, trayId, row, col) {
    e.stopPropagation();
    const tray = tState.trays.find(t => t.id === trayId);
    if (!tray) return;
    tray.cells[row][col] = null;
    await tSaveCells(trayId, tray.cells);
    tRenderTrays();
}
// ── CELL MODAL ─────────────────────────────────────────

function tOpenCellModal(trayId, row, col) {
    tCellModal = { trayId, row, col };
    const tray = tState.trays.find(t => t.id === trayId);
    const cell = tray?.cells[row][col];
    const pos  = `${String.fromCharCode(65 + col)}${row + 1}`;

    document.getElementById('cellModalTitle').textContent = `Vaso ${pos} · ${tray.name}`;
    const sel = document.getElementById('cellSeedSelect');
    sel.innerHTML = '<option value="">— Escolher —</option>' +
        tState.seeds.map(s =>
            `<option value="${s.id}" ${cell?.seedId === s.id ? 'selected' : ''}>
                ${s.name}${s.variety ? ' · ' + s.variety : ''}
            </option>`
        ).join('');

    document.getElementById('cellDate').value  = cell?.date  || new Date().toISOString().split('T')[0];
    document.getElementById('cellQty').value   = cell?.qty   || 1;
    document.getElementById('cellNotes').value = cell?.notes || '';
    scFillPlantSelect('cellPlantSelect', cell?.plantId);
    document.getElementById('sc_cellOpen').style.display = cell?.plantId ? '' : 'none';
    document.getElementById('clearCellBtn').style.display = cell ? '' : 'none';
    document.getElementById('cellModal').classList.add('open');
}
function closeCellModal() { document.getElementById('cellModal').classList.remove('open'); }
async function saveCellModal() {
    const seedId = parseInt(document.getElementById('cellSeedSelect').value);
    if (!seedId) { closeCellModal(); return; }
    const { trayId, row, col } = tCellModal;
    const tray = tState.trays.find(t => t.id === trayId);
    tray.cells[row][col] = {
        seedId,
        date:  document.getElementById('cellDate').value,
        qty:   parseInt(document.getElementById('cellQty').value) || 1,
        notes: document.getElementById('cellNotes').value.trim(),
        plantId: parseInt(document.getElementById('cellPlantSelect').value) || null
    };
    await tSaveCells(trayId, tray.cells);
    closeCellModal();
    tRenderTrays();
}
async function clearCell() {
    const { trayId, row, col } = tCellModal;
    const tray = tState.trays.find(t => t.id === trayId);
    tray.cells[row][col] = null;
    await tSaveCells(trayId, tray.cells);
    closeCellModal();
    tRenderTrays();
}
// ── DRAG & DROP ────────────────────────────────────────

const ghost = document.getElementById('dragGhost');
document.addEventListener('dragover', e => {
    ghost.style.left = e.clientX + 14 + 'px';
    ghost.style.top  = e.clientY + 14 + 'px';
});
function tShowGhost(e, img, name) {
    // Ghost usa imagem em vez de emoji
    const ghostEmoji = document.getElementById('dragGhostEmoji');
    ghostEmoji.innerHTML = `<img src="${img}" alt="${name}" style="width:24px;height:24px;object-fit:contain" onerror="this.src='${IMG_DEFAULT}'">`;
    document.getElementById('dragGhostName').textContent = name;
    ghost.style.display = 'flex';
}
function tHideDrag() {
    ghost.style.display = 'none';
    document.querySelectorAll('.tray-cell.drag-over').forEach(el => el.classList.remove('drag-over'));
}
function tOnSeedDragStart(e, seedId) {
    tDrag = { type: 'library', seedId };
    const s = tState.seeds.find(s => s.id === seedId);
    e.dataTransfer.effectAllowed = 'copy';
    e.currentTarget.classList.add('dragging');
    tShowGhost(e, getSeedImg(s), s.name);
}
function tOnSeedDragEnd(e) { e.currentTarget.classList.remove('dragging'); tHideDrag(); }
function tOnCellDragStart(e, trayId, row, col) {
    const tray = tState.trays.find(t => t.id === trayId);
    const cell = tray?.cells[row][col];
    if (!cell) return;
    tDrag = { type: 'cell', seedId: cell.seedId, fromTrayId: trayId, fromRow: row, fromCol: col, cellData: { ...cell } };
    e.dataTransfer.effectAllowed = 'move';
    const s = tState.seeds.find(s => s.id === cell.seedId);
    tShowGhost(e, getSeedImg(s) || IMG_DEFAULT, s?.name || '');
}
function tOnCellDragEnd() { tHideDrag(); }
function tOnDragOver(e)  { e.preventDefault(); e.currentTarget.classList.add('drag-over'); }
function tOnDragLeave(e) { e.currentTarget.classList.remove('drag-over'); }
async function tOnDrop(e, trayId, row, col) {
    e.preventDefault();
    e.currentTarget.classList.remove('drag-over');
    const tray = tState.trays.find(t => t.id === trayId);
    if (!tray) return;

    if (tDrag.type === 'library') {
        tray.cells[row][col] = {
            seedId: tDrag.seedId,
            date:   new Date().toISOString().split('T')[0],
            qty: 1, notes: ''
        };
        await tSaveCells(trayId, tray.cells);
    } else if (tDrag.type === 'cell') {
        const fromTray = tState.trays.find(t => t.id === tDrag.fromTrayId);
        const dest     = tray.cells[row][col] ? { ...tray.cells[row][col] } : null;
        tray.cells[row][col] = { ...tDrag.cellData };
        if (fromTray) {
            fromTray.cells[tDrag.fromRow][tDrag.fromCol] = dest;
            if (fromTray.id !== trayId) await tSaveCells(fromTray.id, fromTray.cells);
        }
        await tSaveCells(trayId, tray.cells);
    }

    tDrag = {};
    tRenderTrays();
}
// ── MODAL BACKDROPS ────────────────────────────────────

document.getElementById('cellModal').addEventListener('click', function(e) {
    if (e.target === this) closeCellModal();
});
document.getElementById('newTrayModal').addEventListener('click', function(e) {
    if (e.target === this) closeNewTrayModal();
});
document.getElementById('editTrayModal').addEventListener('click', function(e) {
    if (e.target === this) closeEditTrayModal();
});
