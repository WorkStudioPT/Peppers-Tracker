// ════════════════════════════════════════════════════════
// NFC MODULE
// ════════════════════════════════════════════════════════

let nfcTags        = [];      // loaded from Supabase
let nfcReader      = null;    // NDEFReader instance (scan mode)
let nfcWriter      = null;    // NDEFReader instance (write mode)
let nfcScanActive  = false;
let nfcResultTagId = null;    // tag id shown in result modal
let _nfcSortState  = null;    // drag-to-reorder state

// ── INIT ──────────────────────────────────────────────

async function nfcInit() {
    await nfcLoadTags();
}
async function nfcLoadTags() {
    const { data, error } = await _supabase
        .from('nfc_tags')
        .select('*')
        .order('sort_order', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: false });
    if (dbOk({ error }, 'Erro ao carregar tags')) nfcTags = data || [];
}
async function saveNfcTagOrder() {
    const updates = nfcTags.map((t, i) =>
        _supabase.from('nfc_tags').update({ sort_order: i }).eq('id', t.id)
    );
    dbOk(await Promise.all(updates), 'Erro ao guardar a ordem');
}
function nfcTagDragStart(e, tagId) {
    e.stopPropagation();
    e.preventDefault();
    const container = document.getElementById('nfcTagList');
    const srcEl = e.currentTarget.closest('.nfc-sortable');
    if (!srcEl) return;
    const ghost = srcEl.cloneNode(true);
    ghost.style.cssText = `
        position:fixed; z-index:9000; pointer-events:none; opacity:0.88;
        width:${srcEl.offsetWidth}px; border-radius:16px;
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
    _nfcSortState = { tagId, srcEl, ghost, offsetY, container };
    document.addEventListener('pointermove', _nfcSortMove, { passive: false });
    document.addEventListener('pointerup',   _nfcSortEnd,  { once: true });
}
function _nfcSortMove(e) {
    e.preventDefault();
    if (!_nfcSortState) return;
    const { ghost, offsetY, container, srcEl } = _nfcSortState;
    const y = e.clientY;
    ghost.style.top = (y - offsetY) + 'px';
    const items = [...container.querySelectorAll('.nfc-sortable')].filter(el => el !== srcEl);
    let target = null, insertBefore = true;
    for (const el of items) {
        const r = el.getBoundingClientRect();
        if (y >= r.top && y <= r.bottom) {
            target = el; insertBefore = y < r.top + r.height / 2; break;
        }
    }
    container.querySelectorAll('.nfc-drop-line').forEach(l => l.remove());
    if (target) {
        const line = document.createElement('div');
        line.className = 'nfc-drop-line';
        line.style.cssText = 'height:3px;background:var(--green);border-radius:2px;margin:2px 0;transition:none';
        if (insertBefore) target.before(line);
        else target.after(line);
        _nfcSortState.target = target;
        _nfcSortState.insertBefore = insertBefore;
    } else {
        _nfcSortState.target = null;
    }
}
async function _nfcSortEnd(e) {
    document.removeEventListener('pointermove', _nfcSortMove);
    if (!_nfcSortState) return;
    const { tagId, srcEl, ghost, container, target, insertBefore } = _nfcSortState;
    _nfcSortState = null;
    ghost.remove();
    container.querySelectorAll('.nfc-drop-line').forEach(l => l.remove());
    srcEl.style.opacity = '';
    srcEl.style.pointerEvents = '';
    if (!target) return;
    const fromIdx = nfcTags.findIndex(t => t.id === tagId);
    const toId    = parseInt(target.dataset.tagId);
    let   toIdx   = nfcTags.findIndex(t => t.id === toId);
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;
    const [moved] = nfcTags.splice(fromIdx, 1);
    toIdx = nfcTags.findIndex(t => t.id === toId);
    if (insertBefore) nfcTags.splice(toIdx, 0, moved);
    else              nfcTags.splice(toIdx + 1, 0, moved);
    nfcRender();
    await saveNfcTagOrder();
}
// Also populate the pepper datalist for nfc modal
function nfcPopulateCatalog() {
    const dl = document.getElementById('nfcPepperCatalog');
    if (!dl) return;
    dl.innerHTML = CATALOGO.map(c => `<option value="${c.nome}">`).join('');
}
// ── RENDER ────────────────────────────────────────────

function nfcRenderLoading() {
    const container = document.getElementById('nfc-panel-inner');
    if (!container) return;
    container.innerHTML = `
        <div style="max-width:700px;margin:0 auto">
            <div class="nfc-banner nfc-banner-ok" style="opacity:0.5">A carregar…</div>
            <div style="display:flex;gap:10px;margin-bottom:20px">
                <div style="height:42px;width:110px;background:var(--bg-subtle);border-radius:10px;animation:nfcPulse 1.2s infinite"></div>
                <div style="height:42px;width:130px;background:var(--bg-subtle);border-radius:10px;animation:nfcPulse 1.2s infinite"></div>
            </div>
            ${[1,2,3].map(()=>`<div style="height:84px;background:var(--bg-card);border:1px solid var(--border);border-radius:16px;margin-bottom:12px;animation:nfcPulse 1.2s infinite"></div>`).join('')}
        </div>`;
}
function nfcRender() {
    nfcPopulateCatalog();
    const container = document.getElementById('nfc-panel-inner');
    if (!container) return;

    const nfcSupported = 'NDEFReader' in window;

    const tagsHTML = nfcTags.length === 0
        ? `<div style="text-align:center;padding:40px 20px;color:var(--text-faint)">
               <div style="font-size:40px;margin-bottom:10px">📡</div>
               <div style="font-family:'Lora',serif;font-size:16px;font-weight:600;margin-bottom:6px">Sem tags registadas</div>
               <div style="font-size:12px">Cria uma tag e grava-a numa etiqueta NFC</div>
           </div>`
        : nfcTags.map(tag => nfcTagCard(tag)).join('');

    container.innerHTML = `
        <div style="max-width:700px;margin:0 auto">

            <!-- NFC STATUS BANNER -->
            ${!nfcSupported ? `
            <div class="nfc-banner nfc-banner-warn">
                ⚠️ Web NFC não suportado neste browser. Usa <strong>Chrome para Android</strong> para ler/gravar tags físicas. Podes na mesma criar e gerir as tags aqui.
            </div>` : `
            <div class="nfc-banner nfc-banner-ok" id="nfcStatusBanner">
                ✅ Web NFC disponível. Podes ler e gravar tags NFC.
            </div>`}

            <!-- ACTIONS -->
            <div style="display:flex;gap:10px;margin-bottom:20px;flex-wrap:wrap">
                <button class="btn-primary" onclick="openNfcWriteModal(null)">+ Nova Tag</button>
                ${nfcSupported ? `
                <button class="btn-primary" id="nfcScanBtn" onclick="nfcToggleScan()"
                    style="background:var(--orange)">📡 Iniciar Scan</button>` : ''}
            </div>

            <!-- SCAN STATUS -->
            <div id="nfcScanStatus" style="display:none" class="nfc-scan-pulse">
                <div style="font-size:28px;margin-bottom:8px">📡</div>
                <div style="font-family:'Lora',serif;font-weight:700;font-size:16px;margin-bottom:4px">À espera de tag NFC…</div>
                <div style="font-size:12px;color:var(--text-muted)">Aproxima o telemóvel de uma tag NFC</div>
            </div>

            <!-- TAG LIST -->
            <div id="nfcTagList">
                ${tagsHTML}
            </div>
        </div>`;
}
function nfcTagCard(tag) {
    const img = getImgForSeed(tag.variety);
    const dateStr = tag.plant_date
        ? new Date(tag.plant_date + 'T00:00:00').toLocaleDateString('pt-PT', { day:'2-digit', month:'short', year:'numeric' })
        : '—';
    return `
        <div class="nfc-tag-card nfc-sortable fade-in" data-tag-id="${tag.id}">
            <div style="display:flex;gap:14px;align-items:center">
                <span class="tray-drag-handle" title="Arrastar para reordenar"
                    onpointerdown="nfcTagDragStart(event, ${tag.id})"
                    onclick="event.stopPropagation();event.preventDefault()"
                    style="flex-shrink:0;font-size:18px;color:var(--text-faint);cursor:grab;padding:4px 2px">⠿</span>
                <div class="plant-img-wrap" style="width:52px;height:52px;flex-shrink:0">
                    <img src="${img}" alt="${tag.variety||''}" onerror="this.src='${IMG_DEFAULT}'" style="width:100%;height:100%;object-fit:contain;padding:4px">
                </div>
                <div style="flex:1;min-width:0">
                    <div style="font-family:'Lora',serif;font-size:15px;font-weight:700;color:var(--text);margin-bottom:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${tag.label || 'Tag sem nome'}</div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:4px">
                        ${tag.variety ? `<span class="badge badge-green">${tag.variety}</span>` : ''}
                        ${tag.location ? `<span class="badge badge-muted">📍 ${tag.location}</span>` : ''}
                        <span class="badge badge-muted">📅 ${dateStr}</span>
                    </div>
                    ${tag.notes ? `<div style="font-size:11px;color:var(--text-faint);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${tag.notes}</div>` : ''}
                </div>
                <div style="display:flex;flex-direction:column;gap:6px;flex-shrink:0">
                    <button onclick="openNfcWriteModal(${tag.id})" class="btn-ghost" style="padding:6px 12px;font-size:11px">✏️</button>
                    ${'NDEFReader' in window ? `<button onclick="nfcWriteTag(${tag.id})" class="btn-ghost" style="padding:6px 10px;font-size:11px;color:var(--orange);border-color:var(--orange)">📡</button>` : ''}
                    <button onclick="nfcDeleteTag(${tag.id})" class="btn-ghost" style="padding:6px 12px;font-size:11px;color:var(--red);border-color:var(--red)">🗑</button>
                </div>
            </div>
        </div>`;
}
// ── SCAN ──────────────────────────────────────────────

async function nfcToggleScan() {
    if (nfcScanActive) {
        nfcStopScan();
    } else {
        await nfcStartScan();
    }
}
async function nfcStartScan() {
    try {
        nfcReader = new NDEFReader();
        await nfcReader.scan();
        nfcScanActive = true;
        document.getElementById('nfcScanBtn').textContent = '⏹ Parar Scan';
        document.getElementById('nfcScanBtn').style.background = 'var(--red)';
        document.getElementById('nfcScanStatus').style.display = 'block';
        nfcUpdateBanner('scanning');

        nfcReader.onreading = ({ message, serialNumber }) => {
            nfcHandleRead(message, serialNumber);
        };
        nfcReader.onreadingerror = () => {
            nfcUpdateBanner('error');
        };
    } catch (err) {
        alert('Erro ao iniciar scan NFC: ' + err.message);
    }
}
function nfcStopScan() {
    nfcScanActive = false;
    nfcReader = null;
    const btn = document.getElementById('nfcScanBtn');
    if (btn) { btn.textContent = '📡 Iniciar Scan'; btn.style.background = 'var(--orange)'; }
    const status = document.getElementById('nfcScanStatus');
    if (status) status.style.display = 'none';
    nfcUpdateBanner('ok');
}
function nfcUpdateBanner(state) {
    const banner = document.getElementById('nfcStatusBanner');
    if (!banner) return;
    if (state === 'scanning') {
        banner.className = 'nfc-banner nfc-banner-scanning';
        banner.innerHTML = '📡 A fazer scan… aproxima o telemóvel de uma tag NFC.';
    } else if (state === 'error') {
        banner.className = 'nfc-banner nfc-banner-warn';
        banner.innerHTML = '⚠️ Erro ao ler a tag. Tenta novamente.';
    } else {
        banner.className = 'nfc-banner nfc-banner-ok';
        banner.innerHTML = '✅ Web NFC disponível. Podes ler e gravar tags NFC.';
    }
}
function nfcHandleRead(message, serialNumber) {
    nfcStopScan();

    let tagData = null;
    for (const record of message.records) {
        if (record.recordType === 'text') {
            // NDEF text records: first byte = status (encoding + lang length), then lang, then text
            try {
                const bytes      = new Uint8Array(record.data.buffer);
                const statusByte = bytes[0];
                const langLen    = statusByte & 0x3F;
                const isUTF16    = !!(statusByte & 0x80);
                const encoding   = isUTF16 ? 'utf-16' : 'utf-8';
                const textBytes  = bytes.slice(1 + langLen);
                const text       = new TextDecoder(encoding).decode(textBytes);
                try { tagData = JSON.parse(text); } catch { tagData = { raw: text }; }
            } catch {
                // Fallback: try decoding the whole buffer
                try {
                    const text = new TextDecoder('utf-8').decode(record.data);
                    try { tagData = JSON.parse(text); } catch { tagData = { raw: text }; }
                } catch { tagData = { raw: '(erro ao ler)' }; }
            }
            break;
        }
        if (record.recordType === 'url') {
            try {
                const text = new TextDecoder('utf-8').decode(record.data);
                // Extract nfc_id from URL if present
                const url = new URL(text.startsWith('http') ? text : 'https://' + text);
                const id  = url.searchParams.get('nfc_id');
                tagData   = id ? { nfc_id: parseInt(id) } : { url: text };
            } catch { tagData = { raw: 'URL inválido' }; }
            break;
        }
    }

    // Match by nfc_id (loose equality to handle string/number mismatch)
    let matchedTag = null;
    if (tagData?.nfc_id != null) {
        matchedTag = nfcTags.find(t => t.id == tagData.nfc_id);
    }
    // Fallback: match by serial
    if (!matchedTag && serialNumber) {
        matchedTag = nfcTags.find(t => t.serial === serialNumber);
    }

    nfcShowResultModal(matchedTag, tagData, serialNumber);
}
// ── RESULT MODAL ──────────────────────────────────────

function nfcShowResultModal(tag, tagData, serial) {
    nfcResultTagId = tag?.id || null;
    const img = getImgForSeed(tag?.variety || tagData?.variety);

    let html = '';
    if (tag) {
        const dateStr = tag.plant_date
            ? new Date(tag.plant_date + 'T00:00:00').toLocaleDateString('pt-PT', { day:'2-digit', month:'long', year:'numeric' })
            : '—';
        html = `
            <div style="display:flex;gap:14px;align-items:flex-start;margin-bottom:16px">
                <div class="plant-img-wrap" style="width:64px;height:64px;flex-shrink:0">
                    <img src="${img}" alt="${tag.variety||''}" onerror="this.src='${IMG_DEFAULT}'" style="width:100%;height:100%;object-fit:contain;padding:4px">
                </div>
                <div>
                    <div style="font-family:'Lora',serif;font-size:18px;font-weight:700;margin-bottom:6px">${tag.label || 'Tag sem nome'}</div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap">
                        ${tag.variety ? `<span class="badge badge-green">${tag.variety}</span>` : ''}
                        ${tag.location ? `<span class="badge badge-muted">📍 ${tag.location}</span>` : ''}
                    </div>
                </div>
            </div>
            <div class="nfc-detail-grid">
                <div class="nfc-detail-item"><span class="field-label">Data Plantação</span><span>${dateStr}</span></div>
                ${tag.notes ? `<div class="nfc-detail-item" style="grid-column:1/-1"><span class="field-label">Notas</span><span>${tag.notes}</span></div>` : ''}
            </div>`;
        document.getElementById('nfcResultEditBtn').style.display = '';
    } else if (tagData?.raw) {
        html = `<div style="padding:12px;background:var(--bg-subtle);border-radius:10px;font-family:'DM Mono',monospace;font-size:12px;word-break:break-all">${tagData.raw}</div>
                <div style="margin-top:12px;font-size:12px;color:var(--text-faint)">Esta tag não está registada no Garden. Cria uma nova tag com este conteúdo.</div>`;
        document.getElementById('nfcResultEditBtn').style.display = 'none';
    } else {
        html = `<div style="font-size:13px;color:var(--text-muted);padding:12px 0">Tag lida mas sem dados reconhecidos.</div>`;
        document.getElementById('nfcResultEditBtn').style.display = 'none';
    }

    if (tag?.plant_id) {
        html += `
            <div class="sc_actions">
                <button class="btn-primary" onclick="scOpenPlant(${tag.plant_id})">Abrir planta</button>
                <button class="btn-primary" onclick="scOpenPlant(${tag.plant_id}, true)">Registar colheita</button>
            </div>`;
    }
    document.getElementById('nfcResultContent').innerHTML = html;
    document.getElementById('nfcResultModal').classList.add('open');
}
function closeNfcResultModal() {
    document.getElementById('nfcResultModal').classList.remove('open');
}
function openNfcEditFromResult() {
    closeNfcResultModal();
    if (nfcResultTagId) openNfcWriteModal(nfcResultTagId);
}
// ── WRITE/EDIT MODAL ──────────────────────────────────

function openNfcWriteModal(tagId) {
    const tag = tagId ? nfcTags.find(t => t.id === tagId) : null;
    document.getElementById('nfcWriteModalTitle').textContent = tag ? '✏️ Editar Tag' : '+ Nova Tag NFC';
    document.getElementById('nfcEditTagId').value   = tag?.id || '';
    document.getElementById('nfcTagLabel').value    = tag?.label || '';
    document.getElementById('nfcTagVariety').value  = tag?.variety || '';
    document.getElementById('nfcTagDate').value     = tag?.plant_date || new Date().toISOString().split('T')[0];
    document.getElementById('nfcTagLocation').value = tag?.location || '';
    document.getElementById('nfcTagNotes').value    = tag?.notes || '';
    scFillPlantSelect('nfcTagPlant', tag?.plant_id);
    document.getElementById('nfcWriteStatus').style.display = 'none';

    const writeBtn = document.getElementById('nfcWriteBtn');
    writeBtn.style.display = 'NDEFReader' in window ? '' : 'none';

    document.getElementById('nfcWriteModal').classList.add('open');
}
function closeNfcWriteModal() {
    document.getElementById('nfcWriteModal').classList.remove('open');
    if (nfcWriter) { nfcWriter = null; }
}
function nfcGetFormData() {
    return {
        label:      document.getElementById('nfcTagLabel').value.trim(),
        variety:    document.getElementById('nfcTagVariety').value.trim(),
        plant_date: document.getElementById('nfcTagDate').value || null,
        location:   document.getElementById('nfcTagLocation').value.trim(),
        notes:      document.getElementById('nfcTagNotes').value.trim(),
        plant_id:   parseInt(document.getElementById('nfcTagPlant').value) || null,
    };
}
async function saveNfcTagOnly() {
    const data   = nfcGetFormData();
    const editId = document.getElementById('nfcEditTagId').value;
    if (!data.label && !data.variety) return alert('Preenche pelo menos o nome ou a variedade.');

    const res = editId
        ? await _supabase.from('nfc_tags').update(data).eq('id', editId)
        : await _supabase.from('nfc_tags').insert([{ ...data, user_id: currentUserId }]);
    if (!dbOk(res, 'Erro ao guardar a tag')) return;
    closeNfcWriteModal();
    await nfcLoadTags();
    nfcRender();
}
async function saveAndWriteNfc() {
    const data   = nfcGetFormData();
    const editId = document.getElementById('nfcEditTagId').value;
    if (!data.label && !data.variety) return alert('Preenche pelo menos o nome ou a variedade.');

    // Disable button to prevent multiple clicks while waiting
    const writeBtn = document.getElementById('nfcWriteBtn');
    const saveBtn  = document.getElementById('nfcSaveOnlyBtn');
    writeBtn.disabled = true;
    saveBtn.disabled  = true;

    // Step 1: write to physical tag FIRST — no DB changes yet
    // We need a temporary URL if new tag (use placeholder, update after)
    nfcShowWriteStatus('⏳ Aproxima o telemóvel da tag NFC…', 'info');

    try {
        const ndef = new NDEFReader();

        if (editId) {
            // Editing existing tag — ID already known, write URL immediately
            const appUrl = window.location.origin + window.location.pathname + '?nfc_id=' + editId;
            await ndef.write({ records: [{ recordType: 'url', data: appUrl }] });
            // Tag written OK — now update DB
            const { error } = await _supabase.from('nfc_tags').update(data).eq('id', editId);
            if (error) throw new Error('tag gravada, mas os dados não: ' + error.message);
        } else {
            // New tag — insert into DB to get the ID, then write URL, rollback if write fails
            const { data: inserted, error: insertErr } = await _supabase
                .from('nfc_tags')
                .insert([{ ...data, user_id: currentUserId }])
                .select()
                .single();
            if (insertErr || !inserted) {
                nfcShowWriteStatus('❌ Erro ao criar registo no servidor.', 'error');
                writeBtn.disabled = false;
                saveBtn.disabled  = false;
                return;
            }
            const savedId = inserted.id;
            const appUrl  = window.location.origin + window.location.pathname + '?nfc_id=' + savedId;
            try {
                await ndef.write({ records: [{ recordType: 'url', data: appUrl }] });
            } catch (writeErr) {
                // Tag write failed — delete the DB record we just created
                await _supabase.from('nfc_tags').delete().eq('id', savedId);
                nfcShowWriteStatus('❌ Erro ao gravar na tag: ' + writeErr.message, 'error');
                writeBtn.disabled = false;
                saveBtn.disabled  = false;
                return;
            }
        }

        nfcShowWriteStatus('✅ Tag gravada com sucesso!', 'ok');
        await nfcLoadTags();
        setTimeout(() => { closeNfcWriteModal(); nfcRender(); }, 1200);

    } catch (err) {
        nfcShowWriteStatus('❌ Erro ao gravar: ' + err.message, 'error');
        writeBtn.disabled = false;
        saveBtn.disabled  = false;
    }
}
function nfcShowWriteStatus(msg, type) {
    const el = document.getElementById('nfcWriteStatus');
    if (!el) return;
    el.style.display = '';
    const colors = { info: 'var(--orange-bg)', ok: 'var(--green-bg)', error: 'var(--red-bg)' };
    const borders = { info: '#f0b070', ok: 'var(--green)', error: 'var(--red)' };
    el.innerHTML = `<div style="background:${colors[type]};border:1px solid ${borders[type]};border-radius:10px;padding:10px 14px;font-size:12px;font-weight:600">${msg}</div>`;
}
async function nfcWriteTag(tagId) {
    const tag = nfcTags.find(t => t.id === tagId);
    if (!tag) return;

    const appUrl = window.location.origin + window.location.pathname + '?nfc_id=' + tag.id;
    const status = document.getElementById('nfcStatusBanner');
    if (status) { status.className = 'nfc-banner nfc-banner-scanning'; status.innerHTML = '📡 Aproxima o telemóvel da tag NFC para gravar…'; }

    try {
        const ndef = new NDEFReader();
        await ndef.write({ records: [{ recordType: 'url', data: appUrl }] });
        if (status) { status.className = 'nfc-banner nfc-banner-ok'; status.innerHTML = `✅ Tag "${tag.label}" gravada com sucesso!`; }
        setTimeout(() => { if (status) { status.className = 'nfc-banner nfc-banner-ok'; status.innerHTML = '✅ Web NFC disponível.'; } }, 3000);
    } catch (err) {
        if (status) { status.className = 'nfc-banner nfc-banner-warn'; status.innerHTML = '❌ Erro ao gravar tag: ' + err.message; }
    }
}
async function nfcDeleteTag(tagId) {
    if (!confirm('Apagar esta tag permanentemente?')) return;
    if (!dbOk(await _supabase.from('nfc_tags').delete().eq('id', tagId), 'Erro ao apagar a tag')) return;
    await nfcLoadTags();
    nfcRender();
}
// ── MODAL BACKDROPS ────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('nfcResultModal')?.addEventListener('click', function(e) {
        if (e.target === this) closeNfcResultModal();
    });
    document.getElementById('nfcWriteModal')?.addEventListener('click', function(e) {
        if (e.target === this) closeNfcWriteModal();
    });
});
