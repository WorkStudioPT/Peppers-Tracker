// ── CATALOGO — fonte única de verdade, carregado da BD ──────────────
// Alimenta automaticamente: Tracker (datalist), Tabuleiros (picker), NFC (datalist)
// Entradas base (is_base=true) são partilhadas por todos os utilizadores via RLS
let CATALOGO     = [];  // todas as entradas: base + custom do utilizador
let catalogCustom = []; // apenas entradas custom (is_base=false) do utilizador

async function loadCatalogCustom() {
    const { data, error } = await _supabase
        .from('catalog_entries')
        .select('*')
        .order('is_base', { ascending: false }) // base primeiro
        .order('id',      { ascending: true });
    if (error) { console.error('[CATALOG] Erro ao carregar:', error.message); return; }
    const entries = data || [];
    CATALOGO      = entries.map(e => ({
        nome:            e.nome,
        img:             e.img || IMG_DEFAULT,
        shu:             e.shu ?? null,
        id:              e.id,
        is_base:         !!e.is_base,
        categoria:       e.categoria === 'Bolbo' ? 'Bolbos' : (e.categoria || 'Outro'),
        descricao:       e.descricao || '',
        sow_in:          e.sow_in    || null,
        sow_out:         e.sow_out   || null,
        plant:           e.plant     || null,
        harvest:         e.harvest   || null,
        germ_days:       e.germ_days || null,
        days_to_harvest: e.days_to_harvest || null,
        spacing:         e.spacing   || null,
        height:          e.height    || null,
        sun:             e.sun       || null,
        water:           e.water     || null,
    }));
    catalogCustom = entries.filter(e => !e.is_base);
    // Atualizar todos os sítios que dependem do catálogo
    loadCatalog();
    nfcPopulateCatalog();
    tRenderCatalogPicker();
}
async function catalogAddEntry() {
    const nome = document.getElementById('catalogNewName').value.trim();
    const img  = document.getElementById('catalogNewImg').value.trim() || IMG_DEFAULT;
    if (!nome) return alert('Indica o nome da variedade.');
    const { data, error } = await _supabase
        .from('catalog_entries')
        .insert([{ user_id: currentUserId, nome, img }])
        .select().single();
    if (error) return alert('Erro ao adicionar: ' + error.message);
    document.getElementById('catalogNewName').value = '';
    document.getElementById('catalogNewImg').value  = '';
    await loadCatalogCustom();
    renderCatalogManager();
}
async function catalogDeleteEntry(id) {
    if (!confirm('Remover esta variedade do catálogo?')) return;
    if (!dbOk(await _supabase.from('catalog_entries').delete().eq('id', id), 'Erro ao remover')) return;
    await loadCatalogCustom();
    renderCatalogManager();
}
function renderCatalogManager() {
    const el = document.getElementById('catalogManagerList');
    if (!el) return;
    if (catalogCustom.length === 0) {
        el.innerHTML = `<div style="font-size:11px;color:var(--text-faint);text-align:center;padding:8px 0">Sem variedades personalizadas</div>`;
        return;
    }
    el.innerHTML = catalogCustom.map(e => `
        <div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--border)">
            <img src="${e.img}" onerror="this.src='${IMG_DEFAULT}'" style="width:24px;height:24px;object-fit:contain;border-radius:4px;flex-shrink:0">
            <span style="flex:1;font-size:12px;font-weight:600;color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${e.nome}</span>
            <button onclick="catalogDeleteEntry(${e.id})"
                style="background:none;border:none;cursor:pointer;font-size:11px;color:var(--red);font-weight:700;flex-shrink:0">✕</button>
        </div>`).join('');
}
// Devolve a imagem do catálogo para um nome de semente
function getImgForSeed(name) {
    if (!name) return IMG_DEFAULT;
    const match = CATALOGO.find(c => c.nome.toLowerCase() === name.toLowerCase());
    return match ? match.img : IMG_DEFAULT;
}
function loadCatalog() {
    const dl = document.getElementById('pepperCatalog');
    if (!dl) return;
    dl.innerHTML = CATALOGO.map(c => `<option value="${c.nome}">`).join('');
}
// ════════════════════════════════════════════════════════
// CATÁLOGO TAB — categorias, variedades, info detalhada
// ════════════════════════════════════════════════════════

// ── Categorias com emoji e cor ─────────────────────────
const CAT_META = {
    'Ervas Aromáticas': { emoji: '🌿', color: '#27ae60', bg: '#edf5e8' },
    'Picantes':         { emoji: '🌶️', color: '#e53e3e', bg: '#fdf0ee' },
    'Legumes':          { emoji: '🥦', color: '#2980b9', bg: '#e8f2fb' },
    'Frutos':           { emoji: '🍅', color: '#e8a020', bg: '#fef4e8' },
    'Tubérculos':       { emoji: '🥔', color: '#b47d06', bg: '#fef4e8' },
    'Bolbos':           { emoji: '🧅', color: '#c07f39', bg: '#fef4e8' },
    'Flores':           { emoji: '🌸', color: '#8e44ad', bg: '#f5eaf9' },
    'Outro':            { emoji: '📦', color: '#7f8c8d', bg: '#f2f0eb' },
};
const MONTHS_PT = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
// ── Estado do catálogo tab ─────────────────────────────
let catalogTabEntries = []; // merged base + custom
let catalogActiveCat  = 'Todos';
let catalogDetailId   = null; // id or index being viewed

function catalogTabInit() {
    // CATALOGO ja tem tudo da BD (base + custom) carregado por loadCatalogCustom
    catalogTabEntries = CATALOGO.map(e => ({
        ...e,
        desc:    e.descricao || '',
        _id:     `db_${e.id}`,
        _custom: !e.is_base,
        _dbId:   e.id
    }));
    catalogRenderPills();
    catalogFilterRender();
}
function catalogRenderPills() {
    const el = document.getElementById('catalogCatPills');
    if (!el) return;
    const cats = ['Todos', ...Object.keys(CAT_META)];
    el.innerHTML = cats.map(c => {
        const meta = CAT_META[c];
        const active = c === catalogActiveCat;
        const style = active && meta
            ? `background:${meta.color};color:#fff;border-color:${meta.color}`
            : active
            ? 'background:var(--text);color:var(--bg-card);border-color:var(--text)'
            : '';
        return `<button class="cat-pill ${active ? 'active' : ''}" style="${style}" onclick="catalogSetCat('${c}')">
            ${meta ? meta.emoji + ' ' : ''}${c}
        </button>`;
    }).join('');
}
function catalogSetCat(cat) {
    catalogActiveCat = cat;
    catalogRenderPills();
    catalogFilterRender();
}
function catalogFilterRender() {
    const search = (document.getElementById('catalogSearch')?.value || '').toLowerCase();
    let entries = catalogTabEntries;
    if (catalogActiveCat !== 'Todos') {
        entries = entries.filter(e => e.categoria === catalogActiveCat);
    }
    if (search) {
        entries = entries.filter(e => e.nome.toLowerCase().includes(search) ||
            (e.descricao || '').toLowerCase().includes(search));
    }
    catalogRenderGrid(entries);
}
function catalogRenderGrid(entries) {
    const grid = document.getElementById('catalogGrid');
    if (!grid) return;
    if (entries.length === 0) {
        grid.innerHTML = `<div style="text-align:center;padding:48px 20px;color:var(--text-muted)">
            <div style="font-size:36px;margin-bottom:12px">🌱</div>
            <div style="font-family:'Lora',serif;font-size:16px;font-weight:600">Sem variedades encontradas</div>
            <div style="font-size:12px;margin-top:6px">Tenta outra pesquisa ou adiciona uma nova variedade</div>
        </div>`;
        return;
    }

    // Group by category if showing all
    if (catalogActiveCat === 'Todos') {
        const groups = {};
        entries.forEach(e => {
            if (!groups[e.categoria]) groups[e.categoria] = [];
            groups[e.categoria].push(e);
        });
        grid.innerHTML = Object.entries(groups).map(([cat, items]) => {
            const meta = CAT_META[cat] || CAT_META['Outro'];
            return `
            <div style="margin-bottom:24px">
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">
                    <span style="font-size:18px">${meta.emoji}</span>
                    <span style="font-family:'Lora',serif;font-size:16px;font-weight:700">${cat}</span>
                    <span style="font-family:'DM Mono',monospace;font-size:10px;color:var(--text-faint)">(${items.length})</span>
                </div>
                <div class="catalog-grid">${items.map(e => catalogCardHTML(e)).join('')}</div>
            </div>`;
        }).join('');
    } else {
        grid.innerHTML = `<div class="catalog-grid">${entries.map(e => catalogCardHTML(e)).join('')}</div>`;
    }
}
function catalogCardHTML(e) {
    const meta = CAT_META[e.categoria] || CAT_META['Outro'];
    const shuBadge = e.shu != null
        ? `<div style="font-family:'DM Mono',monospace;font-size:9px;color:${meta.color};font-weight:700;margin-top:4px">${e.shu.toLocaleString()} SHU</div>`
        : '';
    const harvestBadge = e.harvest
        ? `<div style="font-size:10px;color:var(--text-faint);margin-top:4px">🍴 ${formatMonthRange(e.harvest)}</div>`
        : '';
    const customBadge = e._custom
        ? `<span style="font-size:9px;background:var(--green-bg);color:var(--green);padding:2px 6px;border-radius:6px;font-weight:700">CUSTOM</span>`
        : '';
    return `
    <div class="catalog-card" onclick="openCatalogDetail('${e._id}')">
        <div style="display:flex;gap:12px;align-items:flex-start">
            <div style="width:52px;height:52px;border-radius:10px;background:${meta.bg};border:1px solid ${meta.color}22;overflow:hidden;flex-shrink:0;display:flex;align-items:center;justify-content:center">
                <img src="${e.img || 'imagens/default.webp'}" alt="${e.nome}"
                    class="img-zoomable"
                    style="width:100%;height:100%;object-fit:contain"
                    onclick="openLightbox(this.src, event)"
                    onerror="this.src='imagens/default.webp'">
            </div>
            <div style="flex:1;min-width:0">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                    <span style="font-family:'Lora',serif;font-size:14px;font-weight:700">${e.nome}</span>
                    ${customBadge}
                </div>
                <div style="font-size:10px;color:${meta.color};font-weight:600;margin-top:2px">${meta.emoji} ${e.categoria}</div>
                ${shuBadge}
                ${harvestBadge}
                ${e.germ_days ? `<div style="font-size:10px;color:var(--text-faint);margin-top:3px">🌱 Germ. ${e.germ_days} dias</div>` : ''}
            </div>
        </div>
        ${e.descricao ? `<div style="font-size:11px;color:var(--text-muted);margin-top:10px;line-height:1.5;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${e.descricao}</div>` : ''}
    </div>`;
}
function formatMonthRange(str) {
    if (!str) return '';
    const parts = str.split('-');
    if (parts.length === 2) {
        const a = parseInt(parts[0]) - 1;
        const b = parseInt(parts[1]) - 1;
        if (!isNaN(a) && !isNaN(b) && MONTHS_PT[a] && MONTHS_PT[b])
            return MONTHS_PT[a] + ' – ' + MONTHS_PT[b];
    }
    return str;
}
function openCatalogDetail(id) {
    catalogDetailId = id;
    const e = catalogTabEntries.find(x => x._id === id);
    if (!e) return;
    const meta = CAT_META[e.categoria] || CAT_META['Outro'];

    document.getElementById('cdImg').src = e.img || 'imagens/default.webp';
    document.getElementById('cdName').textContent = e.nome;
    document.getElementById('cdCatBadge').innerHTML =
        `<span style="font-size:11px;font-weight:700;color:${meta.color}">${meta.emoji} ${e.categoria}</span>`;
    document.getElementById('cdDesc').textContent = e.descricao || '';

    // SHU
    const shuEl = document.getElementById('cdShu');
    if (e.shu != null) {
        shuEl.style.display = '';
        shuEl.innerHTML = `
            <div style="background:var(--red-bg);border:1px solid var(--red);border-radius:10px;padding:10px 14px;display:flex;align-items:center;gap:10px">
                <span style="font-size:20px">🌶️</span>
                <div>
                    <div style="font-family:'DM Mono',monospace;font-size:11px;font-weight:700;color:var(--red)">${e.shu.toLocaleString()} SHU</div>
                    <div style="font-size:10px;color:var(--text-faint)">${shuLevel(e.shu)}</div>
                </div>
            </div>`;
    } else {
        shuEl.style.display = 'none';
    }

    // Info grid
    const rows = [
        { icon: '🌱', label: 'Semear (interior)', val: formatMonthRange(e.sow_in) },
        { icon: '🌤️', label: 'Semear (exterior)',  val: formatMonthRange(e.sow_out) },
        { icon: '🌿', label: 'Plantar / Transpl.', val: formatMonthRange(e.plant) },
        { icon: '🍴', label: 'Colher',             val: formatMonthRange(e.harvest) },
        { icon: '⏱️', label: 'Germinação',         val: e.germ_days ? e.germ_days + ' dias' : null },
        { icon: '📅', label: 'Dias até colheita',  val: e.days_to_harvest ? e.days_to_harvest + ' dias' : null },
        { icon: '📏', label: 'Espaçamento',        val: e.spacing ? e.spacing + ' cm' : null },
        { icon: '📐', label: 'Altura',             val: e.height ? e.height + ' cm' : null },
        { icon: '☀️', label: 'Sol',                val: e.sun },
        { icon: '💧', label: 'Rega',               val: e.water },
    ].filter(r => r.val);

    document.getElementById('cdInfoGrid').innerHTML = rows.map(r => `
        <div class="catalog-info-item">
            <span style="font-size:16px">${r.icon}</span>
            <div>
                <div style="font-size:9px;text-transform:uppercase;letter-spacing:0.8px;color:var(--text-faint);font-weight:600">${r.label}</div>
                <div style="font-size:13px;font-weight:600;color:var(--text)">${r.val}</div>
            </div>
        </div>`).join('');

    // Month bars
    document.getElementById('cdExtraInfo').innerHTML = buildMonthBar(e);

    // Show/hide edit button
    document.getElementById('cdEditBtn').style.display = e._custom ? '' : 'none';

    document.getElementById('catalogDetailModal').classList.add('open');
}
function shuLevel(shu) {
    if (shu <= 0)      return 'Sem Picante';
    if (shu < 2500)    return 'Muito Suave';
    if (shu < 10000)   return 'Moderado';
    if (shu < 50000)   return 'Médio';
    if (shu < 250000)  return 'Forte';
    if (shu < 1000000) return 'Muito Forte';
    if (shu < 2000000) return 'Extremo';
    return '☢️ Nuclear';
}
function buildMonthBar(e) {
    const ranges = [
        { label: 'Semear Interior', range: e.sow_in, color: '#27ae60' },
        { label: 'Semear Exterior', range: e.sow_out, color: '#2980b9' },
        { label: 'Plantar',         range: e.plant,   color: '#8e44ad' },
        { label: 'Colheita',        range: e.harvest, color: '#e8a020' },
    ].filter(r => r.range);
    if (!ranges.length) return '';

    function parseRange(str) {
        const [a, b] = str.split('-').map(Number);
        return { a, b };
    }
    function inRange(m, str) {
        const { a, b } = parseRange(str);
        if (a <= b) return m >= a && m <= b;
        return m >= a || m <= b; // wrap-around (e.g. 10-3)
    }

    const bars = ranges.map(r => {
        const cells = Array.from({ length: 12 }, (_, i) => {
            const active = inRange(i + 1, r.range);
            return `<div style="flex:1;height:10px;background:${active ? r.color : 'var(--border)'};border-radius:3px"></div>`;
        }).join('');
        return `
        <div style="margin-bottom:8px">
            <div style="font-size:10px;font-weight:600;color:var(--text-muted);margin-bottom:4px">${r.label}</div>
            <div style="display:flex;gap:2px">${cells}</div>
        </div>`;
    }).join('');

    const header = `<div style="display:flex;gap:2px;margin-bottom:4px">
        ${MONTHS_PT.map(m => `<div style="flex:1;text-align:center;font-size:8px;color:var(--text-faint);font-family:'DM Mono',monospace">${m}</div>`).join('')}
    </div>`;

    return `
    <div style="background:var(--bg-subtle);border:1px solid var(--border);border-radius:12px;padding:14px">
        <div style="font-family:'DM Mono',monospace;font-size:9px;text-transform:uppercase;letter-spacing:2px;color:var(--text-faint);margin-bottom:12px">Calendário anual</div>
        ${header}${bars}
    </div>`;
}
function closeCatalogDetailModal() {
    document.getElementById('catalogDetailModal').classList.remove('open');
}
function openEditCatalogFromDetail() {
    closeCatalogDetailModal();
    const e = catalogTabEntries.find(x => x._id === catalogDetailId);
    if (!e || !e._custom) return;
    openEditCatalogModal(e._dbId);
}
// ── Add/Edit Modal ─────────────────────────────────────

function openAddCatalogModal() {
    document.getElementById('catalogAddModalTitle').textContent = 'Nova Variedade';
    document.getElementById('catalogEditId').value = '';
    ['camName','camDesc','camImg','camSowIn','camSowOut','camPlant','camHarvest',
     'camGermDays','camDaysToHarvest','camSpacing','camHeight','camShu'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    document.getElementById('camCat').value = 'Ervas Aromáticas';
    document.getElementById('camSun').value = '';
    document.getElementById('camWater').value = '';
    document.getElementById('catalogAddModal').classList.add('open');
}
function openEditCatalogModal(dbId) {
    const e = catalogCustom.find(x => x.id === dbId);
    if (!e) return;
    document.getElementById('catalogAddModalTitle').textContent = 'Editar Variedade';
    document.getElementById('catalogEditId').value = dbId;
    document.getElementById('camName').value          = e.nome || '';
    document.getElementById('camCat').value           = e.categoria || 'Outro';
    document.getElementById('camDesc').value          = e.descricao || '';
    document.getElementById('camImg').value           = e.img === IMG_DEFAULT ? '' : (e.img || '');
    document.getElementById('camSowIn').value         = e.sow_in || '';
    document.getElementById('camSowOut').value        = e.sow_out || '';
    document.getElementById('camPlant').value         = e.plant || '';
    document.getElementById('camHarvest').value       = e.harvest || '';
    document.getElementById('camGermDays').value      = e.germ_days || '';
    document.getElementById('camDaysToHarvest').value = e.days_to_harvest || '';
    document.getElementById('camSpacing').value       = e.spacing || '';
    document.getElementById('camHeight').value        = e.height || '';
    document.getElementById('camSun').value           = e.sun || '';
    document.getElementById('camWater').value         = e.water || '';
    document.getElementById('camShu').value           = e.shu != null ? e.shu : '';
    document.getElementById('catalogAddModal').classList.add('open');
}
function closeCatalogAddModal() {
    document.getElementById('catalogAddModal').classList.remove('open');
}
async function saveCatalogEntry() {
    const nome = document.getElementById('camName').value.trim();
    if (!nome) return alert('Indica o nome da variedade.');
    const img  = document.getElementById('camImg').value.trim() || IMG_DEFAULT;
    const shuRaw = document.getElementById('camShu').value.trim();
    const payload = {
        user_id:          currentUserId,
        nome,
        img,
        categoria:        document.getElementById('camCat').value,
        descricao:        document.getElementById('camDesc').value.trim(),
        sow_in:           document.getElementById('camSowIn').value.trim() || null,
        sow_out:          document.getElementById('camSowOut').value.trim() || null,
        plant:            document.getElementById('camPlant').value.trim() || null,
        harvest:          document.getElementById('camHarvest').value.trim() || null,
        germ_days:        document.getElementById('camGermDays').value.trim() || null,
        days_to_harvest:  document.getElementById('camDaysToHarvest').value.trim() || null,
        spacing:          document.getElementById('camSpacing').value.trim() || null,
        height:           document.getElementById('camHeight').value.trim() || null,
        sun:              document.getElementById('camSun').value || null,
        water:            document.getElementById('camWater').value || null,
        shu:              shuRaw !== '' ? parseInt(shuRaw) : null,
    };
    const editId = document.getElementById('catalogEditId').value;
    if (editId) {
        const { error } = await _supabase.from('catalog_entries').update(payload).eq('id', editId);
        if (error) return alert('Erro ao guardar: ' + error.message);
    } else {
        const { error } = await _supabase.from('catalog_entries').insert([payload]);
        if (error) return alert('Erro ao adicionar: ' + error.message);
    }
    closeCatalogAddModal();
    await loadCatalogCustom();
    catalogTabInit();
}
// Backdrop close for catalog modals
document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('catalogDetailModal')?.addEventListener('click', function(e) {
        if (e.target === this) closeCatalogDetailModal();
    });
    document.getElementById('catalogAddModal')?.addEventListener('click', function(e) {
        if (e.target === this) closeCatalogAddModal();
    });
});
function getSeedImg(s) {
    // Tenta primeiro o catálogo (fonte de verdade)
    const fromCatalog = CATALOGO.find(c => c.nome.toLowerCase() === (s.name || '').toLowerCase());
    if (fromCatalog && fromCatalog.img && fromCatalog.img !== IMG_DEFAULT) {
        return fromCatalog.img;
    }
    // Fallback: imagem guardada na própria seed
    if (s.img && s.img !== IMG_DEFAULT) return s.img;
    return IMG_DEFAULT;
}
