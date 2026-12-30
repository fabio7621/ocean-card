// On-device matching for the six printed illustrations. No camera frames are retained.
(() => {
  'use strict';

  function gray({ width: w, height: h, data }) {
    const pixels = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < pixels.length; i++, p += 4) {
      const y = (77 * data[p] + 150 * data[p + 1] + 29 * data[p + 2]) >> 8;
      pixels[i] = 255 - (255 - y) * data[p + 3] / 255;
    }
    return { pixels, w, h };
  }

  function half({ pixels, w, h }) {
    const width = w >> 1, height = h >> 1;
    const down = new Uint8Array(width * height);
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0, p = 2 * y * w; x < width; x++, p += 2) {
        down[i++] = (pixels[p] + pixels[p + 1] + pixels[p + w] + pixels[p + w + 1] + 2) >> 2;
      }
    }
    return { pixels: down, w: width, h: height };
  }

  function smooth({ pixels: a, w, h }) {
    const b = a.slice();
    for (let y = 1; y < h - 1; y++) {
      for (let i = y * w + 1, end = (y + 1) * w - 1; i < end; i++) {
        b[i] = (4 * a[i] + 2 * (a[i-1] + a[i+1] + a[i-w] + a[i+w]) +
          a[i-w-1] + a[i-w+1] + a[i+w-1] + a[i+w+1] + 8) >> 4;
      }
    }
    return { pixels: b, w, h };
  }

  // Select points with strong gradients in two directions, spread across the frame.
  function corners({ pixels: a, w, h }, limit, separation) {
    const scores = new Float32Array(a.length);
    const points = [];
    for (let y = 16; y < h - 16; y++) {
      for (let i = y * w + 16, end = (y + 1) * w - 16; i < end; i++) {
        if (Math.abs(a[i-2] - a[i+2]) + Math.abs(a[i-2*w] - a[i+2*w]) < 15) continue;
        let xx = 0, xy = 0, yy = 0;
        for (let k = -w; k <= w; k += w) {
          for (let j = i + k - 1; j <= i + k + 1; j++) {
            const gx = a[j+1] - a[j-1], gy = a[j+w] - a[j-w];
            xx += gx * gx;
            yy += gy * gy;
            xy += gx * gy;
          }
        }
        if (xx + yy > 0) scores[i] = (xx * yy - xy * xy) / (xx + yy);
      }
    }
    for (let i = 16 * w; i < scores.length - 16 * w; i++) {
      const s = scores[i];
      if (s > 240 && s >= scores[i-1] && s > scores[i+1] && s >= scores[i-w] && s > scores[i+w] &&
          s >= scores[i-w-1] && s > scores[i+w+1] && s >= scores[i-w+1] && s > scores[i+w-1]) {
        points.push(i);
      }
    }
    points.sort((i, j) => scores[j] - scores[i]);
    const selected = [];
    for (const p of points) {
      if (scores[p] === 0) continue;
      selected.push(p);
      if (selected.length >= limit) break;
      for (let y = -separation; y <= separation; y++) {
        scores.fill(0, p + y * w - separation, p + y * w + separation + 1);
      }
    }
    return selected;
  }

  // Rotation-normalized patch. A 64-bit brightness signature avoids comparing
  // every full descriptor. The floating-point comparison ignores uniform exposure shifts.
  const samples = [];
  for (const [radius, n] of [[3, 10], [6, 14], [10, 18], [15, 22]]) {
    for (let i = 0; i < n; i++) {
      const angle = i * 2 * Math.PI / n;
      samples.push([radius * Math.cos(angle), radius * Math.sin(angle)]);
    }
  }

  function describe({ pixels: a, w }, p) {
    let mx = 0, my = 0;
    for (let y = -8; y <= 8; y += 2) {
      for (let x = -8; x <= 8; x += 2) {
        if (x*x + y*y > 64) continue;
        const v = a[p + y*w + x];
        mx += x * v;
        my += y * v;
      }
    }
    const angle = Math.atan2(my, mx);
    const c = Math.cos(angle), s = Math.sin(angle);
    const values = new Float32Array(64);
    let sum = 0, sum2 = 0, lo = 0, hi = 0;
    for (let i = 0; i < 64; i++) {
      const [x, y] = samples[i];
      const v = a[p + Math.round(c*x - s*y) + w * Math.round(s*x + c*y)];
      values[i] = v;
      sum += v;
      sum2 += v * v;
    }
    const norm = Math.sqrt(sum2 - sum * sum / 64) || 1;
    for (let i = 0; i < 64; i++) {
      values[i] = (values[i] - sum / 64) / norm;
      if (values[i] > 0) {
        if (i < 32) lo |= 1 << i;
        else hi |= 1 << (i - 32);
      }
    }
    return { lo, hi, values, angle };
  }

  function bits(n) {
    n -= (n >>> 1) & 0x55555555;
    n = (n & 0x33333333) + ((n >>> 2) & 0x33333333);
    return (((n + (n >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
  }

  function findMatches(frame, factor, library, matches) {
    for (const p of corners(frame, Math.ceil(180 / Math.sqrt(factor)), 6)) {
      const f = describe(frame, p);
      let best = null, second = null, bestErr = 0.48, secondErr = bestErr;
      for (const t of library) {
        if (bits(f.lo ^ t.lo) + bits(f.hi ^ t.hi) > 13) continue;
        let err = 0;
        for (let j = 0; j < 64 && err < secondErr; j++) {
          const d = f.values[j] - t.values[j];
          err += d * d;
        }
        if (err >= secondErr) continue;
        if (err < bestErr) {
          second = best;
          secondErr = bestErr;
          best = t;
          bestErr = err;
        } else {
          second = t;
          secondErr = err;
        }
      }
      for (const t of [best, second]) {
        if (!t) continue;
        matches[t.index].push({
          x: ((p % frame.w) + 0.5) * factor, y: (Math.floor(p / frame.w) + 0.5) * factor,
          u: t.u, v: t.v, scale: t.side * factor, angle: f.angle - t.angle,
          err: t === best ? bestErr : secondErr
        });
      }
    }
  }

  // Two correspondences define a similarity transform from card space to frame.
  function proposals(matches) {
    const candidates = [];
    const points = matches.sort((a,b) => a.err - b.err).slice(0, 90);
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      for (let j = 0; j < i; j++) {
        const q = points[j], du = q.u - p.u, dv = q.v - p.v;
        const d2 = du*du + dv*dv;
        if (d2 < 0.024) continue;
        const dx = q.x - p.x, dy = q.y - p.y;
        const side = Math.sqrt((dx*dx + dy*dy) / d2);
        if (side < Math.max(p.scale,q.scale) * 0.62 || side > Math.min(p.scale,q.scale) * 1.6) continue;
        const a = (dx*du + dy*dv) / d2, c = (dy*du - dx*dv) / d2;
        const angle = Math.atan2(c,a);
        if (Math.cos(p.angle - angle) < 0.75 || Math.cos(q.angle - angle) < 0.75) continue;
        const x = p.x - a*p.u + c*p.v, y = p.y - c*p.u - a*p.v;
        let votes = 0;
        const inliers = [];
        for (const r of points) {
          const ex = x + a*r.u - c*r.v - r.x, ey = y + c*r.u + a*r.v - r.y;
          const error = (ex*ex + ey*ey) / (2 + side * 0.05) ** 2;
          if (error > 1 || r.scale < side/2 || r.scale > side*2) continue;
          votes += (1 - r.err) * (1 - error);
          inliers.push(r);
        }
        candidates.push({ x, y, side, a, b: -c, c, d: a, votes, inliers });
      }
    }
    return candidates.sort((a,b) => b.votes - a.votes);
  }

  // Least-squares affine fit accommodates cards photographed at a slight angle.
  function affine({ inliers: points, side }) {
    if (points.length < 4) return null;
    let u = 0, v = 0, x = 0, y = 0;
    for (const p of points) {
      u += p.u; v += p.v; x += p.x; y += p.y;
    }
    u /= points.length; v /= points.length; x /= points.length; y /= points.length;
    let uu = 0, uv = 0, vv = 0, ux = 0, vx = 0, uy = 0, vy = 0;
    for (const p of points) {
      const du = p.u - u, dv = p.v - v;
      uu += du*du; uv += du*dv; vv += dv*dv;
      ux += du*(p.x - x); vx += dv*(p.x - x);
      uy += du*(p.y - y); vy += dv*(p.y - y);
    }
    const det = uu*vv - uv*uv;
    if (det < 0.003) return null;
    const a = (ux*vv - vx*uv) / det, b = (vx*uu - ux*uv) / det;
    const c = (uy*vv - vy*uv) / det, d = (vy*uu - uy*uv) / det;
    const area = a*d - b*c;
    if (area < side*side*0.63 || area > side*side*1.5 || a*a+b*b+c*c+d*d > 2.2*area) return null;
    return { x: x - a*u - b*v, y: y - c*u - d*v, a, b, c, d, side: Math.sqrt(area) };
  }

  const GRID = 48;

  // Verify the entire motif, not just a shared feature like an eye or a fin.
  function correlation(levels, target, { x, y, a, b, c, d, side }) {
    const level = Math.min(levels.length - 1, Math.max(0, Math.round(Math.log2(side / GRID))));
    const { pixels, w, h } = levels[level], scale = 1 / (2 ** level);
    const dx = a * scale / GRID, dy = c * scale / GRID;
    let sum = 0, ref = 0, sum2 = 0, ref2 = 0, total = 0, n = 0;
    for (let j = 0, k = 0; j < GRID; j++) {
      const v = (j + 0.5) / GRID - 0.5;
      let px = (x + b*v - 0.5*a) * scale + dx/2;
      let py = (y + d*v - 0.5*c) * scale + dy/2;
      for (let i = 0; i < GRID; i++, k++, px += dx, py += dy) {
        if (px < 0 || py < 0 || px >= w || py >= h) continue;
        const q = pixels[(py|0) * w + (px|0)], r = target[k];
        n++; sum += q; sum2 += q*q; ref += r; ref2 += r*r; total += r*q;
      }
    }
    if (n < GRID * GRID * 0.75) return 0;
    const variance = n*sum2 - sum*sum, reference = n*ref2 - ref*ref;
    if (variance < reference * 0.055 || variance < 64*n*n) return 0;
    return (n*total - sum*ref) / Math.sqrt(variance * reference);
  }

  function locate(matches, levels, target, index) {
    const found = [];
    const tested = [];
    for (const t of proposals(matches)) {
      // Once a copy is well localized, reserve checks for a second copy elsewhere.
      if (found.some(p => p.score > 0.9 && Math.hypot(p.x - t.x, p.y - t.y) < p.side * 0.22)) continue;
      if (tested.some(p => Math.hypot(p.x - t.x, p.y - t.y) < t.side * 0.035 &&
          Math.hypot(p.a - t.a, p.c - t.c) < t.side * 0.08)) continue;
      if (tested.length >= 20) break;
      tested.push(t);
      const refined = affine(t);
      for (const pose of [t, refined]) {
        if (!pose) continue;
        const score = correlation(levels, target, pose);
        if (score > 0.77) found.push({ ...pose, index, score });
      }
    }
    return found;
  }

  window.createTracker = function createTracker(images) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const library = [];
    function render(image, side, pad) {
      canvas.width = canvas.height = side + 2 * pad;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, pad, pad, side, side);
      return smooth(gray(ctx.getImageData(0, 0, canvas.width, canvas.height)));
    }
    const targets = images.map((image, index) => {
      const pad = 16;
      for (const side of [48, 62, 81, 105, 136, 177, 230]) {
        const frame = render(image, side, pad);
        for (const p of corners(frame, 70, 5)) {
          const u = (p % frame.w + 0.5 - pad) / side - 0.5;
          const v = (Math.floor(p / frame.w) + 0.5 - pad) / side - 0.5;
          library.push({ ...describe(frame, p), index, u, v, side });
        }
      }
      return render(image, GRID, 0).pixels;
    });

    return {
      detect(imageData) {
        const matches = targets.map(() => []);
        const { width, height } = imageData, short = Math.min(width, height);
        const levels = [];
        let frame = gray(imageData);
        for (let factor = 1; factor <= 16; factor *= 2) {
          const level = smooth(frame);
          levels.push(level);
          if (short / factor >= 60 && factor <= 4) findMatches(level, factor, library, matches);
          if (factor < 16) frame = half(frame);
        }
        const results = targets.flatMap((target, index) => locate(matches[index], levels, target, index));
        const best = results.sort((a,b) => b.score - a.score)[0];
        if (!best) return { status: 'none' };
        if (results.some(p => Math.hypot(p.x - best.x, p.y - best.y) > 0.45 * Math.max(p.side, best.side))) {
          return { status: 'multiple' };
        }
        const { x, y, side, index } = best;
        let status = 'match';
        if (side < 0.19 * short) status = 'small';
        else if (Math.max(Math.abs(x - width/2), Math.abs(y - height/2)) > 0.3 * short) status = 'offcenter';
        return { status, index, x: x / width, y: y / height };
      }
    };
  };
})();
