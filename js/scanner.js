window.makeScanner = function makeScanner(options) {
  'use strict';
  const { items, has, count, onStamp, onDemo, chime } = options;
  const $ = id => document.getElementById(id);
  const dialog = $('scanner'), video = $('camera'), photo = $('photo');
  const hint = $('hint'), upload = $('upload'), field = $('sweep');
  const frame = document.createElement('canvas');
  const ctx = frame.getContext('2d',{willReadFrequently:true});
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let revision = 0, stream, timer, cleanup, photoURL, trackerPromise;
  const SCAN_INTERVAL = 115;
  const REQUIRED_MATCHES = 3;
  // Each async step keeps the revision it started with and stops once it is outdated.
  const isCurrent = token => dialog.open && token === revision;

  function loadLocalItems() {
    return new Promise((resolve,reject)=>{
      const script = document.createElement('script');
      script.src = 'assets/local-preview.js';
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
  }
  // File URLs can taint the canvas. Load embedded targets only for disk previews.
  async function buildTracker() {
    if (location.protocol==='file:' && !window.localItems) await loadLocalItems();
    const targets = await Promise.all(items.map(async ({id,src})=>{
      const img = new Image();
      img.src = window.localItems?.[id] || src;
      await img.decode();
      return img;
    }));
    return window.createTracker(targets);
  }
  function getTracker() {
    trackerPromise ??= buildTracker().catch(error=>{trackerPromise=null;throw error;});
    return trackerPromise;
  }
  function showHint(message) {
    if (hint.textContent !== message) hint.textContent = message;
  }
  function releaseCamera() {
    stream?.getTracks().forEach(track=>track.stop());
    stream = null;
    video.srcObject = null;
    video.hidden = true;
  }
  function releasePhoto() {
    photo.removeAttribute('src');
    if (photoURL) URL.revokeObjectURL(photoURL);
    photoURL = null;
    photo.hidden = true;
    upload.value = '';
  }
  function resetScanner() {
    revision++;
    clearTimeout(timer);
    cleanup?.();
    cleanup = null;
    releaseCamera();
    releasePhoto();
    frame.width = frame.height = 1;
    for (const id of ['finder','sweep','gesture','scan-message','scan-options']) $(id).hidden = true;
    showHint('');
    dialog.className = '';
    $('stop').setAttribute('aria-label','關閉掃描');
    $('album').disabled = false;
  }
  function close() {
    resetScanner();
    if (dialog.open) dialog.close();
  }
  function showMessage(title,note,button='重新開啟相機') {
    $('finder').hidden = true;
    $('scan-message').hidden = false;
    $('camera-status').textContent = title;
    $('camera-note').textContent = note;
    $('retry').hidden = !button;
    $('retry').textContent = button;
  }
  function statusText(status,item) {
    switch (status) {
      case 'multiple': return '一次只掃一張圖卡喔！';
      case 'small': return '再靠近圖卡一點';
      case 'offcenter': return '把動物移到框框正中央';
      case 'match': return has(item) ? `${item.name}章已收集，換一張試試！` : `找到${item.name}了，請拿穩！`;
      default: return '請對準一張動物圖卡，拿穩並避開反光';
    }
  }

  // A locked round keeps the live background without checking additional frames.
  function startCollecting(index,origin,demo=false) {
    const item = items[index];
    if (!item || has(item)) return;
    const token = ++revision;
    clearTimeout(timer);
    $('scan-options').hidden = $('scan-message').hidden = $('finder').hidden = true;
    $('scan-title').textContent = (demo ? '試玩・':'收集')+item.name;
    $('stop').setAttribute('aria-label',demo?'離開本輪試玩':'離開本輪收集');
    dialog.classList.add('collecting');
    field.hidden = $('gesture').hidden = false;
    field.focus({preventScroll:true});
    chime([440,660]);
    cleanup = window.startSweep({
      container:field,src:item.src,origin,
      onCollect:remaining => chime([remaining ? 700+50*(8-remaining) : 1320]),
      onFinish() {
        if (!isCurrent(token)) return;
        close();
        onStamp(item);
      }
    });
  }
  function sampleFrame(image, w, h, live) {
    let sx=0, sy=0;
    if (live) {
      const ratio = dialog.clientWidth / dialog.clientHeight;
      if (w/h > ratio) { sx=(w-h*ratio)/2; w=h*ratio; }
      else { sy=(h-w/ratio)/2; h=w/ratio; }
    }
    // Use the same object-fit crop as the video element for accurate hit positions.
    const scale = (live?640:800) / Math.max(w,h);
    const width = Math.max(1,Math.round(w*scale)), height = Math.max(1,Math.round(h*scale));
    if (frame.width!==width) frame.width=width;
    if (frame.height!==height) frame.height=height;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0,0,width,height);
    ctx.drawImage(image,sx,sy,w,h,0,0,width,height);
    return ctx.getImageData(0,0,width,height);
  }

  function watchCamera(token,tracker) {
    let last=-1, matches=0;
    function check() {
      if (!isCurrent(token)) return;
      if (video.readyState >= 2 && video.videoWidth && !document.hidden) {
        let result;
        try {
          result = tracker.detect(sampleFrame(video,video.videoWidth,video.videoHeight,true));
        } catch {
          showCameraError('辨識暫時中斷','請重試，或從相簿選一張清楚的圖卡。');
          return;
        }
        const {status,index,x,y} = result;
        const item = items[index];
        showHint(statusText(status,item));
        if (status==='match' && !has(item)) {
          matches = last===index?matches+1:1;
          last = index;
          if (matches===REQUIRED_MATCHES) {
            startCollecting(index,{x,y});
            return;
          }
        } else { matches=0; last=-1; }
      }
      timer = setTimeout(check,SCAN_INTERVAL);
    }
    check();
  }
  function showCameraError(title,note) {
    resetScanner();
    $('scan-options').hidden = false;
    showMessage(title,note);
  }
  async function startCamera() {
    resetScanner();
    const token = revision;
    $('scan-title').textContent = '掃描圖卡';
    $('scan-options').hidden = false;
    showMessage('準備開啟相機','請允許使用相機，或選擇下方的其他方式。','');
    if (!navigator.mediaDevices?.getUserMedia) {
      showCameraError('這裡無法開啟相機',isSecureContext ?
        '請換用支援相機的瀏覽器，或選擇下方的其他方式。':'請用 HTTPS 網址開啟相機，或從相簿選擇圖卡。');
      return;
    }
    try {
      const feed = await navigator.mediaDevices.getUserMedia({
        video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:960}},audio:false
      });
      if (!isCurrent(token)) {
        feed.getTracks().forEach(track=>track.stop());
        return;
      }
      stream = feed;
      feed.getVideoTracks()[0]?.addEventListener('ended',()=>{
        if (isCurrent(token)) showCameraError('相機已中斷','請重新開啟相機，或選擇下方的其他方式。');
      });
      video.srcObject = stream;
      video.hidden = false;
      const [,tracker] = await Promise.all([video.play(), getTracker()]);
      if (!isCurrent(token)) return;
      $('scan-message').hidden = true;
      $('finder').hidden = false;
      watchCamera(token,tracker);
    } catch (error) {
      if (!isCurrent(token)) return;
      const denied = ['NotAllowedError','SecurityError'].includes(error.name);
      showCameraError(denied?'未取得相機權限':'目前無法使用相機',
        denied?'請在瀏覽器設定允許使用相機，或選擇下方的其他方式。':
        '請確認裝置有相機，且沒有其他程式正在使用。也可以從相簿選圖。');
    }
  }
  // The photo is letterboxed (object-fit: contain), so scale its position to the dialog.
  function photoToDialog(image,x,y) {
    const {clientWidth,clientHeight} = dialog;
    const ratio = Math.min(clientWidth/image.width,clientHeight/image.height);
    return {
      x:.5+(x-.5)*ratio*image.width/clientWidth,
      y:.5+(y-.5)*ratio*image.height/clientHeight
    };
  }
  async function scanAlbumPhoto(file) {
    resetScanner();
    const token = revision;
    $('scan-title').textContent = '相簿辨識';
    $('scan-options').hidden = false;
    $('album').disabled = true;
    showMessage('正在找海洋明星…','照片只在此裝置上處理。','');
    try {
      const image = new Image();
      photoURL = URL.createObjectURL(file);
      image.src = photoURL;
      const [,tracker] = await Promise.all([image.decode(),getTracker()]);
      if (!isCurrent(token)) return;
      const result = tracker.detect(sampleFrame(image,image.naturalWidth,image.naturalHeight,false));
      const {status,index,x,y} = result;
      if (status!=='match' || has(items[index])) {
        showMessage(status==='match'?'已經蓋過章囉！':'再試一次',statusText(status,items[index]),'改用相機');
        return;
      }
      photo.src = photoURL;
      photo.hidden = false;
      $('scan-message').hidden = $('scan-options').hidden = true;
      startCollecting(index,photoToDialog(image,x,y));
    } catch {
      if (isCurrent(token)) showMessage('無法讀取這張照片','請選擇清楚的 JPG、PNG 或 WebP 圖片。','改用相機');
    } finally {
      if (isCurrent(token)) $('album').disabled = false;
    }
  }
  function startDemo(index) {
    const item = items[index];
    const token = revision;
    $('scan-title').textContent = `試玩・${item.name}`;
    dialog.className = 'demo';
    photo.src = item.src;
    photo.hidden = false;
    timer = setTimeout(()=>{
      if (isCurrent(token)) startCollecting(index,{x:.5,y:.4},true);
    },reduced.matches?60:690);
  }
  function open(demoIndex) {
    resetScanner();
    if (!dialog.open) dialog.showModal();
    $('scan-count').textContent = `${count()} / ${items.length}`;
    $('stop').focus({preventScroll:true});
    if (demoIndex === undefined) return startCamera();
    if (!items[demoIndex]) return close();
    startDemo(demoIndex);
  }
  $('retry').onclick = startCamera;
  $('stop').onclick = close;
  $('sample').onclick = () => {close();onDemo();};
  $('album').onclick = () => {
    // Cancel outstanding camera requests before opening the native file chooser.
    resetScanner();
    $('scan-title').textContent = '相簿選圖';
    $('scan-options').hidden = false;
    showMessage('選一張圖卡照片','照片裡只要有一張完整的動物圖卡。','改用相機');
    upload.click();
  };
  upload.onchange = () => { if (upload.files[0] && dialog.open) scanAlbumPhoto(upload.files[0]); };
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
  window.addEventListener('pagehide',close);
  return {open,close};
};
