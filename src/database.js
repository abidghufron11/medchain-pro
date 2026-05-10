// src/database.js
const crypto = require('crypto');

class OffChainDB {
    constructor() {
        this.records = new Map(); // Simulasi database (misal: MongoDB/PostgreSQL)
    }

    // Menyimpan data medis asli dan mengembalikan Hash-nya
    saveRecord(patientData) {
        const dataString = JSON.stringify(patientData);
        // Kita gunakan SHA-256 murni untuk identitas dokumen
        const documentHash = crypto.createHash('sha256').update(dataString).digest('hex');
        
        // Simpan di database terpisah (Off-Chain)
        this.records.set(documentHash, patientData);
        return documentHash;
    }

    getRecord(documentHash) {
        return this.records.get(documentHash);
    }
}

module.exports = new OffChainDB();