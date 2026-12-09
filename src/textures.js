import * as THREE from 'three';

/* ------------------------------------------------------------------ *
 * deterministic random + canvas helpers
 * ------------------------------------------------------------------ */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(canvas, { srgb = true, repeat = null, anisotropy = 8 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (repeat) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(repeat[0], repeat[1]); }
  tex.needsUpdate = true;
  return tex;
}

function trackedText(g, text, cx, y, tracking, font, fill) {
  g.font = font;
  g.fillStyle = fill;
  g.textAlign = 'left';
  const chars = [...text];
  const widths = chars.map((ch) => g.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + tracking * (chars.length - 1);
  let x = cx - total / 2;
  for (let i = 0; i < chars.length; i++) {
    g.fillText(chars[i], x, y);
    x += widths[i] + tracking;
  }
  return total;
}

/* ------------------------------------------------------------------ *
 * wood — the desk the book rests on
 * ------------------------------------------------------------------ */
export function makeWoodTexture({
  base = '#241610', dark = '#120a06', light = '#4b2f1e', seed = 11, size = 1024,
} = {}) {
  const rand = mulberry32(seed);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);

  for (let i = 0; i < 30; i++) {
    const p = rand() * size;
    const w = 24 + rand() * 130;
    const grad = g.createLinearGradient(0, p - w, 0, p + w);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.5, i % 2 ? 'rgba(96,58,34,0.10)' : 'rgba(0,0,0,0.16)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, p - w, size, w * 2);
  }

  for (let i = 0; i < 620; i++) {
    const y0 = rand() * size;
    const amp = 2 + rand() * 15;
    const freq = 0.002 + rand() * 0.006;
    const phase = rand() * Math.PI * 2;
    g.beginPath();
    for (let x = 0; x <= size; x += 8) {
      const y = y0 + Math.sin(x * freq + phase) * amp + Math.sin(x * 0.0007 + phase * 2) * amp * 1.5;
      if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    const a = 0.03 + rand() * 0.10;
    g.strokeStyle = rand() > 0.45 ? `rgba(8,4,2,${a})` : `rgba(140,92,54,${a * 0.65})`;
    g.lineWidth = 0.4 + rand() * 1.5;
    g.stroke();
  }

  for (let k = 0; k < 4; k++) {
    const x = rand() * size, y = rand() * size;
    for (let r = 4; r < 34; r += 3.5) {
      g.beginPath();
      g.ellipse(x, y, r * 2.1, r, rand() * 0.4, 0, Math.PI * 2);
      g.strokeStyle = `rgba(6,3,1,${0.05 + 0.10 * (1 - r / 34)})`;
      g.lineWidth = 1.1;
      g.stroke();
    }
  }

  const img = g.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * 15;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n * 0.8));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n * 0.6));
  }
  g.putImageData(img, 0, 0);
  return canvasTexture(c, { repeat: [2, 2] });
}

/* ------------------------------------------------------------------ *
 * leather — oxblood calf, worn at the edges, with a fine grain
 * ------------------------------------------------------------------ */
export function makeLeatherTexture(size = 1024, seed = 5) {
  const rand = mulberry32(seed);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');

  const bg = g.createRadialGradient(size * 0.4, size * 0.34, size * 0.05, size * 0.5, size * 0.5, size * 0.78);
  bg.addColorStop(0, '#63291c');
  bg.addColorStop(0.45, '#4d1b11');
  bg.addColorStop(0.8, '#36100a');
  bg.addColorStop(1, '#210805');
  g.fillStyle = bg;
  g.fillRect(0, 0, size, size);

  /* cloudy mottling */
  for (let i = 0; i < 260; i++) {
    const x = rand() * size, y = rand() * size, r = 30 + rand() * 190;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    const warm = rand() > 0.5;
    grd.addColorStop(0, warm ? `rgba(150,86,52,${0.03 + rand() * 0.06})` : `rgba(12,4,2,${0.05 + rand() * 0.09})`);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }

  /* pebbled grain */
  for (let i = 0; i < 26000; i++) {
    const x = rand() * size, y = rand() * size;
    const r = 0.45 + rand() * 1.9;
    if (rand() > 0.5) {
      g.fillStyle = `rgba(10,3,2,${0.04 + rand() * 0.11})`;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    } else {
      g.fillStyle = `rgba(178,116,76,${0.02 + rand() * 0.06})`;
      g.beginPath(); g.arc(x, y, r * 0.9, 0, Math.PI * 2); g.fill();
    }
  }

  /* creases and scars */
  for (let i = 0; i < 90; i++) {
    const x = rand() * size, y = rand() * size;
    const len = 14 + rand() * 130, a = rand() * Math.PI;
    g.strokeStyle = `rgba(8,2,1,${0.06 + rand() * 0.12})`;
    g.lineWidth = 0.6 + rand() * 1.1;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.5 + 10,
      x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
  }

  /* rubbed / abraded edges — lighter where the leather wears through */
  for (let i = 0; i < 420; i++) {
    const edge = Math.floor(rand() * 4);
    const t = rand();
    let x, y;
    if (edge === 0) { x = t * size; y = rand() * 26; }
    else if (edge === 1) { x = t * size; y = size - rand() * 26; }
    else if (edge === 2) { x = rand() * 26; y = t * size; }
    else { x = size - rand() * 26; y = t * size; }
    const r = 2 + rand() * 16;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, `rgba(176,120,78,${0.05 + rand() * 0.10})`);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }

  const edge = g.createRadialGradient(size / 2, size / 2, size * 0.36, size / 2, size / 2, size * 0.72);
  edge.addColorStop(0, 'rgba(0,0,0,0)');
  edge.addColorStop(1, 'rgba(8,2,1,0.35)');
  g.fillStyle = edge;
  g.fillRect(0, 0, size, size);

  return canvasTexture(c);
}

/* bump map derived from the leather colour canvas (fine tooling/pebble relief) */
export function makeLeatherBump(size = 512) {
  const rand = mulberry32(77);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#808080';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 16000; i++) {
    const x = rand() * size, y = rand() * size, r = 0.5 + rand() * 2.4;
    const v = rand() > 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},${0.03 + rand() * 0.10})`;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  const img = g.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * 40;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  const tex = canvasTexture(c, { srgb: false, repeat: [3, 3] });
  return tex;
}

/* ------------------------------------------------------------------ *
 * gold foil tooling for the front board (transparent overlay)
 * ------------------------------------------------------------------ */
function fleuron(g, cx, cy, s, alpha = 1) {
  g.save();
  g.translate(cx, cy);
  g.scale(s, s);
  g.strokeStyle = `rgba(232,200,140,${alpha})`;
  g.fillStyle = `rgba(232,200,140,${alpha})`;
  g.lineWidth = 3.2;
  /* a small laurel sprig, mirrored */
  for (const dir of [-1, 1]) {
    g.save();
    g.scale(dir, 1);
    g.beginPath();
    g.moveTo(0, 10);
    g.quadraticCurveTo(26, -2, 52, -26);
    g.stroke();
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      const x = 10 + t * 40, y = 6 - t * 30;
      g.beginPath();
      g.ellipse(x, y, 8.5, 3.6, -0.65 - t * 0.2, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
  g.beginPath(); g.arc(0, 12, 5.5, 0, Math.PI * 2); g.fill();
  g.restore();
}

export function makeFoilTexture() {
  const W = 1400, H = 1800;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.clearRect(0, 0, W, H);

  const gold = '#e9cb8c';
  const goldDim = 'rgba(214,166,96,0.9)';
  const emboss = 'rgba(18,6,2,0.55)';

  const line = (draw, width, color, blur = 0) => {
    g.save();
    g.lineWidth = width;
    g.strokeStyle = color;
    g.shadowColor = 'rgba(0,0,0,0.5)';
    g.shadowBlur = blur;
    g.shadowOffsetY = 1.5;
    draw();
    g.restore();
  };

  /* double fillet frame */
  const inset = 92;
  line(() => g.strokeRect(inset, inset, W - inset * 2, H - inset * 2), 9, gold, 4);
  line(() => g.strokeRect(inset + 34, inset + 34, W - (inset + 34) * 2, H - (inset + 34) * 2), 3, goldDim, 2);
  line(() => g.strokeRect(inset + 58, inset + 58, W - (inset + 58) * 2, H - (inset + 58) * 2), 1.4, 'rgba(214,166,96,0.55)', 0);

  /* corner fleurons */
  const corners = [
    [inset + 30, inset + 30, 1, 1],
    [W - inset - 30, inset + 30, -1, 1],
    [inset + 30, H - inset - 30, 1, -1],
    [W - inset - 30, H - inset - 30, -1, -1],
  ];
  for (const [x, y, sx, sy] of corners) {
    g.save();
    g.translate(x, y);
    g.scale(sx, sy);
    for (let k = 0; k < 3; k++) {
      g.beginPath();
      g.arc(0, 0, 52 + k * 12, 0, Math.PI / 2);
      g.strokeStyle = `rgba(226,190,126,${0.85 - k * 0.18})`;
      g.lineWidth = k === 0 ? 3 : 1.6;
      g.stroke();
    }
    fleuron(g, 96, 96, 0.92);
    g.restore();
  }

  /* head ornament */
  fleuron(g, W / 2, 366, 1.25);
  g.save();
  g.strokeStyle = 'rgba(226,190,126,0.5)';
  g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(W / 2 - 150, 408); g.lineTo(W / 2 + 150, 408); g.stroke();
  g.restore();

  /* title block */
  g.save();
  trackedText(g, 'THE PHILOSOPHY', W / 2, 690, 10, '600 104px Georgia, "Palatino Linotype", serif', gold);
  trackedText(g, 'OF', W / 2, 812, 8, 'italic 52px Georgia, "Palatino Linotype", serif', 'rgba(226,190,126,0.92)');
  trackedText(g, 'MAGIC', W / 2, 990, 22, '600 148px Georgia, "Palatino Linotype", serif', gold);
  g.restore();

  /* rules under the title */
  line(() => { g.beginPath(); g.moveTo(W / 2 - 250, 1072); g.lineTo(W / 2 + 250, 1072); g.stroke(); }, 2, 'rgba(226,190,126,0.75)');
  line(() => { g.beginPath(); g.moveTo(W / 2 - 172, 1092); g.lineTo(W / 2 + 172, 1092); g.stroke(); }, 1.2, 'rgba(226,190,126,0.5)');

  trackedText(g, 'VOL. III', W / 2, 1180, 14, '600 46px Georgia, "Palatino Linotype", serif', 'rgba(232,200,140,0.95)');
  trackedText(g, 'METHODOLOGY  AND  TRUTH', W / 2, 1248, 5, '26px Georgia, serif', 'rgba(226,190,126,0.8)');

  /* foot: imprint */
  trackedText(g, 'LONDON · MDCCCXCI', W / 2, 1512, 6, '24px Georgia, serif', 'rgba(226,190,126,0.75)');
  fleuron(g, W / 2, 1584, 0.7, 0.8);

  return canvasTexture(c);
}

/* ------------------------------------------------------------------ *
 * spine — leather with horizontal gold ruled panels and a vertical title
 * ------------------------------------------------------------------ */
export function makeSpineTexture(w = 512, h = 1024) {
  const rand = mulberry32(23);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');

  const bg = g.createLinearGradient(0, 0, w, 0);
  bg.addColorStop(0, '#2a0b06');
  bg.addColorStop(0.3, '#571d10');
  bg.addColorStop(0.5, '#6a2616');
  bg.addColorStop(0.7, '#571d10');
  bg.addColorStop(1, '#250a05');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  for (let i = 0; i < 9000; i++) {
    const x = rand() * w, y = rand() * h, r = 0.4 + rand() * 1.6;
    g.fillStyle = rand() > 0.5 ? `rgba(8,2,1,${0.05 + rand() * 0.10})` : `rgba(170,110,70,${0.03 + rand() * 0.05})`;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }

  /* gold rules near head and tail */
  const rule = (y, lw) => {
    g.fillStyle = 'rgba(230,196,132,0.85)';
    g.fillRect(w * 0.16, y, w * 0.68, lw);
  };
  rule(h * 0.075, 2.2);
  rule(h * 0.088, 0.9);
  rule(h * 0.912, 2.2);
  rule(h * 0.899, 0.9);

  /* centre title panel: a thin gold box, then vertical lettering */
  g.strokeStyle = 'rgba(226,190,126,0.55)';
  g.lineWidth = 1.4;
  g.strokeRect(w * 0.2, h * 0.2, w * 0.6, h * 0.6);

  g.save();
  g.translate(w * 0.5, h * 0.5);
  g.rotate(-Math.PI / 2);
  g.textAlign = 'center';
  g.shadowColor = 'rgba(0,0,0,0.5)';
  g.shadowBlur = 3;
  g.shadowOffsetY = 1;
  g.fillStyle = '#e9cb8c';
  g.font = '600 44px Georgia, "Palatino Linotype", serif';
  g.fillText('THE PHILOSOPHY OF MAGIC', 0, -12);
  g.font = 'italic 26px Georgia, serif';
  g.fillStyle = 'rgba(232,200,140,0.9)';
  g.fillText('VOL. III', 0, 44);
  g.restore();

  /* tiny gilt dots at the panel corners */
  for (const [x, y] of [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]]) {
    g.fillStyle = 'rgba(232,200,140,0.85)';
    g.beginPath(); g.arc(w * x, h * y, 3.2, 0, Math.PI * 2); g.fill();
  }

  return canvasTexture(c);
}

/* ------------------------------------------------------------------ *
 * page edge for the open book (fine gilded striations)
 * ------------------------------------------------------------------ */
export function makeEdgeTexture(W = 512, H = 512, seed = 3331) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const r = mulberry32(seed);

  g.fillStyle = '#d6c49c';
  g.fillRect(0, 0, W, H);
  let y = 0;
  while (y < H) {
    const t = 1.1 + r() * 2.4;
    g.fillStyle = r() > 0.5
      ? `rgba(120,88,44,${0.26 + r() * 0.30})`
      : `rgba(255,238,190,${0.30 + r() * 0.34})`;
    g.fillRect(0, y, W, t);
    y += t + 0.8;
  }
  const gold = g.createLinearGradient(0, 0, 0, H);
  gold.addColorStop(0, 'rgba(214,180,116,0.66)');
  gold.addColorStop(0.35, 'rgba(252,236,196,0.42)');
  gold.addColorStop(0.62, 'rgba(196,158,100,0.58)');
  gold.addColorStop(1, 'rgba(226,192,132,0.66)');
  g.fillStyle = gold;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 420; i++) {
    g.fillStyle = r() > 0.45
      ? `rgba(104,72,32,${0.05 + r() * 0.12})`
      : `rgba(255,236,180,${0.08 + r() * 0.18})`;
    g.fillRect(r() * W, r() * H, 1 + r() * 3, 1);
  }
  return canvasTexture(c, { repeat: [1, 1] });
}

/* ------------------------------------------------------------------ *
 * the illuminated manuscript spread (open book)
 * ------------------------------------------------------------------ */
const WORDS = ('lumen ignis voluntas anima mundi causa forma materia motus quies finis ' +
  'principium ordo numerus mensura pondus vis actus potentia essentia accidens substantia ' +
  'veritas opinio ratio intellectus sensus imago signum magia natura ars scientia ' +
  'caelum terra aqua aer spiritus corpus umbra lux tenebrae vita mors tempus locus ' +
  'unum bonum pulchrum iustum verum mens deus angelus daemon virtus').split(' ');

function drawManuscriptPage(g, w, h, seed, opts = {}) {
  const r = mulberry32(seed);
  const pageNo = opts.page ?? 47;
  const chapter = opts.chapter ?? 3;
  const subtitle = opts.subtitle ?? 'De mensura desiderii';

  const base = g.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, '#f3e6c9');
  base.addColorStop(0.45, '#fbf2dc');
  base.addColorStop(0.8, '#f0e1c0');
  base.addColorStop(1, '#e8d6b2');
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);

  for (let i = 0; i < 2600; i++) {
    const x = r() * w, y = r() * h, rad = 2 + r() * 34;
    g.beginPath();
    g.fillStyle = r() > 0.55
      ? `rgba(120,84,44,${0.015 + r() * 0.045})`
      : `rgba(255,246,220,${0.02 + r() * 0.05})`;
    g.arc(x, y, rad, 0, Math.PI * 2);
    g.fill();
  }

  for (let i = 0; i < 26; i++) {
    const x = r() * w, y = r() * h, rad = 14 + r() * 90;
    const s = g.createRadialGradient(x, y, 0, x, y, rad);
    const tone = r() > 0.5 ? '92,58,28' : '140,100,52';
    s.addColorStop(0, `rgba(${tone},${0.05 + r() * 0.08})`);
    s.addColorStop(1, `rgba(${tone},0)`);
    g.fillStyle = s;
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }

  const edge = g.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, h * 0.8);
  edge.addColorStop(0, 'rgba(60,35,14,0)');
  edge.addColorStop(1, 'rgba(60,35,14,0.20)');
  g.fillStyle = edge;
  g.fillRect(0, 0, w, h);

  g.textAlign = 'center';
  g.fillStyle = '#8d3524';
  g.font = '600 30px "Palatino Linotype", "Songti SC", Georgia, serif';
  g.fillText(opts.heading ?? `CAPITULUM  ${ROMAN[(chapter - 1) % ROMAN.length]}`, w / 2, 118);
  g.font = 'italic 24px "Palatino Linotype", Georgia, serif';
  g.fillStyle = '#7d4526';
  g.fillText(subtitle, w / 2, 154);
  g.strokeStyle = 'rgba(141,53,36,0.55)';
  g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(w / 2 - 120, 176); g.lineTo(w / 2 + 120, 176); g.stroke();

  const margin = 96, gap = 54;
  const colW = (w - margin * 2 - gap) / 2;
  const top = 236, lineH = 22.5, lines = 43;

  const column = (x0, salt) => {
    let y = top;
    for (let i = 0; i < lines; i++) {
      const rr = mulberry32(seed + salt * 977 + i * 31);
      const rubric = rr() > 0.9;
      const words = 3 + Math.floor(rr() * 4);
      let text = '';
      for (let k = 0; k < words; k++) text += (k ? ' ' : '') + WORDS[Math.floor(rr() * WORDS.length)];
      const useVersal = i % 7 === 0;
      g.textAlign = 'left';
      if (useVersal) {
        g.font = '600 34px "Palatino Linotype", Georgia, serif';
        g.fillStyle = '#93331f';
        g.fillText(WORDS[Math.floor(rr() * WORDS.length)][0].toUpperCase(), x0, y + 6);
        g.font = '16.5px "Palatino Linotype", Georgia, serif';
        g.fillStyle = 'rgba(58,37,20,0.92)';
        g.fillText(text, x0 + 34, y);
      } else {
        g.font = rubric ? 'italic 16.5px "Palatino Linotype", Georgia, serif' : '16.5px "Palatino Linotype", Georgia, serif';
        g.fillStyle = rubric ? 'rgba(140,46,30,0.95)' : 'rgba(46,28,14,0.95)';
        g.fillText(text, x0, y);
      }
      g.fillStyle = 'rgba(80,50,26,0.055)';
      g.fillText(text, x0 + 0.8, y + 0.8);
      y += lineH;
    }
  };
  column(margin, 1);
  column(margin + colW + gap, 2);

  g.font = 'italic 14px "Palatino Linotype", Georgia, serif';
  g.fillStyle = 'rgba(150,58,38,0.8)';
  g.save();
  g.translate(w - 46, h / 2);
  g.rotate(Math.PI / 2);
  g.textAlign = 'center';
  g.fillText('nota bene · de magia naturali', 0, 0);
  g.restore();

  g.textAlign = 'center';
  g.font = '18px "Palatino Linotype", Georgia, serif';
  g.fillStyle = 'rgba(78,48,26,0.75)';
  g.fillText(`— ${pageNo} —`, w / 2, h - 62);

  g.globalAlpha = 0.05;
  g.textAlign = 'left';
  g.font = '16.5px "Palatino Linotype", Georgia, serif';
  for (let i = 0; i < 30; i++) {
    const rr = mulberry32(seed + 5000 + i);
    const y = top + i * lineH + 8;
    let text = '';
    for (let k = 0; k < 3; k++) text += WORDS[Math.floor(rr() * WORDS.length)] + ' ';
    g.fillText(text, margin + 12, y);
    g.fillText(text, margin + colW + gap + 12, y);
  }
  g.globalAlpha = 1;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
const SUBTITLES = [
  'De mensura desiderii', 'De luce occultata', 'De mensura silentii',
  'De speculo fracto', 'De tempore non lineari', 'De littera et spiritu',
];

/* one page of manuscript, at a size suited to a 3D page (~0.2 m wide) */
export function makePageCanvas(pageNo) {
  const SUP_W = 1024, SUP_H = 1400;      /* drawing size the layout was tuned for */
  const w = document.createElement('canvas');
  w.width = SUP_W; w.height = SUP_H;
  const chapter = Math.max(1, Math.ceil(pageNo / 16));
  drawManuscriptPage(w.getContext('2d'), SUP_W, SUP_H, 4711 + pageNo * 7919, {
    page: pageNo,
    chapter,
    subtitle: SUBTITLES[(pageNo - 1) % SUBTITLES.length],
  });

  /* downscale + shade the gutter edge (left page darkens on its right, and vice versa) */
  const target = document.createElement('canvas');
  target.width = 768; target.height = 1050;
  const g = target.getContext('2d');
  g.drawImage(w, 0, 0, target.width, target.height);

  const leftPage = pageNo % 2 === 1;
  const gw = target.width * 0.14;
  const x0 = leftPage ? target.width - gw : 0;
  const grad = g.createLinearGradient(
    leftPage ? target.width : 0, 0,
    leftPage ? target.width - gw : gw, 0,
  );
  grad.addColorStop(0, 'rgba(44,26,11,0.42)');
  grad.addColorStop(1, 'rgba(44,26,11,0)');
  g.fillStyle = grad;
  g.fillRect(x0, 0, gw, target.height);
  return target;
}

/* stitch two page canvases into the two-page spread the open book shows */
export function composeSpread(leftCanvas, rightCanvas) {
  const W = 1536, H = 1050;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');

  g.drawImage(leftCanvas, 0, 0, W / 2, H);
  g.drawImage(rightCanvas, W / 2, 0, W / 2, H);

  const gutter = g.createLinearGradient(W / 2 - 70, 0, W / 2 + 70, 0);
  gutter.addColorStop(0, 'rgba(48,28,12,0)');
  gutter.addColorStop(0.42, 'rgba(48,28,12,0.3)');
  gutter.addColorStop(0.5, 'rgba(38,22,9,0.42)');
  gutter.addColorStop(0.58, 'rgba(48,28,12,0.3)');
  gutter.addColorStop(1, 'rgba(48,28,12,0)');
  g.fillStyle = gutter;
  g.fillRect(W / 2 - 70, 0, 140, H);

  g.strokeStyle = 'rgba(70,44,22,0.35)';
  g.lineWidth = 2;
  g.beginPath(); g.moveTo(W / 2, 46); g.lineTo(W / 2, H - 46); g.stroke();

  return c;
}

/* ------------------------------------------------------------------ *
 * endpaper — hand-marbled
 * ------------------------------------------------------------------ */
export function makeEndpaperTexture(size = 512, seed = 91) {
  const r = mulberry32(seed);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#d9c39c';
  g.fillRect(0, 0, size, size);

  const palette = ['#7c2f22', '#b5763a', '#3d5670', '#54683f', '#8d6b3f'];
  for (let i = 0; i < 70; i++) {
    g.strokeStyle = palette[Math.floor(r() * palette.length)];
    g.globalAlpha = 0.25 + r() * 0.4;
    g.lineWidth = 1 + r() * 8;
    g.beginPath();
    const y = r() * size;
    for (let x = 0; x <= size; x += 12) {
      const yy = y + Math.sin(x * 0.02 + i) * 10 + Math.sin(x * 0.003 + i * 3) * 34;
      if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
    }
    g.stroke();
  }
  g.globalAlpha = 1;
  return canvasTexture(c);
}

/* ------------------------------------------------------------------ *
 * soft blob shadow
 * ------------------------------------------------------------------ */
export function makeShadowTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, size * 0.03, size / 2, size / 2, size * 0.5);
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(0.45, 'rgba(0,0,0,0.32)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return canvasTexture(c);
}

/* ------------------------------------------------------------------ *
 * additive glow sprite for dust motes
 * ------------------------------------------------------------------ */
export function makeGlowTexture(size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const r = size / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, 'rgba(255,245,225,1)');
  grad.addColorStop(0.28, 'rgba(255,225,180,0.55)');
  grad.addColorStop(0.7, 'rgba(255,200,140,0.10)');
  grad.addColorStop(1, 'rgba(255,190,120,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return canvasTexture(c);
}
