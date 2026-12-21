const crypto = require('node:crypto');
const derive = require('node:util').promisify(crypto.scrypt);
const random = () => crypto.randomBytes(32).toString('hex');
async function hash(password, salt = random()) {
  const key = await derive(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 67108864,
  });
  return salt + ':' + key.toString('hex');
}
async function verify(password, saved) {
  const candidate = await hash(password, saved?.split(':')[0]);
  return (
    !!saved &&
    crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(saved))
  );
}
module.exports = { hash, verify, random };
