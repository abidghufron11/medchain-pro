const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const path = require('path');
const { Block, Blockchain } = require('./src/blockchain');
const readPatientData = require('./src/dataLoader');
const offChainDB = require('./src/database'); 
const P2PServer = require('./src/p2p');       
const { doctorKey, DOCTOR_PUBLIC_KEY } = require('./src/keygenerator'); 

// 1. INISIALISASI CORE DEPENDENCIES
const hospitalChain = new Blockchain();
const p2pServer = new P2PServer(hospitalChain);

// 2. KONFIGURASI API SERVER
const app = express();
app.use(express.json());
app.use(cors());
app.use(express.static('public')); 

// 3. PENGATURAN KEAMANAN & RBAC
const JWT_SECRET = "SUPER_SECRET_MEDCHAIN_2026"; 
const usersDB = [
    { username: "admin", password: "123", role: "ADMIN", name: "Direktur RS" },
    { username: "dokter1", password: "123", role: "DOCTOR", name: "Dr. Tirta" },
    { username: "pasien1", password: "123", role: "PATIENT", name: "Budi Santoso" }
];

function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; 
    if (!token) return res.status(401).json({ error: "Akses Ditolak: Anda belum login." });

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.status(403).json({ error: "Sesi Kadaluarsa atau Token Tidak Valid." });
        req.user = user; 
        next();
    });
}

function requireRole(roles) {
    return (req, res, next) => {
        if (!roles.includes(req.user.role)) {
            return res.status(403).json({ error: `Otorisasi Gagal: Membutuhkan role ${roles.join(' / ')}` });
        }
        next();
    }
}

// 4. STATE FINANSIAL & PERSISTENT STORAGE
const STORAGE_FILE = path.join(__dirname, 'medchain_storage.json');

let hospitalWallet = { address: "HOSPITAL_MAIN_ROOT", balance: 1000, rewards: 0, income: 0 };
let transactions = [];
let smartContracts = [];
let patientWallets = new Map();
let offChainStorage = {}; // Backup fisik untuk data Off-Chain
let patientDataset = [];

// Fungsi untuk menyimpan data ke Hardisk (Mencegah Amnesia Server)
function saveData() {
    try {
        const data = {
            chain: hospitalChain.chain,
            hospitalWallet,
            transactions,
            smartContracts,
            patientWallets: Array.from(patientWallets.entries()),
            offChainStorage
        };
        fs.writeFileSync(STORAGE_FILE, JSON.stringify(data, null, 2));
    } catch (e) {
        console.error("[ERROR] Gagal menyimpan data ke disk:", e);
    }
}

// Fungsi untuk memulihkan data saat server restart
function loadData() {
    if (fs.existsSync(STORAGE_FILE)) {
        try {
            const raw = fs.readFileSync(STORAGE_FILE);
            const data = JSON.parse(raw);
            if (data.chain && data.chain.length > 0) {
                hospitalChain.chain = data.chain;
                hospitalWallet = data.hospitalWallet || hospitalWallet;
                transactions = data.transactions || [];
                smartContracts = data.smartContracts || [];
                if (data.patientWallets) patientWallets = new Map(data.patientWallets);
                offChainStorage = data.offChainStorage || {};
                return true;
            }
        } catch (e) {
            console.error("[ERROR] Gagal membaca storage:", e);
        }
    }
    return false;
}

// 5. MUAT DATA CSV & AUTO-SEED
readPatientData().then(data => {
    patientDataset = data;
    console.log(`[DATA] Berhasil memuat ${patientDataset.length} rekam medis dari CSV.`);

    const isLoaded = loadData();

    if (!isLoaded) {
        // Jika belum ada file storage, inisialisasi awal
        data.slice(0, 20).forEach((p, i) => {
            const addr = `MED_PATIENT_ADDR_${100 + i}`;
            patientWallets.set(addr, { balance: 100, name: `Patient ${i + 1}` });
        });

        if (hospitalChain.chain.length === 1 && patientDataset.length > 0) {
            console.log("[SISTEM] Melakukan auto-seed rekam medis & transaksi untuk dasbor...");
            for (let i = 0; i < 5; i++) {
                const randomPatient = patientDataset[Math.floor(Math.random() * patientDataset.length)];
                const documentHash = offChainDB.saveRecord(randomPatient);
                offChainStorage[documentHash] = randomPatient; // Simpan backup
                
                const newBlock = new Block(hospitalChain.chain.length, new Date().toISOString(), documentHash, DOCTOR_PUBLIC_KEY);
                newBlock.signBlock(doctorKey);
                hospitalChain.addBlock(newBlock);

                const walletList = Array.from(patientWallets.keys());
                const pAddr = walletList[Math.floor(Math.random() * walletList.length)];
                const patient = patientWallets.get(pAddr);
                const fee = 10; 
                const reward = 50;

                if(patient && patient.balance >= fee) {
                    patient.balance -= fee;
                    hospitalWallet.balance += (fee + reward);
                    hospitalWallet.income += fee;
                    hospitalWallet.rewards += reward;

                    transactions.push({ id: `TX-SEED-${Date.now()}-${i}`, from: pAddr, to: hospitalWallet.address, amount: fee, type: "Data Entry Fee" });
                    transactions.push({ id: `RW-SEED-${Date.now()}-${i}`, from: "NETWORK", to: hospitalWallet.address, amount: reward, type: "Mining Reward" });

                    smartContracts.push({
                        contractId: `SC-SEED-${Date.now()}-${i}`,
                        status: "Executed",
                        patientWalletId: pAddr,
                        hospitalWalletId: hospitalWallet.address,
                        condition: randomPatient.SOURCE === 'in' ? 'Rawat Inap' : 'Rawat Jalan',
                        createdDate: new Date().toISOString(),
                        executedDate: new Date().toISOString()
                    });
                }
            }
            saveData(); // Tulis auto-seed ke disk
            console.log("[SISTEM] Auto-seed selesai dan disimpan ke disk.");
        }
    } else {
        console.log("[SISTEM] Data sukses dipulihkan dari memori persisten.");
    }
});

// 6. ENDPOINTS PUBLIK
app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    const user = usersDB.find(u => u.username === username && u.password === password);
    if (!user) return res.status(401).json({ error: "Kredensial tidak valid" });

    const accessToken = jwt.sign({ username: user.username, role: user.role, name: user.name }, JWT_SECRET, { expiresIn: '2h' });
    res.json({ accessToken, role: user.role, name: user.name });
});

app.get('/api/blocks', (req, res) => {
    res.json(hospitalChain.chain);
});

// Mengambil data medis (Cek Storage kita dulu, baru OffChainDB memori)
app.get('/api/record/:hash', (req, res) => {
    let record = offChainDB.getRecord(req.params.hash);
    if (!record && offChainStorage[req.params.hash]) {
        record = offChainStorage[req.params.hash];
    }
    
    if (record) res.json(record);
    else res.status(404).json({ error: "Data tidak ditemukan" });
});

app.get('/api/peers', (req, res) => {
    res.json({
        count: p2pServer.sockets.length,
        peers: p2pServer.sockets.map(s => s._url || 'Inbound Connection')
    });
});

// 7. ENDPOINTS TERPROTEKSI

// [PERBAIKAN]: Menambahkan 'ADMIN' ke dalam requireRole agar memiliki hak penuh untuk Input Data & Smart Contract
app.post('/api/mine', authenticateToken, requireRole(['DOCTOR', 'ADMIN']), (req, res) => {
    const walletList = Array.from(patientWallets.keys());
    const pAddr = walletList[Math.floor(Math.random() * walletList.length)];
    const patient = patientWallets.get(pAddr);

    const fee = 10;
    const reward = 50;

    if (!patient || patient.balance < fee) {
        return res.status(400).json({ error: "Saldo MED Pasien tidak cukup." });
    }

    try {
        let patientData = (req.body && Object.keys(req.body).length > 0) ? req.body : patientDataset[Math.floor(Math.random() * patientDataset.length)];
        const documentHash = offChainDB.saveRecord(patientData);
        offChainStorage[documentHash] = patientData; // Backup ke storage
        
        const newBlock = new Block(hospitalChain.chain.length, new Date().toISOString(), documentHash, DOCTOR_PUBLIC_KEY);
        newBlock.signBlock(doctorKey);
        hospitalChain.addBlock(newBlock);

        // Eksekusi Smart Contract
        patient.balance -= fee;
        hospitalWallet.balance += (fee + reward);
        hospitalWallet.income += fee;
        hospitalWallet.rewards += reward;

        transactions.push({ id: `TX-${Date.now()}`, from: pAddr, to: hospitalWallet.address, amount: fee, type: "Data Entry Fee" });
        transactions.push({ id: `RW-${Date.now()}`, from: "NETWORK", to: hospitalWallet.address, amount: reward, type: "Mining Reward" });

        smartContracts.push({
            contractId: `SC-${Date.now()}`,
            status: "Executed",
            patientWalletId: pAddr,
            hospitalWalletId: hospitalWallet.address,
            condition: patientData.SOURCE === 'in' ? 'Rawat Inap' : 'Rawat Jalan',
            createdDate: new Date().toISOString(),
            executedDate: new Date().toISOString()
        });

        p2pServer.syncChains();
        saveData(); // Tulis data rekam medis dan transaksi terbaru ke Disk!

        res.status(201).json({ message: "Blok ditambah & Smart Contract dieksekusi", block: newBlock });
    } catch (error) {
        res.status(400).json({ error: error.message });
    }
});

app.get('/api/finance/stats', authenticateToken, requireRole(['ADMIN']), (req, res) => {
    res.json({
        walletAddress: hospitalWallet.address,
        balance: hospitalWallet.balance,
        totalIncome: hospitalWallet.income,
        miningRewards: hospitalWallet.rewards,
        activeWallets: patientWallets.size + 1
    });
});

app.get('/api/finance/history', authenticateToken, requireRole(['ADMIN']), (req, res) => {
    res.json({ 
        transactions, 
        smartContracts, 
        patientWallets: Array.from(patientWallets.entries()) 
    });
});

// 8. JALANKAN SERVER
const HTTP_PORT = process.env.HTTP_PORT || 3000;
app.listen(HTTP_PORT, () => console.log(`[API] Server berjalan di http://localhost:${HTTP_PORT}`));
p2pServer.listen();