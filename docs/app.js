'use strict';
const $ = id => document.getElementById(id);
const names = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const white = [0,2,4,5,7,9,11];
const syllables = ['Do','Re','Mi','Fa','Sol','La','Si'];
const nameOf = n => names[n%12] + (Math.floor(n/12)-1);
const hzLabel = n => frequency(n).toFixed(1) + ' Hz';
let target = 60, training = false, audio, oscillator, stream, source, analyser;
let active = false, epoch = 0, frameId, quietUntil = 0, history = [], finished = false;
let lastSample = 0, hold = 0, errors = [], recent = [];
let mode = 'free';

function drawDial() {
  const marks = [];
  for (let i = -25; i <= 25; i++) {
    const angle = i * 2.6, major = i % 5 === 0;
    const color = Math.abs(i) <= 7 ? '#ceff7a' : major ? '#fff' : '#ffffff80';
    marks.push(`<path d="M170 41v${major ? 16 : 8}" stroke="${color}" stroke-width="${major ? 2.4 : 1.4}" transform="rotate(${angle} 170 187)"/>`);
  }
  for (let i of [-50,-30,0,30,50]) {
    const a = i * 1.3 * Math.PI / 180;
    marks.push(`<text x="${170 + 167*Math.sin(a)}" y="${191 - 167*Math.cos(a)}">${i>0?'+':''}${i}</text>`);
  }
  $('marks').innerHTML = marks.join('');
}
function point(cents) {
  $('pointer').style.transform = `rotate(${Math.min(50,Math.max(-50,cents))*1.3}deg)`;
}
function keyboard() {
  const base = target - target%12;
  $('keys').replaceChildren();
  for (let i=0; i<12; i++) {
    const key = document.createElement('button');
    const index = white.indexOf(i);
    if (index === -1) {
      key.className = 'sharp';
      key.style.left = (white.filter(n=>n<i).length*100/7 - 4.3) + '%';
      key.textContent = names[i];
    } else key.innerHTML = `${names[i]}<small>${syllables[index]}</small>`;
    key.setAttribute('aria-label', nameOf(base+i));
    key.setAttribute('aria-pressed', base+i === target);
    key.onclick = () => selectNote(base+i);
    $('keys').append(key);
  }
  $('octave').textContent = `第 ${base/12-1} 组`;
  $('down').disabled = base <= 36;
  $('up').disabled = base >= 72 || (mode==='drill' && target+12>76);
  if (mode==='drill') Array.from($('keys').children).forEach((key,i)=>key.disabled=base+i>76);
  $('listenText').textContent = '试听 ' + nameOf(target);
}
function message(text, good=false) {
  $('hint').textContent = text;
  $('hint').classList.toggle('good',good);
}
function reference() {
  point(0);
  $('note').textContent = nameOf(target);
  $('details').textContent = (training ? '目标音' : '参考音') + ' · ' + hzLabel(target);
}
function idle() {
  reference();
  message(training ? '先听示范，再跟唱 1.5 秒' : '开启麦克风，试着唱一个长音');
  $('goText').textContent = training ? '听音并跟唱' : '开启麦克风';
  $('status').textContent = '麦克风未开启';
  $('error').hidden = true;
  $('chart').hidden = true;
  $('report').hidden = true;
  studioIdle();
  finished = false;
}
function setMode(next) {
  if (next === mode) return;
  stop();
  mode = next;
  training = mode==='practice';
  if (mode==='drill' && target>76) target-=12;
  keyboard();
  for (const b of document.querySelectorAll('nav button')) b.setAttribute('aria-pressed',b.id===mode);
  $('refTitle').textContent = training ? '目标音' : mode==='drill'?'最低音':'参考音';
  $('next').hidden = !training;
  $('tip').textContent = training ? '点琴键选音，或随机换题。' : mode==='drill'?'点琴键选最低音。先听示范，再跟着绿色音块唱。':'点琴键试听。测音时，指针显示与最近音名的偏差。';
  idle();
}
async function ensureAudio() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) throw Error('当前浏览器不支持音频处理，请使用新版 Chrome。');
  if (!audio) audio = new Context();
  await audio.resume();
}
function silence() {
  silenceDrill();
  $('clip').pause();
  if (oscillator) {
    oscillator.stop();
    oscillator.disconnect();
    oscillator = null;
  }
}
function tone(n=target) {
  silence();
  oscillator = audio.createOscillator();
  oscillator.type = 'triangle';
  oscillator.frequency.value = frequency(n);
  const g = audio.createGain(), t = audio.currentTime;
  g.gain.setValueAtTime(0,t);
  g.gain.linearRampToValueAtTime(.22,t+.025);
  g.gain.exponentialRampToValueAtTime(.08,t+.75);
  g.gain.linearRampToValueAtTime(0,t+.94);
  oscillator.connect(g).connect(audio.destination);
  oscillator.start(t);
  oscillator.stop(t+.96);
  quietUntil = performance.now()+1360;
  if (active) { reference(); message('正在播放示范音，请稍候…'); resetHold(); }
}
async function selectNote(n) {
  if (active && mode!=='free') stop();
  target = n;
  keyboard();
  if (!active) idle();
  const token = epoch;
  try { await ensureAudio(); if (token === epoch) tone(); }
  catch(e) { showError(e); }
}
function resetHold() {
  recent = []; lastSample = hold = 0; errors = [];
  $('fill').style.width = '0%';
}
function showError(e) {
  const msgs = {
    NotAllowedError:'麦克风权限被拒绝。请在浏览器的网站设置和安卓应用权限中允许麦克风，再重试。',
    NotFoundError:'没有找到麦克风，请检查输入设备。',
    NotReadableError:'麦克风可能被占用，请关闭通话或录音应用，再重试。',
    AbortError:'录音中断，请重新开启麦克风。'
  };
  $('error').hidden = false;
  $('error').textContent = msgs[e.name] || e.message || '无法启动麦克风，请使用新版 Chrome。';
}
function stop(result) {
  finishSession(result);
  epoch++; active = false;
  cancelAnimationFrame(frameId);
  silence(); quietUntil = 0;
  source?.disconnect(); analyser?.disconnect();
  stream?.getTracks().forEach(t=>t.stop());
  stream = source = analyser = null;
  $('lamp').classList.remove('on');
  $('progress').hidden = true;
  $('go').classList.remove('active');
  $('goIcon').setAttribute('href','#mic');
  $('goText').textContent = training ? '听音并跟唱' : '开启麦克风';
  $('status').textContent = '麦克风已关闭';
}
async function start() {
  if (mode==='blind') return askBlind();
  if (active) {
    if (mode==='range' && stream) endRange();
    else {stop();idle();}
    return;
  }
  const token = ++epoch;
  idle(); silence(); resetHold(); history = [];
  active = true;
  $('status').textContent = '等待麦克风授权';
  $('goText').textContent = '取消';
  $('goIcon').setAttribute('href','#stop');
  $('go').classList.add('active');
  try {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw Error('请用 Chrome 打开 HTTPS 网站或本机 localhost 页面，才能使用麦克风。');
    await ensureAudio();
    if (epoch !== token) return;
    const input = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false});
    if (epoch !== token || document.hidden) {
      input.getTracks().forEach(t=>t.stop());
      if (epoch === token) {stop();idle();}
      return;
    }
    stream = input;
    stream.getAudioTracks()[0].onended = () => {
      if (epoch === token) {stop();idle();showError({name:'AbortError'});}
    };
    source = audio.createMediaStreamSource(stream);
    analyser = audio.createAnalyser();
    analyser.fftSize = 2 ** Math.ceil(Math.log2(audio.sampleRate*.075));
    source.connect(analyser);
    const buffer = new Float32Array(analyser.fftSize);
    const detect = createDetector(audio.sampleRate,buffer.length);
    $('lamp').classList.add('on');
    $('status').textContent = training ? '目标音 · '+nameOf(target) : '正在测音';
    $('goText').textContent = training ? '结束练习' : '停止测音';
    $('progress').hidden = !training;
    $('chart').hidden = mode==='drill';
    beginSession();
    if (training) tone();
    let prev = -Infinity;
    function tick(now) {
      if (epoch !== token) return;
      if (now-prev >= 38) {
        prev = now;
        if (mode==='drill') {
          analyser.getFloatTimeDomainData(buffer);
          drillFrame(now,now>=drill.start ? detect(buffer) : null);
        } else if (now >= quietUntil) {
          analyser.getFloatTimeDomainData(buffer);
          const hz=detect(buffer);
          sample(hz,now);
          if (mode==='range') rangeFrame(now,hz);
        }
        if (mode!=='drill') plot(now);
      }
      if (epoch === token) frameId = requestAnimationFrame(tick);
    }
    frameId = requestAnimationFrame(tick);
  } catch(e) {
    if (token === epoch) { stop(); idle(); showError(e); }
  }
}
function sample(hz,now) {
  if (!hz) {
    if (!lastSample || now-lastSample>200) {
      resetHold(); point(0);
      $('note').textContent = '–';
      $('details').textContent = training ? '目标音 · '+nameOf(target) : '等待声音';
      message(training ? '现在请跟唱，保持 1.5 秒' : '请靠近麦克风，轻唱一个长音');
    }
    return;
  }
  if (now-lastSample > 200) resetHold();
  recent.push(midi(hz));
  if (recent.length > 3) recent.shift();
  const n = [...recent].sort((a,b)=>a-b)[Math.floor(recent.length/2)];
  const nearest = Math.round(n);
  const cents = (n - (training ? target : nearest)) * 100;
  const rounded = Math.round(cents);
  history.push({n,time:now});
  point(cents);
  $('note').textContent = nameOf(nearest);
  $('details').textContent = `${hzLabel(n)} · ${rounded>0?'+':''}${rounded} 音分`;
  const ok = Math.abs(rounded)<=15;
  message(ok ? '音准很好，保持住' : cents<0 ? '偏低，往上唱一点 ↑' : '偏高，往下唱一点 ↓',ok);
  if (training) {
    if (lastSample) hold += Math.min(85, now-lastSample);
    errors.push(cents);
    $('fill').style.width = Math.min(100,hold/15)+'%';
    if (hold>=1500) {
      const result = grade(errors);
      stop({score:result.score,label:`${nameOf(target)} · ${result.score} 分`}); finished = true;
      $('status').textContent = `目标 ${nameOf(target)} · 测音已结束`;
      $('note').textContent = result.score+' 分';
      $('details').textContent = `平均偏差 ${result.mean} 音分`;
      const bias = errors.reduce((a,b)=>a+b,0)/errors.length;
      message(result.mean<=15 ? '很准！可以换一题了' : Math.abs(bias)<10 ? '音高有些不稳，试着保持长音' : bias<0 ? '整体偏低，再唱高一些' : '整体偏高，再唱低一些',result.mean<=15);
      $('goText').textContent = '再练一次';
    }
  }
  lastSample = now;
}
function plot(now) {
  while (history.length && history[0].time < now-6000) history.shift();
  const c = $('trace'), ctx = c.getContext('2d');
  const w = c.clientWidth, h = c.clientHeight, ratio = Math.min(devicePixelRatio,2);
  if (c.width!==Math.round(w*ratio) || c.height!==Math.round(h*ratio)) {
    c.width = Math.round(w*ratio); c.height = Math.round(h*ratio);
  }
  ctx.setTransform(ratio,0,0,ratio,0,0); ctx.clearRect(0,0,w,h);
  const center = training || !history.length ? target : Math.round(history.at(-1).n);
  const extent = Math.max(2,...history.map(p=>Math.abs(p.n-center)));
  const step = Math.max(1,Math.ceil((extent-.3)/2));
  const unit = (h-28)/(4*step), y = n=>h/2-(n-center)*unit;
  $('chartInfo').textContent = training ? `目标 ${nameOf(target)} · 6 秒` : '最近 6 秒';
  ctx.fillStyle='#e1f8ed'; ctx.fillRect(36,h/2-.15*unit,w-40,.3*unit);
  ctx.textBaseline='middle'; ctx.font='12px system-ui';
  for (let i=-2; i<=2; i++) {
    const n=center+i*step, pos=y(n);
    ctx.fillStyle = i ? '#65738f' : '#057854';ctx.fillText(nameOf(n),0,pos);
    ctx.fillStyle = i ? '#e7ecf6' : '#6bc09b';ctx.fillRect(36,pos,w-40,1);
  }
  ctx.strokeStyle='#2d55f4';ctx.lineWidth=2.6;ctx.lineJoin='round';ctx.lineCap='round';ctx.beginPath();
  let prev = 0;
  for (const p of history) {
    const x = w-5-(now-p.time)/6000*(w-41);
    if (!prev || p.time-prev>130) ctx.moveTo(x,y(p.n)); else ctx.lineTo(x,y(p.n));
    prev = p.time;
  }
  ctx.stroke();
}
$('go').onclick = start;
for (const button of document.querySelectorAll('nav button')) button.onclick=()=>setMode(button.id);
$('down').onclick = ()=>selectNote(target-12);
$('up').onclick = ()=>selectNote(target+12);
$('listen').onclick = ()=>selectNote(target);
$('next').onclick = ()=>{
  const choices=white.filter(v=>v!==target%12);
  selectNote(target-target%12+choices[Math.floor(Math.random()*choices.length)]);
};
$('help').onclick = ()=>openPanel('guide');
function background() {
  if (active || mode==='blind') {stop();idle();} else {epoch++;silence();}
  if (audio?.state==='running') audio.suspend().catch(()=>{});
}
document.addEventListener('visibilitychange',()=>{if(document.hidden) background();});
window.addEventListener('pagehide',background);
window.addEventListener('resize',()=>{
  if(mode==='drill' && !active) drawTrack(finished?drill.notes.length:0);
  else if(finished && history.length) plot(history.at(-1).time);
});
drawDial(); keyboard(); initStudio(); idle();
if ('serviceWorker' in navigator && location.protocol !== 'file:' && location.hostname!=='appassets.androidplatform.net') {
  navigator.serviceWorker.register('./sw.js').catch(e=>console.warn('离线缓存未开启',e));
}
