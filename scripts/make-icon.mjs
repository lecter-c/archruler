// Draws the set-square + ruler-ticks motif (see public/archruler.svg) into scripts/archruler.ico.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Sample in 64x64 space: null = transparent, 0 = light, 1 = dark.
function sample(x, y) {
  const dx = Math.min(x, 64 - x), dy = Math.min(y, 64 - y);
  if (dx < 8 && dy < 8 && (8 - dx) ** 2 + (8 - dy) ** 2 > 64) return null;
  const tri = x >= 8 && y <= 56 && y >= x;
  const hole = x >= 20 && y <= 44 && y >= x + 10;
  if (!tri || hole) return 0;
  for (let k = 0; k < 6; k++) {
    if (Math.abs(x - (14 + 6 * k)) <= 0.75 && y >= (k % 2 ? 51 : 48)) return 0;
  }
  return 1;
}

function dib(size) {
  const S = 4, buf = Buffer.alloc(40 + size * size * 4 + Math.ceil(size / 32) * 4 * size);
  buf.writeUInt32LE(40, 0); buf.writeInt32LE(size, 4); buf.writeInt32LE(size * 2, 8);
  buf.writeUInt16LE(1, 12); buf.writeUInt16LE(32, 14); buf.writeUInt32LE(size * size * 4, 20);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let a = 0, c = 0;
      for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
        const v = sample(((px + (sx + 0.5) / S) * 64) / size, ((py + (sy + 0.5) / S) * 64) / size);
        if (v !== null) { a++; c += v ? 0x11 : 0xfa; }
      }
      const g = a ? Math.round(c / a) : 0;
      const o = 40 + ((size - 1 - py) * size + px) * 4;
      buf[o] = buf[o + 1] = buf[o + 2] = g;
      buf[o + 3] = Math.round((a / (S * S)) * 255);
    }
  }
  return buf; // AND mask left zero
}

const sizes = [16, 32, 48, 256];
const imgs = sizes.map(dib);
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let off = head.length;
sizes.forEach((s, i) => {
  const e = 6 + 16 * i;
  head[e] = head[e + 1] = s === 256 ? 0 : s;
  head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
  head.writeUInt32LE(imgs[i].length, e + 8); head.writeUInt32LE(off, e + 12);
  off += imgs[i].length;
});
fs.writeFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'archruler.ico'), Buffer.concat([head, ...imgs]));
