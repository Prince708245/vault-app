import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

/**
 * Pure Node.js PNG generator (zero external dependencies) for Vault PWA icons.
 * Generates opaque, full-bleed dark-gradient icons with an electric-mint shield + keyhole mark.
 */

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: RGB (opaque, no transparency for iOS!)
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 3 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter type None
    for (let x = 0; x < width; x++) {
      const src = (y * width + x) * 4;
      const dst = y * stride + 1 + x * 3;
      raw[dst] = rgba[src];
      raw[dst + 1] = rgba[src + 1];
      raw[dst + 2] = rgba[src + 2];
    }
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, min = 0, max = 1) {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

// Signed distance to a shield silhouette centered at (0, 0) in normalized coords [-1, 1]
function sdShield(nx, ny, scale) {
  const x = Math.abs(nx) / scale;
  const y = ny / scale;

  // Top edge slightly curved upward at center
  const topY = -0.62 + 0.08 * x * x;
  if (y < topY) {
    return topY - y;
  }

  // Side/bottom boundary width as function of y
  let halfW;
  if (y < 0.05) {
    // Upper shield body tapers gently from 0.56 to 0.50
    const t = (y - topY) / (0.05 - topY);
    halfW = 0.56 - 0.05 * t;
  } else if (y <= 0.72) {
    // Lower shield tapers smoothly to point at y = 0.72
    const t = (y - 0.05) / (0.72 - 0.05);
    halfW = 0.51 * Math.pow(1 - t * t, 0.78);
  } else {
    return Math.hypot(x, y - 0.72);
  }

  const dx = x - halfW;
  if (dx > 0) return dx;

  // Inside: approximate negative distance to nearest edge
  const dTop = y - topY;
  const dSide = halfW - x;
  const dBot = 0.72 - y;
  return -Math.min(dTop, dSide, dBot);
}

function renderIcon(size, { safeScale = 0.68 } = {}) {
  const rgba = new Uint8Array(size * size * 4);

  for (let py = 0; py < size; py++) {
    const ny = ((py + 0.5) / size) * 2 - 1;
    for (let px = 0; px < size; px++) {
      const nx = ((px + 0.5) / size) * 2 - 1;

      // Deep stealth dark gradient background (#07080B -> #0F1520)
      const diag = clamp((nx * 0.4 + ny * 0.6 + 1) * 0.5);
      let r = 7 + diag * 9;
      let g = 8 + diag * 14;
      let b = 11 + diag * 21;

      // Subtle electric-mint radial glow behind shield
      const distCenter = Math.hypot(nx, ny + 0.05);
      const glow = Math.exp(-distCenter * distCenter * 2.6) * 0.24;
      r += 61 * glow;
      g += 255 * glow;
      b += 181 * glow;

      // Subtle outer stealth ring
      const ringDist = Math.abs(Math.hypot(nx, ny) - safeScale * 1.12);
      const ringAlpha = (1 - smoothstep(0.005, 0.018, ringDist)) * 0.14;
      r = r * (1 - ringAlpha) + 61 * ringAlpha;
      g = g * (1 - ringAlpha) + 255 * ringAlpha;
      b = b * (1 - ringAlpha) + 181 * ringAlpha;

      // Shield fill & crisp electric-mint border
      const sd = sdShield(nx, ny, safeScale);
      const aa = 2.4 / size;

      // Shield dark metallic fill
      const fillMask = 1 - smoothstep(-aa, aa, sd);
      if (fillMask > 0) {
        const innerGrad = clamp((ny / safeScale + 0.7) / 1.4);
        const sr = 14 + (1 - innerGrad) * 14;
        const sg = 22 + (1 - innerGrad) * 24;
        const sb = 30 + (1 - innerGrad) * 24;
        r = r * (1 - fillMask) + sr * fillMask;
        g = g * (1 - fillMask) + sg * fillMask;
        b = b * (1 - fillMask) + sb * fillMask;
      }

      // Shield electric-mint glowing outline
      const borderWidth = 0.048 * safeScale;
      const borderMask = 1 - smoothstep(borderWidth - aa, borderWidth + aa, Math.abs(sd));
      if (borderMask > 0) {
        r = r * (1 - borderMask) + 61 * borderMask;
        g = g * (1 - borderMask) + 255 * borderMask;
        b = b * (1 - borderMask) + 181 * borderMask;
      }

      // Keyhole mark in center of shield (circle + tapered slot)
      const kx = nx / safeScale;
      const ky = ny / safeScale;
      const circleDist = Math.hypot(kx, ky + 0.11) - 0.135;
      const slotTop = -0.02;
      const slotBot = 0.28;
      let slotDist = 1;
      if (ky >= slotTop && ky <= slotBot) {
        const t = (ky - slotTop) / (slotBot - slotTop);
        const w = 0.055 + t * 0.032;
        slotDist = Math.abs(kx) - w;
      } else {
        const cy = ky < slotTop ? slotTop : slotBot;
        const w = ky < slotTop ? 0.055 : 0.087;
        slotDist = Math.hypot(Math.max(0, Math.abs(kx) - w), ky - cy);
      }

      const keyholeDist = Math.min(circleDist, slotDist);
      const keyholeMask = 1 - smoothstep(-aa, aa, keyholeDist);
      if (keyholeMask > 0) {
        r = r * (1 - keyholeMask) + 61 * keyholeMask;
        g = g * (1 - keyholeMask) + 255 * keyholeMask;
        b = b * (1 - keyholeMask) + 181 * keyholeMask;
      }

      const idx = (py * size + px) * 4;
      rgba[idx] = Math.round(clamp(r, 0, 255));
      rgba[idx + 1] = Math.round(clamp(g, 0, 255));
      rgba[idx + 2] = Math.round(clamp(b, 0, 255));
      rgba[idx + 3] = 255;
    }
  }

  return encodePNG(size, size, rgba);
}

const outDir = path.resolve(process.cwd(), 'public');
fs.mkdirSync(outDir, { recursive: true });

fs.writeFileSync(path.join(outDir, 'icon-180.png'), renderIcon(180, { safeScale: 0.68 }));
fs.writeFileSync(path.join(outDir, 'icon-192.png'), renderIcon(192, { safeScale: 0.68 }));
fs.writeFileSync(path.join(outDir, 'icon-512.png'), renderIcon(512, { safeScale: 0.68 }));
// Maskable icon has extra ~15% safe-zone padding so Android circle/squircle crops never clip the shield
fs.writeFileSync(path.join(outDir, 'icon-512-maskable.png'), renderIcon(512, { safeScale: 0.52 }));

console.log('Generated PNG icons: icon-180.png, icon-192.png, icon-512.png, icon-512-maskable.png');
