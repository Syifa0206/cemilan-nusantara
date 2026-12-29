/**
 * qr.js — EMVCo Dynamic QRIS Converter (CRC16-CCITT) & Standalone QR Encoder
 * Tanpa ketergantungan CDN eksternal (100% offline-ready).
 */

(function (global) {
  'use strict';

  // =========================================================================
  // 1. EMVCo QRIS Dinamis (Statis -> Dinamis dengan Nominal Otomatis)
  // =========================================================================

  function crc16CCITT(str) {
    let crc = 0xFFFF;
    for (let i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) {
        if ((crc & 0x8000) !== 0) {
          crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
        } else {
          crc = (crc << 1) & 0xFFFF;
        }
      }
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
  }

  function parseTLV(qris) {
    const tags = [];
    let i = 0;
    while (i + 4 <= qris.length) {
      const tag = qris.slice(i, i + 2);
      const len = parseInt(qris.slice(i + 2, i + 4), 10);
      if (isNaN(len) || i + 4 + len > qris.length) break;
      const value = qris.slice(i + 4, i + 4 + len);
      tags.push({ tag, value });
      i += 4 + len;
    }
    return tags;
  }

  function serializeTLV(tags) {
    return tags.map(function (t) {
      const lenStr = String(t.value.length).padStart(2, '0');
      return t.tag + lenStr + t.value;
    }).join('');
  }

  function generateDynamicQRIS(staticQris, amount) {
    const clean = String(staticQris || '').trim();
    const numAmount = Math.round(Number(amount) || 0);
    if (!clean) return '';
    if (numAmount <= 0) return clean;

    const tags = parseTLV(clean);
    if (tags.length === 0) return clean;

    const filtered = [];
    let inserted54 = false;
    const amountStr = String(numAmount);

    for (let i = 0; i < tags.length; i++) {
      const t = tags[i];
      if (t.tag === '63' || t.tag === '54') continue;
      if (t.tag === '01') {
        filtered.push({ tag: '01', value: '12' }); // 12 = Dynamic QR
        continue;
      }
      if (!inserted54 && t.tag >= '58') {
        filtered.push({ tag: '54', value: amountStr });
        inserted54 = true;
      }
      filtered.push(t);
    }

    if (!inserted54) {
      filtered.push({ tag: '54', value: amountStr });
    }

    const payloadWithoutCrc = serializeTLV(filtered) + '6304';
    const crc = crc16CCITT(payloadWithoutCrc);
    return payloadWithoutCrc + crc;
  }

  // =========================================================================
  // 2. Minimal Spec-Compliant QR Code Encoder (Byte Mode, ECC Level L)
  // =========================================================================

  const GF_EXP = new Array(512);
  const GF_LOG = new Array(256);
  (function initGF() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11D;
    }
    for (let i = 255; i < 512; i++) {
      GF_EXP[i] = GF_EXP[i - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(ecLen) {
    let poly = [1];
    for (let i = 0; i < ecLen; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const res = data.concat(new Array(ecLen).fill(0));
    for (let i = 0; i < data.length; i++) {
      const coef = res[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          res[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return res.slice(data.length);
  }

  // Tabel kapasitas ECC Level L (Versi 1..15) untuk Byte Mode
  // [totalCodewords, ecPerBlock, numBlocksGroup1, dataPerBlock1, numBlocksGroup2, dataPerBlock2]
  const VERSION_SPECS = [
    null,
    [26, 7, 1, 19, 0, 0],     // V1: max 17 bytes
    [44, 10, 1, 34, 0, 0],    // V2: max 32 bytes
    [70, 15, 1, 55, 0, 0],    // V3: max 53 bytes
    [100, 20, 1, 80, 0, 0],   // V4: max 78 bytes
    [134, 26, 1, 108, 0, 0],  // V5: max 106 bytes
    [172, 18, 2, 68, 0, 0],   // V6: max 134 bytes
    [196, 20, 2, 78, 0, 0],   // V7: max 154 bytes
    [242, 24, 2, 97, 0, 0],   // V8: max 192 bytes
    [292, 30, 2, 116, 0, 0],  // V9: max 230 bytes
    [346, 18, 2, 68, 2, 69],  // V10: max 271 bytes
    [404, 20, 4, 81, 0, 0],   // V11: max 321 bytes
    [466, 24, 2, 92, 2, 93],  // V12: max 367 bytes
    [532, 26, 4, 107, 0, 0],  // V13: max 425 bytes
    [581, 30, 3, 115, 1, 116],// V14: max 458 bytes
    [655, 22, 5, 87, 1, 88]   // V15: max 520 bytes
  ];

  const ALIGNMENT_POS = [
    [], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
    [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50],
    [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70]
  ];

  function toUTF8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.from(new TextEncoder().encode(str));
    }
    const bytes = [];
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      if (c < 128) bytes.push(c);
    }
    return bytes;
  }

  function encodeQRMatrix(text) {
    const bytes = toUTF8Bytes(text);
    let version = 1;
    for (; version < VERSION_SPECS.length; version++) {
      const spec = VERSION_SPECS[version];
      const totalData = spec[2] * spec[3] + spec[4] * spec[5];
      const headerBits = version < 10 ? 12 : 20; // 4 bit mode + 8/16 bit length
      const maxBytes = Math.floor((totalData * 8 - headerBits - 4) / 8);
      if (bytes.length <= maxBytes) break;
    }
    if (version >= VERSION_SPECS.length) {
      throw new Error('Data QR terlalu panjang');
    }

    const spec = VERSION_SPECS[version];
    const ecPerBlock = spec[1];
    const b1Count = spec[2], b1Data = spec[3];
    const b2Count = spec[4], b2Data = spec[5];
    const totalDataCodewords = b1Count * b1Data + b2Count * b2Data;

    // Bit buffer
    const bits = [];
    function pushBits(val, len) {
      for (let i = len - 1; i >= 0; i--) {
        bits.push((val >> i) & 1);
      }
    }

    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, version < 10 ? 8 : 16);
    for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

    const maxBits = totalDataCodewords * 8;
    const termLen = Math.min(4, maxBits - bits.length);
    pushBits(0, termLen);
    while (bits.length % 8 !== 0) bits.push(0);

    const dataCodewords = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      dataCodewords.push(b);
    }

    const padBytes = [0xEC, 0x11];
    let padIdx = 0;
    while (dataCodewords.length < totalDataCodewords) {
      dataCodewords.push(padBytes[padIdx % 2]);
      padIdx++;
    }

    // Split into blocks & compute ECC
    const blocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let i = 0; i < b1Count; i++) {
      const blk = dataCodewords.slice(offset, offset + b1Data);
      blocks.push(blk);
      ecBlocks.push(rsEncode(blk, ecPerBlock));
      offset += b1Data;
    }
    for (let i = 0; i < b2Count; i++) {
      const blk = dataCodewords.slice(offset, offset + b2Data);
      blocks.push(blk);
      ecBlocks.push(rsEncode(blk, ecPerBlock));
      offset += b2Data;
    }

    const finalBytes = [];
    const maxDataLen = Math.max(b1Data, b2Data);
    for (let i = 0; i < maxDataLen; i++) {
      for (let b = 0; b < blocks.length; b++) {
        if (i < blocks[b].length) finalBytes.push(blocks[b][i]);
      }
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (let b = 0; b < ecBlocks.length; b++) {
        finalBytes.push(ecBlocks[b][i]);
      }
    }

    const size = version * 4 + 17;
    const matrix = Array.from({ length: size }, function () { return new Array(size).fill(null); });
    const isFunc = Array.from({ length: size }, function () { return new Array(size).fill(false); });

    function setFunc(r, c, val) {
      if (r >= 0 && r < size && c >= 0 && c < size) {
        matrix[r][c] = val ? 1 : 0;
        isFunc[r][c] = true;
      }
    }

    function drawFinder(r0, c0) {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = r0 + dr, c = c0 + dc;
          if (r < 0 || r >= size || c < 0 || c >= size) continue;
          const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const inBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
          const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
          setFunc(r, c, inOuter && (inBorder || inInner));
        }
      }
    }

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    // Dark module
    setFunc(size - 8, 8, true);

    // Alignment patterns
    const align = ALIGNMENT_POS[version];
    for (let i = 0; i < align.length; i++) {
      for (let j = 0; j < align.length; j++) {
        const r = align[i], c = align[j];
        if (isFunc[r][c]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setFunc(r + dr, c + dc, dark);
          }
        }
      }
    }

    // Reserve format info areas
    for (let i = 0; i < 9; i++) {
      if (!isFunc[8][i]) setFunc(8, i, false);
      if (!isFunc[i][8]) setFunc(i, 8, false);
    }
    for (let i = 0; i < 8; i++) {
      if (!isFunc[8][size - 1 - i]) setFunc(8, size - 1 - i, false);
      if (!isFunc[size - 1 - i][8]) setFunc(size - 1 - i, 8, false);
    }

    // Reserve version info if version >= 7
    if (version >= 7) {
      let rem = version;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
      const vBits = (version << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const bit = ((vBits >> i) & 1) === 1;
        const a = Math.floor(i / 3), b = (i % 3) + size - 11;
        setFunc(a, b, bit);
        setFunc(b, a, bit);
      }
    }

    // Place data bits
    const allBits = [];
    for (let i = 0; i < finalBytes.length; i++) {
      for (let b = 7; b >= 0; b--) allBits.push((finalBytes[i] >> b) & 1);
    }

    let bitIdx = 0;
    let up = true;
    for (let col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col--;
      for (let step = 0; step < size; step++) {
        const r = up ? size - 1 - step : step;
        for (let dc = 0; dc < 2; dc++) {
          const c = col - dc;
          if (!isFunc[r][c]) {
            const bit = bitIdx < allBits.length ? allBits[bitIdx++] : 0;
            // Apply mask 0: (r + c) % 2 === 0
            matrix[r][c] = bit ^ ((r + c) % 2 === 0 ? 1 : 0);
          }
        }
      }
      up = !up;
    }

    // Format info for ECC Level L (01) + Mask 0 (000) => 01000
    const fmtData = (0b01 << 3) | 0; // 8
    let rem = fmtData;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const fmtBits = ((fmtData << 10) | rem) ^ 0x5412;

    for (let i = 0; i < 15; i++) {
      const bit = ((fmtBits >> i) & 1) === 1 ? 1 : 0;
      if (i < 6) matrix[i][8] = bit;
      else if (i < 8) matrix[i + 1][8] = bit;
      else matrix[size - 15 + i][8] = bit;

      if (i < 8) matrix[8][size - 1 - i] = bit;
      else if (i < 9) matrix[8][15 - i] = bit;
      else matrix[8][14 - i] = bit;
    }

    return matrix;
  }

  function renderQRToCanvas(text, canvas, pixelSize) {
    const sizePx = pixelSize || 220;
    const matrix = encodeQRMatrix(text);
    const n = matrix.length;
    const quiet = 4;
    const total = n + quiet * 2;
    const scale = Math.max(2, Math.floor(sizePx / total));
    const actualSize = total * scale;

    canvas.width = actualSize;
    canvas.height = actualSize;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, actualSize, actualSize);
    ctx.fillStyle = '#131814';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (matrix[r][c] === 1) {
          ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
        }
      }
    }
  }

  global.ElSyifaQR = {
    generateDynamicQRIS: generateDynamicQRIS,
    renderQRToCanvas: renderQRToCanvas,
    crc16CCITT: crc16CCITT
  };
})(window);
