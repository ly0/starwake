// Player identity stays local until the normal WS handshake. This file
// contains a passphrase-encrypted credential, never an editable save.
const encode = (x) => new TextEncoder().encode(x)
const bytesB64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b)))
function decode(text, len) {
  const data = Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
  if (data.length !== len) throw Error('invalid')
  return data
}
const version = 'starwake-passport-v1'
const aad = encode(version)
const random = (len) => crypto.getRandomValues(new Uint8Array(len))
async function derive(phrase, salt) {
  const seed = await crypto.subtle.importKey('raw', encode(phrase), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt },
    seed,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}
export async function protect(secret, phrase) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(secret) || phrase.length < 10) throw Error('invalid')
  const salt = random(16),
    iv = random(12)
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad },
    await derive(phrase, salt),
    encode(secret),
  )
  return JSON.stringify({ version, salt: bytesB64(salt), iv: bytesB64(iv), data: bytesB64(cipher) })
}
export async function unlock(file, phrase) {
  if (file.length > 1024 || phrase.length < 10) throw Error('invalid')
  const data = JSON.parse(file)
  if (data?.version !== version) throw Error('invalid')
  const buf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: decode(data.iv, 12), additionalData: aad },
    await derive(phrase, decode(data.salt, 16)),
    decode(data.data, 59),
  )
  const secret = new TextDecoder().decode(buf)
  if (!/^[A-Za-z0-9_-]{43}$/.test(secret)) throw Error('invalid')
  return secret
}
// Another Chrome window may have changed the last-used pilot. Only export
// the credential bound to this authenticated window.
export async function savePassport(id, phrase, secret) {
  if (!secret) throw Error('missing')
  const data = await protect(secret, phrase)
  const url = URL.createObjectURL(new Blob([data], { type: 'application/octet-stream' }))
  const a = document.createElement('a')
  a.download = 'starwake-' + id + '.swi'
  a.href = url
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
export async function restorePassport(file, phrase) {
  if (!file || file.size > 1024) throw Error('invalid')
  const secret = await unlock(await file.text(), phrase)
  // Keep the existing local identity until the server accepts the import.
  sessionStorage.swPending = secret
  if (new URLSearchParams(location.search).has('pilots')) location.replace(location.pathname)
  else location.reload()
}
