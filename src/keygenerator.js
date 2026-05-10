const EC = require('elliptic').ec;
const ec = new EC('secp256k1'); // Algoritma kurva eliptik standar industri

// Simulasi: Dokter mendaftar ke sistem rumah sakit
const doctorKey = ec.genKeyPair();
const DOCTOR_PUBLIC_KEY = doctorKey.getPublic('hex');
const DOCTOR_PRIVATE_KEY = doctorKey.getPrivate('hex');

console.log('\n--- KREDENSIAL DOKTER (SIMPAN DENGAN AMAN) ---');
console.log('Public Key (ID Dokter, akan masuk ke blok):\n', DOCTOR_PUBLIC_KEY);
console.log('\nPrivate Key (Hanya dokter yang tahu, untuk tanda tangan):\n', DOCTOR_PRIVATE_KEY);

module.exports = { ec, doctorKey, DOCTOR_PUBLIC_KEY };