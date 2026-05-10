const SHA256 = require('crypto-js/sha256');
const { ec } = require('./keygenerator');

class Block {
    // Parameter documentHash akan berisi hash dari data medis yang disimpan di database off-chain
    constructor(index, timestamp, documentHash, issuerPublicKey, previousHash = '') {
        this.index = index;
        this.timestamp = timestamp;
        this.documentHash = documentHash;
        this.issuerPublicKey = issuerPublicKey;
        this.previousHash = previousHash;
        this.hash = this.calculateHash();
        this.signature = '';
    }

    // Menghasilkan identitas unik dari blok ini
    calculateHash() {
        return SHA256(this.index + this.previousHash + this.timestamp + this.documentHash).toString();
    }

    signBlock(signingKey) {
        // Di sini kita bisa menambahkan tanda tangan digital menggunakan privateKey
        // untuk memastikan bahwa hanya dokter yang berwenang yang dapat menambahkan blok
        // Implementasi tanda tangan digital bisa menggunakan elliptic curve cryptography (ECC)
        if (signingKey.getPublic('hex') !== this.issuerPublicKey) {
            throw new Error("Anda tidak berhak menandatangani rekam medis ini");
        }
        const hashTx = this.calculateHash();
        const sig = signingKey.sign(hashTx, 'base64');
        this.signature = sig.toDER('hex');
    }

    isValid() {
        if (this.index ===0) return true; // Genesis block dimaafkan
        if (!this.signature || this.signature.length === 0) {
            throw new Error("Blok tidak memiliki tanda tangan digital");
        }
        const publicKey = ec.keyFromPublic(this.issuerPublicKey, 'hex');
        return publicKey.verify(this.calculateHash(), this.signature);
}
}

class Blockchain {
    constructor() {
        this.chain = [this.createGenesisBlock()];
    }

    createGenesisBlock() {
        return new Block(0, new Date().toISOString(), { status: "Genesis Block - Sistem Utama Rumah Sakit" }, "0");
    }

    getLatestBlock() {
        return this.chain[this.chain.length - 1];
    }

    addBlock(newBlock) {
        // Validasi ketat sebelum masuk ke chain lokal
        if (!newBlock.issuerPublicKey || !newBlock.signature) {
            throw new Error('Blok harus menyertakan Public Key dan Tanda Tangan!');
        }
        if (!newBlock.isValid()) {
            throw new Error('Blok ditolak: Tanda tangan digital tidak valid/telah dimanipulasi!');
        }

        newBlock.previousHash = this.getLatestBlock().hash;
        newBlock.hash = newBlock.calculateHash();
        this.chain.push(newBlock);
    }

    // Validasi integritas data (Mencegah data lab diubah)
    isChainValid() {
        for (let i = 1; i < this.chain.length; i++) {
            const currentBlock = this.chain[i];
            const previousBlock = this.chain[i - 1];

            if (!currentBlock.isValid()) return false; // Validasi tanda tangan digital setiap blok
            if (currentBlock.hash !== currentBlock.calculateHash()) return false;
            if (currentBlock.previousHash !== previousBlock.hash) return false;
        }
        return true;
    }
}

module.exports = { Block, Blockchain };