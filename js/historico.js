// ── HISTÓRICO (dados estruturados, compatível com registos antigos) ──
function historyType(h) {
    if (h.tipo) return h.tipo;
    if (h.text.includes('Colheita:')) return 'colheita';
    if (h.text.includes('Plantação:')) return 'plantacao';
    return 'germinacao';
}
function historyFruits(h) {
    if (h.frutos) return h.frutos;
    return [...h.text.matchAll(/font-bold[^>]*>(\d+)</g)].map(m => parseInt(m[1]));
}
function historyQty(h) {
    if (historyType(h) === 'colheita') return historyFruits(h).length;
    if (h.qty != null) return h.qty;
    return parseInt(h.text.match(/(?:Germinação|Plantação): (\d+)/)?.[1]) || 0;
}
// Gera o texto de todos os registos a partir dos dados
function buildHistory(history) {
    const startDate = history[0].date;
    let germ = null;
    return history.map(h => {
        const tipo = historyType(h);
        const days = calculateDays(startDate, h.date);
        const item = { id: h.id, date: h.date, tipo };
        if (tipo === 'colheita') {
            item.frutos = historyFruits(h);
            item.qty    = item.frutos.length;
            item.peso_g = h.peso_g || 0;
            const total = item.frutos.reduce((a, b) => a + b, 0);
            const rows  = item.frutos.map((v, i) =>
                `<tr><td class="border px-2 py-1">P${i + 1}</td><td class="border px-2 py-1 text-center font-bold" style="color:var(--orange)">${v}</td></tr>`).join('');
            item.text = `<div style="font-weight:700;color:var(--orange);margin-bottom:4px">🍎 Colheita: Total ${total} frutos${item.peso_g ? ` · ${item.peso_g} g` : ''} (Dia ${days})</div><table class="harvest-table"><tbody>${rows}</tbody></table>`;
        } else if (tipo === 'germinacao') {
            item.qty  = germ = historyQty(h);
            item.text = `🌱 Germinação: ${item.qty} sementes iniciadas.`;
        } else {
            item.qty  = germ === null ? historyQty(h) : Math.min(historyQty(h), germ);
            item.text = germ
                ? `🌿 Plantação: ${item.qty}/${germ} plantas. Taxa: ${Math.round((item.qty / germ) * 100)}% (Dia ${days}).`
                : `🌿 Plantação: ${item.qty} plantas.`;
        }
        return item;
    });
}
// Etapa, quantidade e datas da planta derivam do histórico
function plantFromHistory(history) {
    const built = buildHistory(history);
    const last  = built[built.length - 1];
    return {
        history:     built,
        stage:       { germinacao: 'Germinação', plantacao: 'Plantação', colheita: 'Colheita' }[last.tipo],
        quantity:    last.qty,
        startDate:   built[0].date,
        lastUpdated: last.date,
    };
}
function calculateDays(s, e) {
    const start = new Date(s), end = new Date(e);
    start.setHours(0, 0, 0, 0); end.setHours(0, 0, 0, 0);
    return Math.max(0, Math.floor((end - start) / 86400000));
}
