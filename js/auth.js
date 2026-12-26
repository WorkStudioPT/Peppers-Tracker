let isSignUpMode = false;
// ════════════════════════════════════════════════════════
// AUTH
// ════════════════════════════════════════════════════════

_supabase.auth.onAuthStateChange((event, session) => {
    if (session) {
        currentUserId = session.user.id;
        document.getElementById('authOverlay').classList.add('hidden');
        document.getElementById('appContent').style.display = '';
        document.getElementById('userEmailLabel').innerText = session.user.email;
        document.getElementById('startDate').valueAsDate = new Date();
        loadCatalog();

        // Run all 3 data sources in parallel instead of sequentially
        const urlParams = new URLSearchParams(window.location.search);
        const nfcId     = urlParams.get('nfc_id');
        if (nfcId) window.history.replaceState({}, '', window.location.pathname);

        // loadCatalogCustom MUST run first — tInit depends on CATALOGO being populated
        loadCatalogCustom().then(() => Promise.all([
            loadFromSupabase(),
            tInit(),
            nfcLoadTags(),
        ])).then(() => {
            if (nfcId) {
                switchTab('nfc');
                const tag = nfcTags.find(t => t.id == nfcId);
                nfcShowResultModal(tag, tag ? null : { raw: 'ID: ' + nfcId }, null);
            } else {
                const saved = localStorage.getItem('activeTab');
                if (saved && saved !== 'tracker') switchTab(saved);
            }
        });
    } else {
        currentUserId = null;
        document.getElementById('authOverlay').classList.remove('hidden');
        document.getElementById('appContent').style.display = 'none';
    }
});
async function handleAuth() {
    const email    = document.getElementById('authEmail').value;
    const password = document.getElementById('authPassword').value;
    if (!email || !password) return alert("Preenche os dados!");
    const { error } = isSignUpMode
        ? await _supabase.auth.signUp({ email, password })
        : await _supabase.auth.signInWithPassword({ email, password });
    if (error) alert(error.message);
}
function toggleAuthMode() {
    isSignUpMode = !isSignUpMode;
    document.getElementById('authSubtitle').innerText = isSignUpMode ? 'Criar uma conta nova' : 'Bem-vindo de volta';
    document.getElementById('authPrimaryBtn').innerText = isSignUpMode ? 'Registar' : 'Entrar';
    document.getElementById('authSecondaryBtn').innerHTML = isSignUpMode
        ? 'Já tens conta? <span style="color:var(--green)">Entrar</span>'
        : 'Não tens conta? <span style="color:var(--green)">Criar registo</span>';
}
async function handleLogout() { await _supabase.auth.signOut(); }
async function handleForgotPassword() {
    const email = document.getElementById('authEmail').value.trim();
    if (!email) return alert('Introduz o teu email primeiro.');
    const { error } = await _supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.href
    });
    if (error) alert('Erro: ' + error.message);
    else alert('Email de recuperação enviado para ' + email + '. Verifica a caixa de entrada.');
}
