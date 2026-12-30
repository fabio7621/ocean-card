// Run from the site root with Playwright available and Google Chrome installed.
// node tests/test-tracker.cjs [--cards] [negative-example.webp ...]
const fs = require('node:fs');
const { chromium } = require('playwright');

const names = ['beluga', 'penguin', 'turtle', 'clownfish', 'ray', 'jellyfish'];
const args = process.argv.slice(2);
const data = path => 'data:image/' + (path.endsWith('.png') ? 'png' : 'webp') +
  ';base64,' + fs.readFileSync(path).toString('base64');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage();
    await page.addScriptTag({ path: 'js/tracker.js' });
    const report = await page.evaluate(async ({ urls, cards, extras }) => {
      const images = await Promise.all([...urls, ...cards, ...extras].map(async url => {
        const image = new Image();
        image.src = url;
        await image.decode();
        return image;
      }));
      const tracker = window.createTracker(images.slice(0, urls.length));
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const results = [];
      function reset(w = 640, h = 480) {
        canvas.width = w;
        canvas.height = h;
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, w, h);
      }
      function paint(i, size, angle = 0, x = canvas.width/2, y = canvas.height/2, aspect = 1) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle * Math.PI / 180);
        ctx.scale(aspect, 1);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(images[i], -size/2, -size/2, size, size);
        ctx.restore();
      }
      function check(label, i, status = 'match', tolerance = 0.04) {
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const start = performance.now(), result = tracker.detect(data);
        const milliseconds = performance.now() - start;
        const ok = status === result.status &&
          (status !== 'match' || (i === result.index && Math.hypot(result.x-0.5, result.y-0.5) < tolerance));
        results.push({ label, i, status, result, ok, milliseconds });
      }
      reset();
      check('blank', null, 'none');
      ctx.fillStyle = '#232245';
      ctx.font = 'bold 64px sans-serif';
      ctx.fillText('海洋動物圖卡', 20, 190);
      check('text', null, 'none');
      for (let i = 0; i < 3; i++) {
        reset();
        for (let n = 0; n < 200; n++) {
          ctx.fillStyle = 'hsl(' + n * 137 + ' 80% ' + (25 + n%70) + '%)';
          ctx.beginPath();
          ctx.arc((123*n) % 640, (73*n + 40*i) % 480, n%30 + 3, 0, Math.PI * 2);
          ctx.fill();
        }
        check('busy background', null, 'none');
      }
      for (let i = 0; i < extras.length; i++) {
        reset();
        ctx.drawImage(images[urls.length + cards.length + i], 0, 0, 640, 480);
        check('background', i, 'none');
      }
      for (let i = 0; i < cards.length; i++) {
        const card = images[urls.length + i];
        const ratio = card.naturalWidth / card.naturalHeight;
        reset(Math.round(800 * ratio), 800);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(card, 0, 0, canvas.width, canvas.height);
        check('print full page', i, 'match', 0.15);
        reset(400, 640);
        ctx.translate(200, 320);
        ctx.rotate(0.14);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(card, -220 * ratio, -220, 440 * ratio, 440);
        check('print at a distance', i, 'match', 0.15);
      }
      for (let i = 0; i < urls.length; i++) {
        reset(800, 800);
        paint(i, 800);
        check('original', i);
        for (const [size, angle] of [[103, -5], [160, 0], [220, 24], [301, 90], [390, -138]]) {
          reset();
          paint(i, size, angle);
          check('size ' + size + ' angle ' + angle, i);
        }
        reset(360, 640);
        ctx.filter = 'blur(1px)';
        paint(i, 204, -15, 180, 320, 0.84);
        ctx.filter = 'none';
        ctx.fillStyle = '#11113170';
        ctx.fillRect(0, 0, 360, 640);
        check('dim/angled/blurred', i);
        reset(400, 640);
        ctx.fillStyle = '#3D4B85';
        ctx.fillRect(0, 0, 400, 640);
        ctx.fillStyle = 'white';
        ctx.fillRect(80, 115, 240, 410);
        ctx.fillStyle = '#15376C';
        ctx.font = 'bold 24px sans-serif';
        ctx.fillText('海洋動物探險隊', 110, 175);
        ctx.fillText('掃描圖案收集圖章', 100, 465);
        paint(i, 181);
        check('poster', i);
        reset();
        ctx.filter = 'blur(12px)';
        paint(i, 190);
        check('out of focus', i, 'none');
        reset();
        paint(i, 65);
        check('small', i, 'small');
        reset();
        paint(i, 160, 0, 120);
        check('offcenter', i, 'offcenter');
        for (const delta of [0, 1]) {
          reset();
          paint(i, 208, 10, 160);
          paint((i + delta) % urls.length, 198, -11, 480);
          check(delta ? 'different' : 'same', i, 'multiple');
          reset();
          paint(i, 315, 0, 250);
          paint((i + delta) % urls.length, 115, 0, 510);
          check(delta ? 'different unequal' : 'same unequal', i, 'multiple');
        }
      }
      return results;
    }, {
      urls: names.map(name => data('assets/items/' + name + '.webp')),
      cards: args.includes('--cards') ? names.map(name => data('print/cards/' + name + '.png')) : [],
      extras: args.filter(arg => arg !== '--cards').map(data)
    });
    const failed = report.filter(test => !test.ok);
    const average = report.reduce((n, t) => n + t.milliseconds, 0) / report.length;
    for (const { label, i, status, result } of failed) console.log(label, names[i], 'expected', status, 'got', result);
    console.log(report.length - failed.length, '/', report.length, 'passed.', average.toFixed(1), 'ms/frame.');
    if (failed.length) process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
