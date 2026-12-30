// Run from the site root with Playwright and Chrome. The test replaces getUserMedia
// before the page loads, and only ever streams a canvas inside this browser context.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { pathToFileURL } = require('node:url');

async function simulateCamera(sources) {
  const state = window.testFeed;
  const images = {};
  for (const [name, src] of Object.entries(sources)) {
    const img = new Image();
    img.src = src;
    await img.decode();
    images[name] = img;
  }

  // Use a landscape sensor in a portrait scanner. The colored strip is outside
  // the visible crop and identifies which frame the video element actually shows.
  const sensor = document.createElement('canvas');
  sensor.width = 960;
  sensor.height = 720;
  const ctx = sensor.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  state.draw = (...ids) => {
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 960, 720);
    ctx.fillStyle = ids[0] === 'turtle' ? 'red' : 'blue';
    ctx.fillRect(0, 0, 100, 720);
    ids.forEach((id, i) => {
      const y = ids.length > 1 ? 208 + i * 304 : 360;
      ctx.drawImage(images[id], 360, y - 120, 240, 240);
    });
    state.tracks.at(-1)?.requestFrame();
  };
  state.videoIsRed = () => {
    const video = document.querySelector('#camera');
    if (video.readyState < 2) return false;
    probe.drawImage(video, 20, 20, 1, 1, 0, 0, 1, 1);
    return probe.getImageData(0, 0, 1, 1).data[0] > 200;
  };
  state.draw();
  state.open = async constraints => {
    state.constraints = constraints;
    const stream = sensor.captureStream(30);
    const [track] = stream.getVideoTracks();
    state.tracks.push(track);
    const refresh = setInterval(() => {
      if (track.readyState === 'ended') return clearInterval(refresh);
      ctx.fillRect(0, 0, 1, 1);
      track.requestFrame();
    }, 33);
    if (state.delay) await new Promise(resolve => { state.grant = resolve; });
    return stream;
  };

  // Observe the real recognizer and the DOM immediately after each call. No
  // detection result, scanner timer, or collection event is fabricated here.
  const original = window.createTracker;
  window.createTracker = images => {
    const tracker = original(images);
    return {
      detect(frame) {
        const result = tracker.detect(frame);
        const hit = result.status === 'match' ? result.index : result.status;
        if (hit === 0 && state.interrupt && state.history.at(-1)?.hit === 0) {
          state.interrupt = false;
          state.draw();
        }
        queueMicrotask(() => state.history.push({ hit, collecting: !document.querySelector('#sweep').hidden }));
        return result;
      }
    };
  };
}

async function run() {
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(6000);
  const visible = selector => page.locator(selector).waitFor({ state: 'visible' });
  const draw = (...ids) => page.evaluate(ids => testFeed.draw(...ids), ids);
  const history = () => page.evaluate(() => testFeed.history);
  const collect = async n => {
    await page.focus('#sweep');
    for (let i = 0; i < n; i++) await page.keyboard.press('Space');
  };
  const score = async n => assert.equal(await page.textContent('#score'), String(n));
  const released = async n => {
    await page.waitForFunction(n => testFeed.tracks.length === n &&
      testFeed.tracks.every(t => t.readyState === 'ended') &&
      document.querySelector('#camera').srcObject === null, n);
    assert.equal(await page.isVisible('#scanner'), false);
  };
  const lock = async index => {
    await visible('#sweep');
    const samples = await history();
    assert.notEqual(samples.at(-4)?.hit, index);
    const trace = samples.slice(-3);
    assert.deepEqual(trace.map(e => e.hit), [index, index, index]);
    assert.deepEqual(trace.map(e => e.collecting), [false, false, true]);
    assert.equal(await page.locator('.sweep-pickup').count(), 8);
  };
  try {
    await page.addInitScript(() => {
      const state = window.testFeed = { requests: 0, history: [], tracks: [] };
      Object.defineProperty(navigator, 'mediaDevices', { value: {
        getUserMedia(constraints) { state.requests++; return state.open(constraints); }
      } });
    });
    await page.goto(pathToFileURL('index.html').href);
    await page.evaluate(simulateCamera, Object.fromEntries(['beluga', 'turtle'].map(id =>
      [id, 'data:image/webp;base64,' + readFileSync('assets/items/' + id + '.webp').toString('base64')])));
    assert.equal(await page.evaluate(() => testFeed.requests), 0);
    await page.click('#action');
    await visible('#camera');
    await visible('#finder');
    const request = await page.evaluate(() => testFeed.constraints);
    assert.equal(request.video.facingMode.ideal, 'environment');
    assert.equal(request.audio, false);
    await draw('beluga', 'beluga');
    await page.waitForFunction(() => testFeed.history.at(-1)?.hit === 'multiple');
    assert.match(await page.innerText('#hint'), /一次只掃一張/);
    await draw();
    await page.waitForFunction(() => testFeed.history.at(-1)?.hit === 'none');
    await draw('turtle', 'beluga');
    await page.waitForFunction(() => testFeed.history.at(-1)?.hit === 'multiple');
    assert.equal(await page.isVisible('#sweep'), false);
    console.log('Camera opt-in, environment-facing video, same and different pairs OK');

    await page.evaluate(() => { testFeed.interrupt = true; testFeed.draw('beluga'); });
    await page.waitForFunction(() => !testFeed.interrupt && testFeed.history.at(-1)?.hit === 'none');
    assert.equal((await history()).filter(e => e.hit === 0).length, 2);
    assert.equal(await page.isVisible('#sweep'), false);
    await draw('beluga');
    await lock(0);
    const samples = (await history()).length;
    await collect(7);
    await draw('turtle');
    await page.waitForFunction(() => testFeed.videoIsRed());
    await page.waitForTimeout(400);
    assert.equal((await history()).length, samples);
    assert.match(await page.innerText('#scan-title'), /白鯨/);
    assert.equal(await page.locator('.sweep-pickup img[src$="beluga.webp"]').count(), 1);
    await score(0);
    await page.click('#stop');
    await released(1);
    await page.waitForTimeout(400);
    await score(0);
    assert.equal(await page.locator('.sweep-stage').count(), 0);
    console.log('Two interrupted matches, three consecutive matches, locked round, 7/8 exit and release OK');

    await page.click('#action');
    await lock(2);
    await score(0);
    await collect(8);
    await visible('#sheet[data-page=result]');
    await released(2);
    await score(1);
    assert.equal(await page.locator('[data-id=turtle] .mark').count(), 1);
    await page.evaluate(() => { testFeed.history.length = 0; });
    await page.click('[data-act=again]');
    await page.waitForFunction(() => testFeed.history.filter(e => e.hit === 2).length >= 4);
    assert.match(await page.innerText('#hint'), /已收集/);
    assert.equal(await page.isVisible('#sweep'), false);
    await score(1);
    await page.keyboard.press('Escape');
    await released(3);
    console.log('New round, stamp, duplicate suppression, completion and Escape release OK');

    await page.evaluate(() => { testFeed.delay = true; });
    await page.click('#action');
    await page.waitForFunction(() => typeof testFeed.grant === 'function');
    await page.click('#stop');
    await page.evaluate(() => testFeed.grant());
    await released(4);
    await score(1);
    assert.deepEqual(errors, []);
    console.log('Late permission after closing releases stream OK');
  } catch (error) {
    console.error(await page.innerText('body'), (await history()).slice(-12), errors);
    throw error;
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
