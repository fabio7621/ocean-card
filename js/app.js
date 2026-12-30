(function oceanCard() {
  'use strict';
  // ---- Shared data and state ----
  const $ = id => document.getElementById(id);
  const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const items = [
    ['beluga','白鯨','白鯨會唱歌！','白鯨能發出好多種聲音，還有「海中金絲雀」的綽號。你能學牠吹口哨嗎？'],
    ['penguin','企鵝','水裡的飛行高手！','看企鵝的翅膀！牠用短短的翅膀划水，就像在海裡飛一樣。'],
    ['turtle','綠蠵龜','海底的蔬菜大餐！','綠蠵龜長大後，最常吃海草和海藻。猜猜看，牠今天吃了哪一種？'],
    ['clownfish','小丑魚','躲進海葵的家！','小丑魚身上有一層特別的黏液，能躲進海葵的觸手裡，避開追牠的大魚。'],
    ['ray','魟魚','會游泳的風箏！','魟魚身體兩旁像翅膀的地方叫胸鰭。仔細看，牠怎麼揮動胸鰭往前游？'],
    ['jellyfish','水母','小雨傘出發囉！','水母會把傘狀的身體一張一縮，推水前進。你能用手模仿牠嗎？']
  ].map(([id,name,message,fact]) => ({ id,name,message,fact,src:`assets/items/${id}.webp` }));
  const total = items.length;
  const CARD_KEY = 'ocean-stars.v1';
  const SOUND_KEY = 'ocean-sound';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const createBlankCard = () => ({stamps:new Set(), redeemed:0});
  let saved = loadCard(), trial = null;
  let busy = false, sheetName = '', deckIndex = 0;
  const activeCard = () => trial || saved;
  const isFull = () => activeCard().stamps.size === total;
  const hasStamp = item => activeCard().stamps.has(item.id);

  // ---- Saved progress ----
  function loadCard() {
    try {
      const raw = JSON.parse(localStorage.getItem(CARD_KEY) || '{}') || {};
      const ids = Array.isArray(raw.stamps) ? raw.stamps : [];
      const stamps = new Set(items.filter(i => ids.includes(i.id)).map(i => i.id));
      const redeemed = stamps.size === total && Number.isSafeInteger(raw.redeemed) &&
        raw.redeemed > 0 && raw.redeemed < 8640000000000000 ? raw.redeemed : 0;
      return {stamps, redeemed};
    } catch {
      $('warning').hidden = false;
      return createBlankCard();
    }
  }
  function saveCard() {
    if (trial) return;
    try {
      localStorage.setItem(CARD_KEY,JSON.stringify({stamps:[...saved.stamps],redeemed:saved.redeemed}));
      $('warning').hidden = true;
    } catch { $('warning').hidden = false; }
  }
  function formatTime(ts) {
    const d = new Date(ts);
    const pad = n => String(n).padStart(2,'0');
    return `${d.getFullYear()}/${pad(d.getMonth()+1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  // ---- Sound ----
  let audio, sound = true;
  try { sound = localStorage.getItem(SOUND_KEY) !== 'off'; } catch {}
  function prepareAudio() {
    if (!sound) return;
    try {
      audio ??= new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume().catch(()=>{});
    } catch {}
  }
  function chime(notes) {
    if (!audio || !sound) return;
    notes.forEach((note,i) => {
      const osc = audio.createOscillator(), volume = audio.createGain();
      const start = audio.currentTime + i * .105;
      osc.frequency.setValueAtTime(note*.83,start);
      osc.frequency.exponentialRampToValueAtTime(note,start+.035);
      volume.gain.setValueAtTime(.0001,start);
      volume.gain.exponentialRampToValueAtTime(.083,start+.015);
      volume.gain.exponentialRampToValueAtTime(.0001,start+.35);
      osc.connect(volume).connect(audio.destination);
      osc.start(start);
      osc.stop(start+.4);
    });
  }
  function renderSound() {
    $('sound').setAttribute('aria-pressed',sound);
    $('sound').innerHTML = icon(sound ? 'sound':'mute');
    $('sound').title = sound ? '關閉音效' : '開啟音效';
  }
  $('sound').onclick = () => {
    sound = !sound;
    renderSound();
    prepareAudio();
    chime([587,784]);
    try { localStorage.setItem(SOUND_KEY,sound?'on':'off'); } catch {}
  };
  renderSound();

  // ---- Stamp card ----
  const bubbles = [[1,36,16],[3.5,32,28],[39,15,24],[42,11,12],[35,69,25],[38,75,13],
    [31.5,78,9],[46,89,36],[48,85,12],[95,34,29],[97,29,12],[93.6,38,8],[77,94,16]];
  $('bubbles').innerHTML = bubbles.map(([x,y,d],i) =>
    `<i style="left:${x}%;top:${y}%;width:min(${d}px,${d/8}vw);animation-delay:-${(i*3.7)%9}s"></i>`).join('');
  $('grid').innerHTML = items.map(({id,name},i) => `
    <li data-id="${id}" style="--angle:${[-9,5,-5,8,-8,7][i]}deg">
      <div class="seal"></div><span>${name}</span>
    </li>`).join('');
  const slots = [...$('grid').children];
  function guidanceText() {
    if (activeCard().redeemed) return '六位海洋明星都到齊了，謝謝你來探險！';
    if (isFull()) return trial ? '試玩集滿囉！可以模擬兌換。' : '集滿囉！請到兌換處出示這張集章卡。';
    return trial ? '試玩進度獨立，結束後回到正式集章卡。' : '掃描館內圖卡，集滿 6 枚印章換好禮！';
  }
  function actionLabel() {
    if (isFull()) return icon('gift') + (trial ? '模擬兌換' : '兌換獎勵');
    return trial ? icon('game') + '繼續試玩' : icon('scan') + '開始掃描';
  }
  function extraLabel() {
    if (trial) return icon('close') + '結束試玩';
    return isFull() ? icon('replay') + '重播慶祝' : icon('game') + '試玩體驗';
  }
  function renderHeading() {
    const count = activeCard().stamps.size;
    $('pass-name').textContent = trial ? '試玩集章卡' : '我的集章卡';
    $('score').textContent = count;
    $('score').parentNode.setAttribute('aria-label',`已收集 ${count} 枚，共 ${total} 枚`);
    $('guidance').textContent = guidanceText();
  }
  function renderSlot(slot, item) {
    const earned = hasStamp(item);
    // Leave unchanged slots alone so their images and animations do not restart.
    if (slot.dataset.earned === String(earned)) return;
    slot.dataset.earned = earned;
    slot.setAttribute('aria-label',`${item.name}，${earned?'已蓋章':'未收集'}`);
    slot.firstElementChild.innerHTML = earned ?
      `<img class="mark" alt="" src="assets/stamps/${item.id}.svg"><span class="tick">${icon('check')}</span>` :
      `<img class="animal" alt="" src="${item.src}">`;
  }
  function renderTicket() {
    const {redeemed} = activeCard();
    $('action').hidden = !!redeemed;
    $('ticket').hidden = !redeemed;
    if (!redeemed) return;
    const date = formatTime(redeemed).split(' ')[0];
    $('ticket').innerHTML = `<span>${icon('check')}</span><b>${trial?'試玩・':''}兌換完成</b><time>${date}</time>${icon('next')}`;
  }
  function renderButtons() {
    $('action').innerHTML = actionLabel();
    $('extra').innerHTML = extraLabel();
    $('deck').innerHTML = trial && isFull() ? icon('replay') + '重播慶祝' : icon('deck') + '查看圖卡';
  }
  function render() {
    renderHeading();
    items.forEach((item,i) => renderSlot(slots[i],item));
    renderTicket();
    renderButtons();
  }

  // ---- Sheet dialog ----
  const sheet = $('sheet');
  const page = $('page');
  const button = (act, label, cls='primary') => `<button class="${cls}" data-act="${act}">${label}</button>`;
  const art = (id,cls='portrait') => `<img class="${cls}" src="assets/items/${id}.webp" alt="">`;
  function openSheet(name, content) {
    sheetName = name;
    sheet.dataset.page = name;
    page.innerHTML = content;
    if (!sheet.open) sheet.showModal();
    sheet.scrollTop = 0;
    $('close').focus({preventScroll:true});
  }
  function closeSheet() {
    if (sheet.open) sheet.close();
    sheetName = '';
    $('confetti').replaceChildren();
  }
  $('close').onclick = closeSheet;
  sheet.addEventListener('cancel', e => { e.preventDefault(); closeSheet(); });
  sheet.addEventListener('click', e => {
    if (e.target !== sheet) return;
    const bounds = sheet.getBoundingClientRect();
    const inside = e.clientX >= bounds.left && e.clientX <= bounds.right &&
      e.clientY >= bounds.top && e.clientY <= bounds.bottom;
    if (!inside) closeSheet();
  });

  // ---- Sheet pages ----
  function showHelp() {
    openSheet('help',`<h2 id="sheet-title">玩法說明</h2>
      <ol class="steps">
        <li><b>找找海洋明星</b><p>在館內找動物圖卡。按「開始掃描」，一次對準一張，也可以從相簿選照片。</p></li>
        <li><b>把小動物收回來</b><p>滑過或點按每隻小動物，全部收完才會蓋章。用鍵盤也可以按空白鍵或 Enter。</p></li>
        <li><b>集滿就能兌換</b><p>六種動物各收集一次。集滿後到兌換處，交給工作人員確認兌換。</p></li>
      </ol>
      <p class="note">進度存在這台裝置的瀏覽器。試玩不影響正式進度，照片只在裝置上辨識。</p>
      ${button('dismiss','知道了')}
      ${trial ? button('leave','結束試玩','sub') : saved.stamps.size ? button('reset','重新集章','sub reset') : ''}`);
  }
  function showDeck(i = 0) {
    deckIndex = (i+total)%total;
    const {id,name,fact} = items[deckIndex];
    const current = sheetName === 'deck' ? document.activeElement.dataset.act : null;
    openSheet('deck',`<h2 id="sheet-title">海洋明星圖卡</h2>
      <p class="subtitle">用另一台裝置掃描下方圖案</p>
      <div class="display-card">${art(id,'target')}</div>
      <div class="pager">
        <button class="round prev" aria-label="上一張" data-act="prev">${icon('next')}</button>
        <div aria-live="polite"><h3>${name}</h3><span>${deckIndex+1} / ${total}</span></div>
        <button class="round" aria-label="下一張" data-act="next">${icon('next')}</button>
      </div>
      <p class="note">${fact}</p>`);
    if (current) page.querySelector(`[data-act="${current}"]`)?.focus({preventScroll:true});
  }
  sheet.addEventListener('keydown', e => {
    if (sheetName !== 'deck' || !['ArrowRight','ArrowLeft'].includes(e.key)) return;
    e.preventDefault();
    showDeck(deckIndex + (e.key==='ArrowRight'?1:-1));
  });
  let touchStart;
  sheet.addEventListener('touchstart',e => {touchStart = e.touches[0];},{passive:true});
  sheet.addEventListener('touchend',e => {
    if (!touchStart || sheetName !== 'deck') return;
    const touchEnd = e.changedTouches[0];
    const dx = touchEnd.clientX-touchStart.clientX, dy = touchEnd.clientY-touchStart.clientY;
    if (Math.abs(dx)>55 && Math.abs(dx)>Math.abs(dy)*1.5) showDeck(deckIndex + (dx<0?1:-1));
    touchStart = null;
  },{passive:true});
  function showReset() {
    openSheet('reset',`<h2 id="sheet-title">要重新集章嗎？</h2>
      <p class="copy">這會清除這台裝置上的所有印章${saved.redeemed?'和兌換完成票':''}，清除後無法復原。</p>
      ${button('dismiss','保留紀錄')}${button('clear','確認清除','sub reset')}`);
  }
  function showRedeem() {
    if (!isFull() || activeCard().redeemed) return;
    openSheet('redeem',`<div class="reward-icon">${icon("gift")}</div>
      <h2 id="sheet-title">${trial?'模擬兌換':'確認兌換獎勵？'}</h2>
      <p class="copy">${trial?'這是試玩示範，不能領取實際獎勵。':'請讓兌換處的工作人員確認後再按下方按鈕。確認後，這張集章卡就會標記為已兌換。'}</p>
      ${button('confirm',icon('gift')+(trial?'確認模擬兌換':'確認兌換'))}${button('dismiss','稍後再說','sub')}`);
  }
  function showReceipt() {
    if (!activeCard().redeemed) return;
    openSheet('receipt',`<div class="proof">${icon('check')}</div>
      <h2 id="sheet-title">${trial?'試玩・':''}兌換完成</h2>
      <p class="copy">${trial?'試玩票僅供示範，不能領取獎勵。':'海洋明星集章趣・已兌換一次'}</p>
      <div class="receipt"><b>6 / 6 枚印章</b><time>${formatTime(activeCard().redeemed)}</time></div>
      ${button('dismiss','回集章卡')}`);
  }
  function dropConfetti() {
    if (reduced.matches) return;
    sheet.append($('confetti'));
    $('confetti').replaceChildren();
    const colors = ['#ffd436','#10d4e5','#fe93ce','#5b94ff','#ff884c'];
    for (let i=0; i<48; i++) {
      const bit = document.createElement('i');
      bit.style.cssText = `left:${Math.random()*100}%;background:${colors[i%colors.length]};border-radius:${i%3?'2px':'100%'}`;
      $('confetti').append(bit);
      const drop = bit.animate([{transform:'translateY(-12px) rotate(0)'},{opacity:1,offset:.6},
        {opacity:0,transform:`translate(${Math.random()*110-55}px,60vh) rotate(${360+Math.random()*340}deg)`}],
        {duration:1300+Math.random()*1200,delay:Math.random()*510,easing:'ease-out',fill:'both'});
      drop.onfinish = () => bit.remove();
    }
  }
  function showCelebration(item) {
    const detail = item ? `<p class="note"><strong>最後一枚是${item.name}章！</strong>${item.fact}</p>` :
      '<p class="copy">你找到了六位海洋明星，成為海洋小達人！</p>';
    openSheet('celebration',`<div class="leap">${art('beluga','mascot')}</div>
      <h2 id="sheet-title">${trial?'試玩':''}集滿六枚印章啦！</h2>${detail}
      ${activeCard().redeemed?button('dismiss','回集章卡'):button('redeem',icon('gift')+(trial?'模擬兌換':'兌換獎勵'))+button('dismiss','回集章卡','sub')}`);
    chime([523,659,784,1047,784,1047]);
    dropConfetti();
  }
  function showResult(item) {
    openSheet('result',`${art(item.id)}<div class="won">${icon('check')}${trial?'試玩・':''}獲得${item.name}章</div>
      <h2 id="sheet-title">${item.message}</h2><p class="copy">${item.fact}</p>
      ${button('again',trial?'繼續試玩':'繼續掃描')}${button('dismiss','回集章卡','sub')}`);
  }

  // ---- Stamping ----
  const animate = (node, frames, duration, easing) => node.animate(frames,{
    duration:reduced.matches?65:duration,easing,fill:'forwards'
  }).finished.catch(()=>{});
  const pressed = {transform:'translate(-50%,-85%)',opacity:1};
  const lifted = {transform:'translate(-50%,-159%) rotate(12deg) scale(1.2)',opacity:0};
  function createStamper() {
    const stamper = new Image();
    stamper.id = 'stamper';
    stamper.src = 'assets/art/stamper.svg';
    stamper.alt = '';
    return stamper;
  }
  function pressStamper(stamper) {
    const frames = reduced.matches ? [{opacity:0},{opacity:1}] : [
      lifted,{transform:'translate(-50%,-132%) rotate(-6deg) scale(1.12)',opacity:1,offset:.52},pressed
    ];
    return animate(stamper,frames,765,'cubic-bezier(.4,0,.7,.5)');
  }
  function liftStamper(stamper) {
    const frames = reduced.matches ? [{opacity:1},{opacity:0}] : [pressed,{...pressed,offset:.2},lifted];
    return animate(stamper,frames,570,'ease-in');
  }
  function setStamping(active) {
    busy = active;
    $('home').inert = active;
    $('home').classList.toggle('stamping',active);
  }
  // No other step awards a point. The downstroke and release are separate animations.
  async function stampCard(item) {
    if (busy || hasStamp(item)) return;
    setStamping(true);
    const slot = slots[items.indexOf(item)];
    const seal = slot.firstElementChild;
    const stamper = createStamper();
    seal.append(stamper);
    slot.scrollIntoView({block:'nearest',behavior:'instant'});
    await pressStamper(stamper);
    // Another tab may have saved this stamp during the downstroke.
    if (!hasStamp(item)) {
      activeCard().stamps.add(item.id);
      saveCard();
      render();
      seal.append(stamper); // render() replaced the contents of the seal.
      slot.classList.add('contact');
      chime([262,523]);
    }
    await liftStamper(stamper);
    stamper.remove();
    await new Promise(resolve=>setTimeout(resolve,reduced.matches?40:190));
    slot.classList.remove('contact');
    setStamping(false);
    if (!hasStamp(item)) return;
    if (isFull()) showCelebration(item);
    else showResult(item);
  }

  // ---- Rounds and trial mode ----
  function startTrial() {
    if (busy) return;
    trial ??= createBlankCard();
    render();
    scanner.open(items.findIndex(item => !hasStamp(item)));
  }
  function exitTrial() {
    trial = null;
    closeSheet();
    render();
  }
  const scanner = window.makeScanner({
    items, has:hasStamp, count:()=>activeCard().stamps.size, onStamp:stampCard, onDemo:startTrial, chime
  });
  function nextRound() {
    prepareAudio();
    closeSheet();
    if (busy || isFull()) return;
    if (trial) startTrial();
    else scanner.open();
  }

  // ---- Events ----
  $('help').onclick = showHelp;
  $('deck').onclick = () => trial && isFull() ? showCelebration() : showDeck();
  $('action').onclick = () => isFull() ? showRedeem() : nextRound();
  $('ticket').onclick = showReceipt;
  $('extra').onclick = () => {
    prepareAudio();
    if (trial) exitTrial();
    else if (isFull()) showCelebration();
    else startTrial();
  };
  const actions = {
    dismiss:closeSheet, reset:showReset, redeem:showRedeem, again:nextRound, leave:exitTrial,
    next:()=>showDeck(deckIndex+1),prev:()=>showDeck(deckIndex-1),
    clear() {
      if (sheetName !== 'reset' || trial) return;
      saved = createBlankCard();
      saveCard();
      closeSheet();
      render();
    },
    confirm() {
      if (sheetName !== 'redeem' || !isFull() || activeCard().redeemed) return;
      activeCard().redeemed = Date.now();
      saveCard();
      closeSheet();
      render();
      chime([587,740,880,1175]);
      $('ticket').scrollIntoView({block:'nearest'});
      $('ticket').focus({preventScroll:true});
    }
  };
  page.addEventListener('click',e=>actions[e.target.closest('button')?.dataset.act]?.());
  window.addEventListener('storage',e=>{
    if (e.key!==CARD_KEY && e.key!==null) return;
    saved = loadCard();
    if (!trial) {
      if (sheet.open) closeSheet();
      if (isFull()) scanner.close();
      render();
    }
  });
  render();
})();
