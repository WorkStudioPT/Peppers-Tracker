/**
 * GARDEN TRACKER — SCRIPT COMPLETO
 * Pepper Tracker (Supabase) + Tabuleiros (Supabase) + Dark Mode
 */

// ════════════════════════════════════════════════════════
// SUPABASE
// ════════════════════════════════════════════════════════

const SUPABASE_URL = 'https://bjvjojpjhyujhyatrxlz.supabase.co';
const SUPABASE_KEY = 'sb_publishable_dvUvVnNBD2yKxKS_Y30b2w_KDozTYOE';
const _supabase = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const IMG_DEFAULT = "imagens/default.webp";
// ── IMAGE LIGHTBOX ────────────────────────────────────────────────
function openLightbox(src, e) {
    if (e) { e.stopPropagation(); e.preventDefault(); }
    const lb  = document.getElementById('imgLightbox');
    const img = document.getElementById('imgLightboxImg');
    if (!lb || !img) return;
    img.src = src;
    lb.classList.add('open');
    document.body.style.overflow = 'hidden';
}
function closeLightbox() {
    const lb = document.getElementById('imgLightbox');
    if (!lb) return;
    lb.classList.remove('open');
    document.body.style.overflow = '';
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeLightbox(); });
let currentUserId = null;
// ════════════════════════════════════════════════════════
// DARK MODE
// ════════════════════════════════════════════════════════

function toggleDark() {
    const html   = document.documentElement;
    const isDark = html.getAttribute('data-theme') === 'dark';
    html.setAttribute('data-theme', isDark ? 'light' : 'dark');
    const icon = isDark ? '🌙' : '☀️';
    document.getElementById('darkToggleBtn').textContent = icon;
    const authBtn = document.getElementById('authDarkToggleBtn');
    if (authBtn) authBtn.textContent = icon;
    localStorage.setItem('theme', isDark ? 'light' : 'dark');
}
(function initTheme() {
    const saved = localStorage.getItem('theme');
    if (saved) {
        document.documentElement.setAttribute('data-theme', saved);
        document.addEventListener('DOMContentLoaded', () => {
            const icon = saved === 'dark' ? '☀️' : '🌙';
            document.getElementById('darkToggleBtn').textContent = icon;
            const authBtn = document.getElementById('authDarkToggleBtn');
            if (authBtn) authBtn.textContent = icon;
        });
    }
})();
// ════════════════════════════════════════════════════════
// TABS
// ════════════════════════════════════════════════════════

async function switchTab(tab) {
    localStorage.setItem('activeTab', tab);
    ['tracker', 'tray', 'catalogo', 'nfc', 'stats'].forEach(t => {
        document.getElementById(`panel-${t}`).style.display = t === tab ? '' : 'none';
        document.getElementById(`tab-${t}`).classList.toggle('active', t === tab);
    });
    if (tab === 'tray') { tRenderSeeds(); tRenderTrays(); }
    if (tab === 'catalogo') { catalogTabInit(); }
    if (tab === 'stats') { scRenderStats(); }
    if (tab === 'nfc') {
        if (nfcTags.length === 0) { nfcRenderLoading(); await nfcLoadTags(); }
        nfcRender();
    }
}
// ── ERROS SUPABASE ─────────────────────────────────────
function dbOk(res, msg) {
    const error = Array.isArray(res) ? res.find(r => r.error)?.error : res.error;
    if (!error) return true;
    console.error(msg, error);
    alert(msg + ': ' + error.message);
    return false;
}
