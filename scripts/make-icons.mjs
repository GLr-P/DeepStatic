// Draws the app icon as 24x24 pixel art and writes it scaled up (nearest neighbour) as PNGs in public/.
// No image libraries: a tiny PNG encoder with zlib.
import fs from 'node:fs'
import zlib from 'node:zlib'

const N = 24
const px = Array.from({ length: N * N }, () => [22, 23, 26])
const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < N && y < N) px[y * N + x] = c }
// Concrete towers.
for (const [x0, w, h, g] of [[1, 4, 14, 70], [6, 3, 9, 58], [15, 3, 11, 62], [19, 4, 16, 76]])
  for (let x = x0; x < x0 + w; x++) for (let y = N - 9 - h; y < N - 9; y++) set(x, y, [g, g, g + 3])
// Ground and shaft.
for (let x = 0; x < N; x++) for (let y = N - 9; y < N; y++) set(x, y, [48, 49, 52])
for (let x = 10; x < 14; x++) for (let y = N - 9; y < N; y++) set(x, y, [12, 12, 14])
// Drill with a neon ring.
for (let y = 7; y < 12; y++) for (let x = 10; x < 14; x++) set(x, y, [120, 123, 128])
for (let x = 9; x < 15; x++) set(x, 12, [56, 232, 255])
for (let y = 13; y < 17; y++) { const h = 16 - y; for (let x = 12 - h - 1; x <= 11 + h + 1; x++) set(x, y, [190, 192, 196]) }
set(11, 17, [255, 210, 80]); set(12, 17, [255, 210, 80])
// Sparks.
for (const [x, y] of [[8, 18], [15, 18], [7, 20], [16, 20], [10, 21], [13, 21]]) set(x, y, [255, 138, 42])

function png(size) {
  const k = size / N
  const raw = Buffer.alloc(size * (size * 3 + 1))
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0
    for (let x = 0; x < size; x++) {
      const c = px[Math.floor(y / k) * N + Math.floor(x / k)]
      raw.set(c, y * (size * 3 + 1) + 1 + x * 3)
    }
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
  const crc = (b) => { let c = 0xffffffff; for (const v of b) c = crcTable[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
    const td = Buffer.concat([Buffer.from(type), data])
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td))
    return Buffer.concat([len, td, c])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

for (const s of [180, 192, 512]) fs.writeFileSync(new URL(`../public/icon-${s}.png`, import.meta.url), png(s))
console.log('icons written')
