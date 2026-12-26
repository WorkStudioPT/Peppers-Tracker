// Eventos, fotos, germinação, origem das sementes, ligação a plantas
const SC_TIPOS = {
    germinacao: '🌱 Germinou', rega: '💧 Rega', adubacao: '🧪 Adubação', transplante: '🪴 Transplante',
    floracao: '🌼 Floração', maduro: '🌶️ Primeiro fruto maduro', praga: '🐛 Praga / doença', nota: '📝 Nota'
};
let scEvents = [];

const scEsc   = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const scToday = () => new Date().toLocaleDateString('sv-SE');
const scPlantLabel = p => `${p.variety} · ${p.startDate}${p.archived ? ' (arquivo)' : ''}`;

function scFillPlantSelect(selectId, current) {
    document.getElementById(selectId).innerHTML = '<option value="">— Sem ligação —</option>' +
        plants.map(p => `<option value="${p.id}" ${p.id === current ? 'selected' : ''}>${scEsc(scPlantLabel(p))}</option>`).join('');
}

function scOpenPlant(id, harvest = false) {
    const p = plants.find(x => x.id === id);
    if (!p) return alert('Planta não encontrada.');
    document.querySelectorAll('.modal-overlay.open').forEach(m => m.classList.remove('open'));
    switchTab('tracker');
    const el = document.querySelector(`#panel-tracker details[data-plant-id="${id}"]`);
    el.open = true;
    if (p.archived) el.parentElement.closest('details').open = true;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (harvest && p.stage !== 'Germinação') openInCardForm(id, 'next');
}

// ── Ficha da planta ────────────────────────────────────
const scRender = render;
render = function () {
    const open = new Map([...document.querySelectorAll('details[data-plant-id]')].map(d => [d.dataset.plantId, d.open]));
    scRender();
    document.querySelectorAll('details[data-plant-id]').forEach(d => {
        if (open.has(d.dataset.plantId)) d.open = open.get(d.dataset.plantId);
        const p = plants.find(x => x.id == d.dataset.plantId);
        d.querySelector('.plant-card').insertAdjacentHTML('beforeend', scCardHTML(p));
    });
    scLoadPhotos();
};

function scCardHTML(p) {
    const id = p.id;
    const events = scEvents.filter(e => e.plant_id === id);
    const germ = events.filter(e => e.tipo === 'germinacao').reduce((a, e) => a + (e.quantidade || 0), 0);
    const sown = p.history.find(h => historyType(h) === 'germinacao');
    const rate = germ && sown ? `<div class="sc_info">Germinadas: <b>${germ}/${historyQty(sown)}</b> (${Math.round(germ / historyQty(sown) * 100)}%)</div>` : '';
    const list = events.map(e => `
        <div class="sc_event">
            <div class="sc_event_head">
                <span><b>${SC_TIPOS[e.tipo]}</b>${e.quantidade != null ? ` · ${e.quantidade}` : ''} · ${e.data}</span>
                <button class="sc_link" onclick="scDeleteEvent(${e.id})">Apagar</button>
            </div>
            ${e.notas ? `<div>${scEsc(e.notas)}</div>` : ''}
            ${e.foto_path ? `<img class="sc_photo" data-path="${scEsc(e.foto_path)}" alt="Foto" onclick="openLightbox(this.src, event)">` : ''}
        </div>`).join('');
    const parents = plants.filter(x => x.id !== id).map(x =>
        `<option value="${x.id}" ${x.id === p.seed_parent_id ? 'selected' : ''}>${scEsc(scPlantLabel(x))}</option>`).join('');

    return `
    <div class="sc_box">
        ${rate}
        <details class="sc_section">
            <summary>+ Registar evento</summary>
            <div class="sc_grid">
                <select id="sc_tipo_${id}">${Object.entries(SC_TIPOS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
                <input type="date" id="sc_data_${id}" value="${scToday()}">
                <input type="number" min="0" id="sc_qty_${id}" placeholder="Qtd. (ex: sementes germinadas)">
                <input type="text" id="sc_notas_${id}" placeholder="Notas (vaso, praga, adubo...)">
                <input type="file" accept="image/*" id="sc_foto_${id}" class="sc_full">
                <button class="btn-primary sc_full" onclick="scSaveEvent(${id}, this)">Guardar evento</button>
            </div>
        </details>
        <details class="sc_section">
            <summary>Origem das sementes</summary>
            <div class="sc_grid">
                <input type="text" id="sc_origin_${id}" placeholder="Fornecedor / fruto próprio" value="${scEsc(p.seed_origin)}">
                <input type="number" id="sc_year_${id}" placeholder="Ano" value="${p.seed_year ?? ''}">
                <select id="sc_parent_${id}" class="sc_full"><option value="">— Planta-mãe —</option>${parents}</select>
                <label class="sc_check sc_full"><input type="checkbox" id="sc_cross_${id}" ${p.cross_risk ? 'checked' : ''}> Risco de cruzamento</label>
                <button class="btn-primary sc_full" onclick="scSaveOrigin(${id})">Guardar origem</button>
            </div>
        </details>
        ${list}
    </div>`;
}

async function scLoadPhotos() {
    const imgs = [...document.querySelectorAll('.sc_photo[data-path]')];
    if (!imgs.length) return;
    const { data, error } = await _supabase.storage.from('plant-photos').createSignedUrls(imgs.map(i => i.dataset.path), 3600);
    if (error) return console.error('Erro ao carregar fotos', error);
    imgs.forEach((img, i) => { if (data[i]?.signedUrl) img.src = data[i].signedUrl; });
}

async function scResize(file) {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = Object.assign(document.createElement('canvas'), { width: bmp.width * k, height: bmp.height * k });
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.82));
}

async function scSaveEvent(plantId, btn) {
    const get = n => document.getElementById(`sc_${n}_${plantId}`);
    const tipo = get('tipo').value, qty = get('qty').value;
    if (tipo === 'germinacao' && !(Number(qty) > 0)) return alert('Indica quantas sementes germinaram.');
    if (!get('data').value) return alert('Indica a data!');
    btn.disabled = true;
    try {
        let foto_path = null;
        const file = get('foto').files[0];
        if (file) {
            foto_path = `${currentUserId}/${plantId}-${Date.now()}.jpg`;
            const up = await _supabase.storage.from('plant-photos').upload(foto_path, await scResize(file), { contentType: 'image/jpeg' });
            if (!dbOk(up, 'Erro ao enviar a foto')) return;
        }
        const res = await _supabase.from('plant_events').insert([{
            plant_id: plantId, tipo, data: get('data').value,
            quantidade: qty === '' ? null : parseInt(qty), notas: get('notas').value.trim() || null, foto_path
        }]);
        if (dbOk(res, 'Erro ao guardar o evento')) await loadFromSupabase();
    } catch (err) {
        alert('Erro ao guardar o evento: ' + err.message);
    } finally {
        btn.disabled = false;
    }
}

async function scDeleteEvent(id) {
    if (!confirm('Apagar evento?')) return;
    const ev = scEvents.find(e => e.id === id);
    if (!dbOk(await _supabase.from('plant_events').delete().eq('id', id), 'Erro ao apagar')) return;
    if (ev.foto_path) await _supabase.storage.from('plant-photos').remove([ev.foto_path]);
    loadFromSupabase();
}

async function scSaveOrigin(id) {
    const get = n => document.getElementById(`sc_${n}_${id}`);
    const res = await _supabase.from('plants').update({
        seed_origin:    get('origin').value.trim() || null,
        seed_year:      parseInt(get('year').value) || null,
        seed_parent_id: parseInt(get('parent').value) || null,
        cross_risk:     get('cross').checked
    }).eq('id', id);
    if (dbOk(res, 'Erro ao guardar a origem')) loadFromSupabase();
}
