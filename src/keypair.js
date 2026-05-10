// src/keypair.js
const EC = require('elliptic').ec;
const ec = new EC('secp256k1'); // Algoritma yang sama dengan Bitcoin

// Dokter mendaftar dan mendapatkan Private Key & Public Key
const doctorKey = ec.genKeyPair();
const doctorPublicKey = doctorKey.getPublic('hex');
const doctorPrivateKey = doctorKey.getPrivate('hex');

console.log('--- KREDENSIAL DOKTER ---');
console.log('Public Key (ID Dokter):', doctorPublicKey);
console.log('Private Key (RAHASIA):', doctorPrivateKey);

module.exports = { ec, doctorKey, doctorPublicKey };