// Рисует иконки приложения в PNG без сторонних библиотек: node tools/make-icons.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = buf => { let c = -1; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
}
function png(size, maskable) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const R = size / 2;
  const corner = maskable ? 0 : size * 0.22;
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const i = y * (size * 4 + 1) + 1 + x * 4;
      // скруглённый квадрат
      const dx = Math.max(corner - x, 0, x - (size - 1 - corner)), dy = Math.max(corner - y, 0, y - (size - 1 - corner));
      const out = corner ? Math.hypot(dx, dy) - corner : -1;
      const alpha = Math.max(0, Math.min(1, 0.5 - out));
      // градиент фиолетовый → бирюзовый
      const t = (x + y) / (2 * size);
      let r = 124 + (79 - 124) * t, g = 108 + (209 - 108) * t, b = 255 + (197 - 255) * t;
      // кольцо прогресса + точка
      const d = Math.hypot(x - R, y - R), ring = R * (maskable ? 0.42 : 0.52), w = R * 0.1;
      const ang = (Math.atan2(y - R, x - R) + Math.PI * 2.5) % (Math.PI * 2);
      const onRing = Math.abs(d - ring) < w / 2 && ang < Math.PI * 1.6;
      const ringA = Math.max(0, Math.min(1, w / 2 - Math.abs(d - ring) + 0.5)) * (ang < Math.PI * 1.6 ? 1 : 0.28);
      const dot = Math.max(0, Math.min(1, R * 0.14 - d + 0.5));
      const white = Math.max(onRing ? ringA : ringA, dot);
      r = r + (255 - r) * white; g = g + (255 - g) * white; b = b + (255 - b) * white;
      raw[i] = r; raw[i + 1] = g; raw[i + 2] = b; raw[i + 3] = Math.round(alpha * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
mkdirSync(join(root, 'icons'), { recursive: true });
writeFileSync(join(root, 'icons/icon-192.png'), png(192, false));
writeFileSync(join(root, 'icons/icon-512.png'), png(512, false));
writeFileSync(join(root, 'icons/icon-maskable-512.png'), png(512, true));
console.log('Иконки готовы');
