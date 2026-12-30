(() => {
  'use strict';

  // Stagger the rows within thumb reach, switching to 4 × 2 on short screens.
  const portrait = [[.02, .06], [.48, .12], [.96, .01], [.23, .48],
                    [.77, .55], [.04, .89], [.52, .99], [.98, .93]];
  const landscape = [[0, .13], [.30, 0], [.63, .08], [.96, .02],
                     [.04, .94], [.36, .88], [.70, 1], [1, .91]];
  const palette = ['#fffbac', '#fff', '#70fff6', '#ffc9eb'];
  const clamp = n => Math.max(0, Math.min(1, n));
  const mix = (a, b, t) => a + (b - a) * t;

  // Keep all coordinates in local CSS pixels, including on retina screens.
  function layout(width, height, bubbles) {
    const bottom = height - Math.min(126, height * .35);
    const room = bottom - Math.min(100, height * .27);
    const wide = room < width * .87;
    const points = wide ? landscape : portrait;
    const size = Math.min(96, width * (wide ? .18 : .22), room / (wide ? 2.85 : 3.9));
    const margin = size * .7;
    const span = Math.min(room - margin * 2, size * (wide ? 1.65 : 4.2));
    bubbles.forEach((bubble, i) => {
      const [u, v] = points[i];
      bubble.endX = mix(margin, width - margin, u);
      bubble.endY = bottom - margin - span * (1 - v);
    });
    return size;
  }

  function flight(bubble, t, source, height) {
    const u = 1 - (1 - t) ** 1.65;
    const arc = 4 * u * (1 - u);
    const rise = Math.min(height * .22, (source.y + bubble.endY) * .35);
    return {
      x: mix(source.x, bubble.endX, u) + bubble.bend * arc,
      y: mix(source.y, bubble.endY, u) - rise * arc
    };
  }

  function streak(ctx, a, b, width, alpha) {
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineWidth = width;
    ctx.strokeStyle = '#6df5ff99';
    ctx.stroke();
    ctx.lineWidth = width * .34;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function splash(ctx, { x, y, last }, t, size) {
    const radius = size * (last ? 1.6 : 1) * (1 - (1 - t) ** 3);
    const count = last ? 24 : 12;
    ctx.globalAlpha = 1 - t * t;
    ctx.beginPath();
    ctx.arc(x, y, radius * .8, 0, Math.PI * 2);
    ctx.strokeStyle = last ? '#fff99c' : '#d9fffe';
    ctx.lineWidth = (1 - t) * 5;
    ctx.stroke();
    for (let i = 0; i < count; i++) {
      const angle = 2 * Math.PI * i / count;
      const reach = radius * (i % 2 ? 1.1 : .78);
      const px = x + Math.cos(angle) * reach;
      const py = y + Math.sin(angle) * reach + t * t * 12;
      const r = (1 - t) * (last ? 12 : 8);
      ctx.beginPath();
      if (i % 3 === 1) {
        ctx.arc(px, py, r * .7, 0, 2 * Math.PI);
        ctx.strokeStyle = '#ecffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else {
        for (let j = 0; j < 8; j++) {
          const s = j % 2 ? r * .32 : r;
          ctx.lineTo(px + Math.cos(j * Math.PI / 4) * s, py + Math.sin(j * Math.PI / 4) * s);
        }
        ctx.fillStyle = palette[i % palette.length];
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  window.startSweep = function startSweep({ container, src, origin, onCollect, onFinish }) {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const stage = document.createElement('div');
    stage.className = 'sweep-stage';
    stage.setAttribute('aria-hidden', 'true');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    stage.append(canvas);
    const bubbles = portrait.map((_, i) => {
      const node = document.createElement('span');
      node.className = 'sweep-bubble sweep-pickup';
      node.style.setProperty('--sweep-phase', -i * .34 + 's');
      const orb = document.createElement('span');
      orb.className = 'sweep-orb';
      const image = new Image();
      image.src = src;
      image.alt = '';
      image.draggable = false;
      orb.append(image);
      node.append(orb);
      stage.append(node);
      return { node, i, duration: 860 + (i * 53) % 136 };
    });
    const available = new Set(bubbles);
    container.append(stage);

    const source = {};
    const trail = [];
    const started = performance.now();
    let size, width, height, pointer, frame, disposed = false;

    function requestFrame() {
      if (!frame && !disposed) frame = requestAnimationFrame(paint);
    }

    function resize() {
      width = stage.clientWidth;
      height = stage.clientHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      size = layout(width, height, bubbles);
      stage.style.setProperty('--sweep-size', size + 'px');
      source.x = width * clamp(origin.x);
      source.y = height * clamp(origin.y);
      for (const b of available) {
        b.bend = (b.endX / width - .5) * size * 1.55;
        b.settled = false;
      }
      requestFrame();
    }

    function place(b, point, scale, angle) {
      b.x = point.x;
      b.y = point.y;
      const offset = 'translate3d(' + (b.x - size / 2) + 'px,' + (b.y - size / 2) + 'px,0)';
      b.node.style.transform = offset + ' rotate(' + angle + 'deg) scale(' + scale + ')';
    }

    function paintTrail(now, quiet) {
      while (trail.length && (quiet || now - trail[0].time > 175)) trail.shift();
      for (let i = 1; i < trail.length; i++) {
        const fade = clamp(1 - (now - trail[i].time) / 175);
        streak(ctx, trail[i - 1], trail[i], fade * 14, fade);
      }
      return trail.length > 0;
    }

    // The painters below return whether the bubble still needs another frame.
    function paintHit(b, now, quiet) {
      const hit = b.hit;
      const duration = quiet ? 120 : hit.last ? 425 : 305;
      const t = clamp((now - hit.time) / duration);
      if (t >= 1) {
        b.done = true;
        b.node.remove();
        return false;
      }
      b.node.style.opacity = 1 - (quiet ? t : t ** 3);
      if (!quiet) {
        const scale = t < .28 ? 1 + t : 1.28 * (1 - ((t - .28) / .72) ** 1.5);
        const x = mix(hit.x, hit.target.x, t);
        const y = mix(hit.y, hit.target.y, t);
        place(b, { x, y }, scale, t * t * 150);
        splash(ctx, hit, t, size);
      }
      return true;
    }

    function paintFlight(b, now, quiet) {
      const t = quiet ? 1 : clamp((now - started - b.i * 34) / b.duration);
      b.visible = t >= .15;
      if (t === 1) {
        b.settled = true;
        place(b, { x: b.endX, y: b.endY }, 1, 0);
        b.node.classList.add('sweep-idle');
        return false;
      }
      const current = flight(b, t, source, height);
      let point = current;
      for (let i = 1; i <= 9 && t > i * .019; i++) {
        const prev = flight(b, t - i * .019, source, height);
        streak(ctx, point, prev, 12 - i, (1 - t) * (1 - i / 10));
        point = prev;
      }
      const scale = Math.min(1, t * 3) + Math.sin(t * Math.PI * 3) * .08;
      place(b, current, scale, (b.i % 2 ? -75 : 75) * (1 - t));
      return true;
    }

    function paint(now) {
      frame = null;
      ctx.clearRect(0, 0, width, height);
      const quiet = reduced.matches;
      let moving = paintTrail(now, quiet);
      for (const b of bubbles) {
        if (b.done || (b.settled && !b.hit)) continue;
        const active = b.hit ? paintHit(b, now, quiet) : paintFlight(b, now, quiet);
        moving ||= active;
      }
      if (moving) requestFrame();
      else if (!available.size) {
        cleanup();
        onFinish();
      }
    }

    function collect(b, target) {
      if (disposed || !available.delete(b)) return;
      const x = b.x ?? source.x;
      const y = b.y ?? source.y;
      b.hit = { x, y, target: target || { x, y }, time: performance.now(), last: !available.size };
      b.node.classList.remove('sweep-pickup', 'sweep-last');
      if (available.size === 1) available.forEach(last => last.node.classList.add('sweep-last'));
      requestFrame();
      onCollect(available.size);
    }

    function position(e) {
      const rect = stage.getBoundingClientRect();
      return { x: (e.clientX - rect.left) * width / rect.width,
               y: (e.clientY - rect.top) * height / rect.height };
    }

    // Orthogonal projection finds the nearest point on even a very long swipe.
    function sweep(a, b) {
      const dx = b.x - a.x, dy = b.y - a.y;
      const length2 = dx * dx + dy * dy;
      const hits = [];
      for (const bubble of available) {
        if (!bubble.visible) continue;
        const { x, y } = bubble;
        const u = length2 ? clamp(((x - a.x) * dx + (y - a.y) * dy) / length2) : 0;
        const target = { x: a.x + u * dx, y: a.y + u * dy };
        const distance = Math.hypot(x - target.x, y - target.y);
        if (distance <= Math.max(24, size * .59)) hits.push({ bubble, u, distance, target });
      }
      hits.sort((p, q) => p.u - q.u || p.distance - q.distance);
      for (const hit of hits) {
        collect(hit.bubble, hit.target);
        if (!length2) break;
      }
    }

    function down(e) {
      if (pointer || e.button !== 0 || !available.size) return;
      e.preventDefault();
      stage.setPointerCapture(e.pointerId);
      const point = position(e);
      pointer = { id: e.pointerId, point };
      trail.length = 0;
      if (!reduced.matches) trail.push({ ...point, time: performance.now() });
      sweep(point, point);
    }

    function move(e) {
      if (pointer?.id !== e.pointerId || !available.size) return;
      const next = position(e), prev = pointer.point;
      if (Math.hypot(next.x - prev.x, next.y - prev.y) < 2) return;
      pointer.point = next;
      if (!reduced.matches) {
        trail.push({ ...next, time: performance.now() });
        requestFrame();
      }
      sweep(prev, next);
    }

    function release(e) {
      if (pointer?.id !== e.pointerId) return;
      if (e.type === 'pointerup') move(e);
      pointer = null;
    }

    function key(e) {
      if (e.target !== container || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      if (!e.repeat && available.size) collect(available.values().next().value);
    }

    function cleanup() {
      if (disposed) return;
      disposed = true;
      if (frame) cancelAnimationFrame(frame);
      observer.disconnect();
      container.removeEventListener('keydown', key);
      stage.remove();
      available.clear();
    }

    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    resize();
    stage.addEventListener('pointerdown', down);
    stage.addEventListener('pointermove', move);
    stage.addEventListener('pointerup', release);
    stage.addEventListener('pointercancel', release);
    stage.addEventListener('lostpointercapture', release);
    container.addEventListener('keydown', key);
    return cleanup;
  };
})();
