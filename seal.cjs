const s = require('libsodium-wrappers'); const fs = require('fs');
(async () => { await s.ready; const pk = JSON.parse(fs.readFileSync('pk.json'));
  const v = fs.readFileSync(process.argv[2], 'utf8').trim();
  const enc = s.crypto_box_seal(s.from_string(v), s.from_base64(pk.key, s.base64_variants.ORIGINAL));
  console.log(JSON.stringify({ encrypted_value: s.to_base64(enc, s.base64_variants.ORIGINAL), key_id: pk.key_id })); })();
