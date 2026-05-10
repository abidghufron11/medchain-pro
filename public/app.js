// --- 0. LOGIKA AUTENTIKASI (JWT) & LOGOUT ---
const loginOverlay = document.getElementById('login-overlay');
const btnLogout = document.getElementById('btn-logout');
const userDisplay = document.getElementById('user-display');

let currentUserToken = localStorage.getItem('medchain_token');
let currentUserRole = localStorage.getItem('medchain_role');
let currentUserName = localStorage.getItem('medchain_name');

if (currentUserToken) {
    if(loginOverlay) loginOverlay.style.display = 'none';
    if(btnLogout) btnLogout.style.display = 'inline-block';
    if(userDisplay) userDisplay.innerText = currentUserName || 'Node Aktif';
    adjustUIPerRole();
}

const btnLogin = document.getElementById('btn-login');
if(btnLogin) {
    btnLogin.addEventListener('click', async () => {
        const user = document.getElementById('login-username').value;
        const pass = document.getElementById('login-password').value;

        const res = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: user, password: pass })
        });

        if (res.ok) {
            const data = await res.json();
            localStorage.setItem('medchain_token', data.accessToken);
            localStorage.setItem('medchain_role', data.role);
            localStorage.setItem('medchain_name', data.name);
            window.location.reload(); 
        } else {
            alert("Login Gagal. Cek username/password.");
        }
    });
}

if(btnLogout) {
    btnLogout.addEventListener('click', () => {
        localStorage.removeItem('medchain_token');
        localStorage.removeItem('medchain_role');
        localStorage.removeItem('medchain_name');
        window.location.reload(); 
    });
}

function adjustUIPerRole() {
    const inputDataTab = document.querySelector('[data-target="input-data"]');
    const financeTab = document.querySelector('[data-target="finance"]');
    if (currentUserRole === 'PATIENT') {
        if(inputDataTab) inputDataTab.style.display = 'none';
        if(financeTab) financeTab.style.display = 'none';
    } else if (currentUserRole === 'DOCTOR') {
        if(financeTab) financeTab.style.display = 'none';
    }
}

function getAuthHeaders() {
    return { 'Content-Type': 'application/json', 'Authorization': `Bearer ${currentUserToken}` };
}

// --- 1. NAVIGASI UTAMA ---
const navItems = document.querySelectorAll('.nav-item');
const tabContents = document.querySelectorAll('.tab-content');

navItems.forEach(item => {
    item.addEventListener('click', (e) => {
        e.preventDefault();
        const target = item.getAttribute('data-target');

        navItems.forEach(i => i.classList.remove('active'));
        tabContents.forEach(c => c.classList.remove('active'));

        item.classList.add('active');
        const targetEl = document.getElementById(target);
        if(targetEl) targetEl.classList.add('active');
        
        if(target === 'dashboard' || target === 'blockchain') fetchBlockchain();
        if(target === 'network') fetchPeers();
        if(target === 'finance') fetchFinanceData();
    });
});

// --- 2. SUB-NAVIGASI FINANCE ---
document.querySelectorAll('.sub-nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.sub-nav-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.sub-content').forEach(c => c.classList.remove('active'));
        
        btn.classList.add('active');
        const targetSub = document.getElementById(`sub-${btn.getAttribute('data-sub')}`);
        if(targetSub) targetSub.classList.add('active');
        fetchFinanceData();
    });
});

// --- 3. LOGIKA BLOCKCHAIN & DASHBOARD ---
let globalBlocks = []; 

async function fetchBlockchain() {
    try {
        const response = await fetch('/api/blocks');
        globalBlocks = await response.json();
        
        document.getElementById('stat-blocks').innerText = globalBlocks.length;
        document.getElementById('stat-records').innerText = globalBlocks.length - 1;

        await renderRecentTable();
        renderChain(globalBlocks);
    } catch (error) {
        console.error("Gagal menarik data dari blockchain", error);
    }
}

async function renderRecentTable() {
    const tableBody = document.getElementById('recent-patient-table');
    const limitSelector = document.getElementById('limit-selector');
    const limit = limitSelector ? parseInt(limitSelector.value) : 10; 
    
    if(!tableBody) return;
    tableBody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding: 20px; color:var(--text-muted);">Menyinkronkan data...</td></tr>';
    
    let inpatientCount = 0;
    let outpatientCount = 0;
    let tableHtml = '';

    const validBlocks = [...globalBlocks].reverse().filter(b => b.index !== 0);
    const blocksToDisplay = validBlocks.slice(0, limit);

    const fetchPromises = blocksToDisplay.map(block => 
        fetch(`/api/record/${block.documentHash}`).then(res => res.ok ? res.json() : null)
    );
    
    const records = await Promise.all(fetchPromises);

    records.forEach((pData, index) => {
        if (!pData) return; 
        
        const block = blocksToDisplay[index];
        if(pData.SOURCE === 'in') inpatientCount++;
        else outpatientCount++;

        tableHtml += `
            <tr style="border-bottom: 1px solid #f1f5f9;">
                <td style="padding: 15px 8px; font-weight: 600;">#${block.index}</td>
                <td style="padding: 15px 8px; color: var(--text-muted);">${new Date(block.timestamp).toLocaleTimeString()}</td>
                <td style="padding: 15px 8px;">${pData.AGE} Thn</td>
                <td style="padding: 15px 8px;">
                    <span style="padding: 4px 10px; border-radius: 20px; font-size: 0.75rem; font-weight: 600; 
                    background: ${pData.SOURCE === 'in' ? '#fee2e2' : '#dcfce7'}; 
                    color: ${pData.SOURCE === 'in' ? '#ef4444' : '#10b981'};">
                        ${pData.SOURCE === 'in' ? 'Rawat Inap' : 'Rawat Jalan'}
                    </span>
                </td>
            </tr>
        `;
    });

    tableBody.innerHTML = tableHtml || '<tr><td colspan="4" style="text-align:center; padding: 20px;">Belum ada data pasien.</td></tr>';

    const countIn = document.getElementById('count-inpatient');
    const countOut = document.getElementById('count-outpatient');
    if(countIn) countIn.innerText = inpatientCount;
    if(countOut) countOut.innerText = outpatientCount;
}

window.renderRecentTable = renderRecentTable;

function renderChain(blocks) {
    const chainContainer = document.getElementById('chainContainer');
    if(!chainContainer) return;
    chainContainer.innerHTML = '';
    
    blocks.forEach((block, index) => {
        const blockElement = document.createElement('div');
        blockElement.className = 'block-card';
        blockElement.onclick = () => showBlockDetails(block);
        
        const isSigned = block.signature ? '✅ Tersertifikasi' : '';
        
        blockElement.innerHTML = `
            <div class="block-header">
                <span>Blok #${block.index}</span>
                <span style="font-size: 0.8em; color: var(--primary);">${isSigned}</span>
            </div>
            <div class="hash-preview">Hash: ${block.hash.substring(0, 16)}...</div>
        `;
        chainContainer.appendChild(blockElement);

        if (index < blocks.length - 1) {
            const link = document.createElement('div');
            link.className = 'chain-link';
            chainContainer.appendChild(link);
        }
    });
}

async function showBlockDetails(block) {
    const blockDetails = document.getElementById('blockDetails');
    if(!blockDetails) return;
    
    let cryptoHtml = `
        <div class="crypto-data">
            <div><span class="hash-label">Timestamp:</span> ${new Date(block.timestamp).toLocaleString()}</div>
            <div><span class="hash-label">Block Hash (SHA-256):</span> <br><span style="color:var(--primary)">${block.hash}</span></div>
            <div><span class="hash-label">Previous Hash:</span> <br>${block.previousHash}</div>
    `;

    if (block.index !== 0) {
        cryptoHtml += `
            <div style="margin-top: 12px; padding-top: 12px; border-top: 1px dashed var(--border);">
                <span class="hash-label">Issuer Public Key (ID Dokter):</span> <br><span style="font-size: 0.75rem;">${block.issuerPublicKey}</span>
            </div>
            <div>
                <span class="hash-label">Digital Signature (ECDSA):</span> <br><span style="font-size: 0.75rem; color: #059669; word-break: break-all;">${block.signature}</span>
            </div>
            <div style="margin-top: 8px;">
                <span class="hash-label">Document Hash (Off-Chain):</span> <br><span style="font-size: 0.75rem; color: #dc2626;">${block.documentHash}</span>
            </div>
        `;
    }
    cryptoHtml += `</div>`;
    blockDetails.innerHTML = cryptoHtml + `<hr style="border: 0; border-top: 1px solid var(--border); margin: 24px 0;">`;

    if (block.index === 0) {
        blockDetails.innerHTML += `<p style="color:var(--text-muted)">Genesis Block - Sistem Utama Rumah Sakit</p>`;
    } else {
        blockDetails.innerHTML += `<div id="offchain-data-container"><p style="color:var(--text-muted)">Mengambil data medis dari Off-Chain DB...</p></div>`;
        try {
            const response = await fetch(`/api/record/${block.documentHash}`);
            if (response.ok) {
                const d = await response.json();
                document.getElementById('offchain-data-container').innerHTML = `
                    <h3 style="margin-bottom: 16px; font-weight: 600;">Data Pemeriksaan Lab</h3>
                    <div class="data-grid">
                        <div class="data-item"><div class="data-label">Age</div><div class="data-value">${d.AGE}</div></div>
                        <div class="data-item"><div class="data-label">Sex</div><div class="data-value">${d.SEX}</div></div>
                        <div class="data-item"><div class="data-label">Haematocrit</div><div class="data-value">${d.HAEMATOCRIT}</div></div>
                        <div class="data-item"><div class="data-label">Haemoglobins</div><div class="data-value">${d.HAEMOGLOBINS}</div></div>
                        <div class="data-item"><div class="data-label">Leucocyte</div><div class="data-value">${d.LEUCOCYTE}</div></div>
                        <div class="data-item"><div class="data-label">Treatment</div><div class="data-value">${d.SOURCE === 'in' ? 'Rawat Inap' : 'Rawat Jalan'}</div></div>
                    </div>
                `;
            }
        } catch (error) {
            document.getElementById('offchain-data-container').innerHTML = `<p style="color:red">Gagal terhubung ke Database Off-Chain.</p>`;
        }
    }
}

// --- 4. LOGIKA FINANSIAL ---
async function fetchFinanceData() {
    try {
        const statRes = await fetch('/api/finance/stats', { headers: getAuthHeaders() });
        if(!statRes.ok) throw new Error("Akses Ditolak");
        const stats = await statRes.json();
        
        document.getElementById('hosp-balance').innerText = stats.balance.toLocaleString();
        document.getElementById('hosp-income').innerText = stats.totalIncome.toLocaleString();
        document.getElementById('hosp-rewards').innerText = stats.miningRewards.toLocaleString();
        document.getElementById('active-wallets').innerText = stats.activeWallets;

        const histRes = await fetch('/api/finance/history', { headers: getAuthHeaders() });
        const history = await histRes.json();

        document.getElementById('patient-wallet-table').innerHTML = history.patientWallets.map(([addr, data]) => `
            <tr><td>${data.name}</td><td><code style="color:var(--primary)">${addr}</code></td><td style="font-weight:bold;">${data.balance} MED</td></tr>
        `).join('');

        // Trik Clone menggunakan syntax penyebaran [...array] agar rendering selalu merespon dari yang terbaru
        document.getElementById('tx-table-body').innerHTML = [...history.transactions].reverse().map(tx => `
            <tr><td><code style="color:#64748b">${tx.id}</code></td><td>${tx.from.substring(0,18)}...</td><td>${tx.to.substring(0,18)}...</td><td style="font-weight:bold; color: ${tx.type === 'Mining Reward' ? '#10b981' : '#2563eb'}">+${tx.amount} MED</td><td>${tx.type}</td></tr>
        `).join('');

        document.getElementById('sc-table-body').innerHTML = [...history.smartContracts].reverse().map(sc => `
            <tr>
                <td><span style="font-weight:700">${sc.contractId}</span></td>
                <td><span style="background:#dcfce7; color:#10b981; padding:4px 10px; border-radius:12px; font-weight:600;">${sc.status}</span></td>
                <td>${sc.condition}</td>
                <td><code>${sc.patientWalletId.substring(0,15)}...</code></td>
                <td>${new Date(sc.executedDate).toLocaleString()}</td>
            </tr>
        `).join('');
    } catch(err) {
        console.error("Gagal mengambil data finansial", err);
        alert("Otorisasi Gagal: Menu Finance hanya untuk Administrator.");
        const dashBtn = document.querySelector('[data-target="dashboard"]');
        if(dashBtn) dashBtn.click();
    }
}

// --- 5. LOGIKA FORM INPUT MANUAL ---
const patientForm = document.getElementById('patientForm');
if(patientForm) {
    patientForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const formData = new FormData(patientForm);
        const data = Object.fromEntries(formData.entries());

        const btn = e.target.querySelector('button');
        btn.innerText = "Mengeksekusi Smart Contract...";
        btn.disabled = true;

        try {
            const response = await fetch('/api/mine', {
                method: 'POST',
                headers: getAuthHeaders(),
                body: JSON.stringify(data)
            });
            
            if(response.ok) {
                alert("Berhasil! Biaya Smart Contract (10 MED) telah dipotong dari Wallet Pasien.");
                patientForm.reset();
                
                // Refresh seluruh global state setelah sukses registrasi baru
                await fetchBlockchain(); 
                
                const explorerBtn = document.querySelector('[data-target="blockchain"]');
                if(explorerBtn) explorerBtn.click();
            } else {
                const err = await response.json();
                alert("Gagal: " + err.error);
            }
        } catch (err) {
            alert("Gagal terhubung ke jaringan.");
        } finally {
            btn.innerText = "Eksekusi Smart Contract & Amankan";
            btn.disabled = false;
        }
    });
}

// --- 6. INFO JARINGAN (PEERS) ---
async function fetchPeers() {
    try {
        const response = await fetch('/api/peers');
        const data = await response.json();
        const statPeers = document.getElementById('stat-peers');
        if(statPeers) statPeers.innerText = data.count;
        
        const list = document.getElementById('peerList');
        if(list) {
            list.innerHTML = data.peers.length ? data.peers.map(p => `<li>📡 Node Tersambung: ${p}</li>`).join('') : '<li>Tidak ada node luar terhubung. Menunggu koneksi P2P...</li>';
        }
    } catch(e) {
        console.error(e);
    }
}

// Inisialisasi awal saat halaman dimuat
fetchBlockchain();
fetchPeers();