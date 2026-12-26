// ── Estatísticas por época e variedade ─────────────────
function scStats() {
    const groups = {};
    plants.forEach(p => {
        const key = `${p.startDate.slice(0, 4)}|${p.variety.trim().toLowerCase()}`;
        const g = groups[key] ||= { ano: p.startDate.slice(0, 4), variedade: p.variety, sown: 0, germ: 0, days: [], fruits: 0, grams: 0, plantas: 0 };
        const germ = scEvents.filter(e => e.plant_id === p.id && e.tipo === 'germinacao').reduce((a, e) => a + (e.quantidade || 0), 0);
        const sown = p.history.find(h => historyType(h) === 'germinacao');
        if (germ && sown) { g.germ += germ; g.sown += historyQty(sown); }
        const harvests = p.history.filter(h => historyType(h) === 'colheita');
        if (!harvests.length) return;
        g.days.push(Math.min(...harvests.map(h => calculateDays(p.startDate, h.date))));
        g.plantas += Math.max(...harvests.map(h => historyFruits(h).length));
        harvests.forEach(h => {
            g.fruits += historyFruits(h).reduce((a, b) => a + b, 0);
            g.grams  += h.peso_g || 0;
        });
    });
    return Object.values(groups).sort((a, b) => b.ano.localeCompare(a.ano) || a.variedade.localeCompare(b.variedade));
}

function scRenderStats() {
    const avg = (a, b) => b ? (a / b).toFixed(1) : '—';
    const rows = scStats().map(g => `<tr>
        <td>${g.ano}</td><td>${scEsc(g.variedade)}</td>
        <td>${g.sown ? Math.round(g.germ / g.sown * 100) + '%' : '—'}</td>
        <td>${g.days.length ? Math.round(g.days.reduce((a, b) => a + b, 0) / g.days.length) : '—'}</td>
        <td>${g.fruits}</td><td>${g.grams || '—'}</td>
        <td>${avg(g.fruits, g.plantas)}</td><td>${g.grams ? avg(g.grams, g.plantas) : '—'}</td></tr>`).join('');
    document.getElementById('sc_stats').innerHTML = rows
        ? `<div class="sc_table_wrap"><table class="sc_table"><thead><tr><th>Época</th><th>Variedade</th><th>Germinação</th><th>Dias até colher</th><th>Frutos</th><th>Gramas</th><th>Frutos/planta</th><th>g/planta</th></tr></thead><tbody>${rows}</tbody></table></div>`
        : '<div class="sc_info">Ainda sem dados.</div>';
}
