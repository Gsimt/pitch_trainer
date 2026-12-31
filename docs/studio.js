'use strict';
let limits, quizNote=null, quizAt=null, drill, session=null;
const voices = new Set();
function silenceDrill(){for(const osc of voices){osc.stop();osc.disconnect();} voices.clear();}

function studioIdle(){
  const ear=mode==='blind', lane=mode==='drill';
  $('meter').dataset.mode=mode;
  $('quiz').hidden=!ear; $('tools').hidden=ear;
  $('piano').hidden=ear || mode==='range';
  $('settings').hidden=$('track').hidden=!lane;
  $('dial').hidden=lane;
  if(ear){
    quizNote=quizAt=null;
    $('status').textContent='盲听 · 无需麦克风'; $('note').textContent='?';
    $('details').textContent='Do  ·  Re  ·  Mi  ·  Fa  ·  Sol  ·  La  ·  Si';
    message('听一个音，再选出它的唱名');
    $('goIcon').setAttribute('href','#play'); $('goText').textContent='播放题目';
    $('repeat').disabled=true; renderAnswers();
  }else if(mode==='range'){
    $('note').textContent='–'; $('details').textContent='最低音   /   最高音';
    message('从舒适音开始，每个音唱稳半秒'); $('goText').textContent='开始测音域';
  }else if(lane){
    const steps=[0,2,4,5,7];
    if($('pattern').value==='down') steps.reverse();
    if($('pattern').value==='both') steps.push(5,4,2,0);
    drill={notes:steps.map(v=>v+target), beat:Number($('speed').value), line:[], bins:steps.map(()=>[]), start:Infinity};
    drawTrack(0); message('先听示范，倒数后跟唱'); $('goText').textContent='开始音阶练习';
  }
}

function renderAnswers(){
  $('answers').replaceChildren();
  white.forEach((v,i)=>{
    const key=document.createElement('button');
    key.innerHTML=`${syllables[i]}<small>${names[v]}</small>`;
    key.disabled=quizAt===null;
    key.onclick=()=>{
      if(quizAt===null) return;
      const correct=60+v===quizNote, answer=white.indexOf(quizNote-60);
      const elapsed=Math.min(30000,performance.now()-quizAt);
      quizAt=null;finished=true;
      for(const item of $('answers').children) item.disabled=true;
      if(!correct) key.classList.add('wrong');
      $('answers').children[answer].classList.add('right');
      $('note').textContent=syllables[answer]; $('details').textContent=nameOf(quizNote)+' · '+hzLabel(quizNote);
      message(correct?'答对了！':'你选了 '+syllables[i]+'，再听一遍试试',correct);
      saveEntry('blind',elapsed,{label:nameOf(quizNote)+(correct?' · 正确':' · 错误'),score:correct?100:0});
    };
    $('answers').append(key);
  });
}
async function askBlind(replay=false){
  const token=++epoch;
  try {
    await ensureAudio(); if(epoch!==token || document.hidden) return;
    if(!replay){
      idle(); quizNote=60+white[Math.floor(Math.random()*white.length)]; quizAt=performance.now();
      renderAnswers(); $('repeat').disabled=false; $('goText').textContent='下一题';
      message('请选择下方的唱名');
    }
    if(quizNote!==null) tone(quizNote);
  } catch(e){showError(e);}
}

function rangeFrame(now,hz){
  const n=hz?midi(hz):null;
  if(n===null || now-limits.last>140 || Math.abs(n-limits.anchor)>.42){
    limits.since=now; limits.anchor=n;
  }
  limits.last=now;
  if(n!==null && limits.anchor!==null && now-limits.since>=500){
    const note=Math.round((n+limits.anchor)/2);
    limits.low=Math.min(limits.low,note); limits.high=Math.max(limits.high,note);
  }
  const valid=Number.isFinite(limits.low);
  message(valid?`最低 ${nameOf(limits.low)}　·　最高 ${nameOf(limits.high)}`:'每个音保持半秒，别勉强高音',valid);
}
function endRange(){
  if(!Number.isFinite(limits.low)){
    stop();idle();message('未检测到稳定长音，请重试');return;
  }
  const {low,high}=limits, label=`${nameOf(low)} – ${nameOf(high)}`;
  stop({label});finished=true;point(0);
  $('note').textContent=label; $('details').textContent=`本次跨度 ${high-low} 个半音`;
  message(low===high?'只检测到一个稳定音':'这是本次稳定音域，不代表极限');
  $('goText').textContent='重新测试';
}

function startDrill(){
  const {notes,beat}=drill;
  const lead=audio.currentTime+.1;
  notes.forEach((n,i)=>{
    const osc=audio.createOscillator(), gain=audio.createGain();
    const t=lead+i*beat/1000;
    osc.frequency.value=frequency(n); osc.type='triangle';
    gain.gain.setValueAtTime(0,t); gain.gain.linearRampToValueAtTime(.18,t+.03);
    gain.gain.exponentialRampToValueAtTime(.002,t+.88*beat/1000);
    osc.connect(gain).connect(audio.destination); osc.start(t);osc.stop(t+.92*beat/1000);
    voices.add(osc); osc.onended=()=>voices.delete(osc);
  });
  drill.demo=performance.now()+100;
  drill.start=drill.demo+notes.length*beat+2000;
  $('status').textContent='音阶示范'; $('goText').textContent='结束练习';
}
function drawTrack(pos){
  const c=$('track'), g=c.getContext('2d'), w=c.clientWidth,h=c.clientHeight;
  const ratio=Math.min(2,devicePixelRatio);
  if(c.width!==Math.round(w*ratio)||c.height!==Math.round(h*ratio)) {c.width=Math.round(w*ratio);c.height=Math.round(h*ratio);}
  g.setTransform(ratio,0,0,ratio,0,0);g.clearRect(0,0,w,h);
  const cursor=36+(w-36)*.29, unit=(w-42)/4.7;
  const y=n=>h-17-(n-target)*(h-34)/7, x=i=>cursor+(i-pos)*unit;
  g.font='600 12px system-ui';g.textBaseline='middle';
  for(const n of [0,2,4,5,7].map(i=>target+i)){
    g.fillStyle='#e4ecff';g.fillText(nameOf(n),0,y(n));g.fillStyle='#ffffff40';g.fillRect(35,y(n),w-35,1);
  }
  g.save();g.beginPath();g.rect(35,0,w-35,h);g.clip();
  drill.notes.forEach((n,i)=>{
    g.fillStyle='#c9fa73';g.beginPath();
    if(g.roundRect)g.roundRect(x(i),y(n)-8,unit-3,16,6);
    else g.rect(x(i),y(n)-8,unit-3,16);
    g.fill();
    g.fillStyle='#1b354e';g.textAlign='center';g.fillText(nameOf(n),x(i)+unit/2-1,y(n));
  });
  g.fillStyle='#fff';g.fillRect(cursor-1,3,2,h-6);
  g.strokeStyle='#fff';g.lineWidth=3;g.lineJoin='round';g.beginPath();let prev=-1;
  for(const p of drill.line){
    const py=Math.min(h-2,Math.max(2,y(p.n)));
    if(p.pos-prev>.16)g.moveTo(x(p.pos),py);else g.lineTo(x(p.pos),py);
    prev=p.pos;
  }
  g.stroke();g.restore();
}
function drillFrame(now,hz){
  const {notes,beat,start,demo,bins}=drill;
  const pos=(now-start)/beat, i=Math.floor(pos);
  if(now<start-2000){
    drawTrack(Math.max(0,(now-demo)/beat)); message('正在示范，先听不用唱');return;
  }
  if(pos<0){drawTrack(pos);message(`准备跟唱 · ${Math.ceil(-pos*beat/1000)}`);return;}
  drawTrack(pos);
  if(i>=notes.length){
    const scores=bins.map(group=>group.length>=Math.ceil(beat/160)?grade(group).score:0);
    const total=Math.round(scores.reduce((a,b)=>a+b,0)/scores.length);
    stop({label:`${$('pattern').selectedOptions[0].text} · ${total} 分`,score:total});finished=true;
    $('report').hidden=false;$('resultTitle').textContent='逐音得分';
    $('breakdown').textContent=scores.map((s,j)=>`${nameOf(notes[j])}：${s} 分`).join('　');
    message(`本轮 ${total} 分 · 漏唱按 0 分计`,total>=85);$('goText').textContent='再练一次';return;
  }
  $('status').textContent=`跟唱 ${i+1} / ${notes.length}`;
  const expected=notes[i];
  if(!hz){message(`请唱 ${nameOf(expected)}`);return;}
  const n=midi(hz), cents=Math.round((n-expected)*100);
  if(pos-i>=.2 && pos-i<.9)bins[i].push(cents);
  drill.line.push({pos,n});
  message(`${nameOf(expected)} · ${Math.abs(cents)<=15?'很准':cents>0?'偏高':'偏低'} ${cents>0?'+':''}${cents} 音分`,Math.abs(cents)<=15);
}

// Only numerical results and short labels go into local storage. Never store a blob URL.
const exerciseNames={free:'长音测音',practice:'听音模唱',drill:'音阶跟唱',blind:'盲听辨音',range:'音域测试'};
const planMinutes={free:3,practice:5,drill:5,blind:2};
const storeKey='pitchlab:v2:'+location.pathname.replace(/index\.html$/,'');
let entries=[], eraseUntil=0, eraseTimer;
const dateKey=t=>new Date(t).toDateString();
const duration=ms=>`${Math.floor(ms/60000)}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}`;
function persist(){
  try{localStorage.setItem(storeKey,JSON.stringify(entries));}
  catch{$('storage').hidden=false;}
}
function saveEntry(kind,ms,result={}){
  entries.unshift({kind,ms:Math.max(0,Math.round(ms)),at:Date.now(),...result});
  entries=entries.slice(0,1000);persist();updateDay();
}
function updateDay(){
  const today=dateKey(Date.now()), tally={};
  for(const kind of Object.keys(planMinutes))tally[kind]=0;
  for(const item of entries) if(item.kind in tally && dateKey(item.at)===today)tally[item.kind]+=item.ms;
  if(session && mode in tally)tally[mode]+=performance.now()-session.at;
  let total=0;
  for(const kind of Object.keys(tally)) total+=Math.min(planMinutes[kind]*60000,tally[kind]);
  $('time').textContent=duration(total);$('dailyBar').style.width=total/9000+'%';
  return {tally,total};
}
function renderJournal(){
  const {tally,total}=updateDay();
  const scores=entries.filter(r=>dateKey(r.at)===dateKey(Date.now()) && r.score!=null && r.kind!=='blind');
  const avg=scores.length?Math.round(scores.reduce((a,b)=>a+b.score,0)/scores.length)+' 分':'暂无';
  $('summary').textContent=`${total>=900000?'已完成':'已练 '+duration(total)} · 今日模唱与音阶均分 ${avg}`;
  $('plan').replaceChildren();
  for(const [kind,min] of Object.entries(planMinutes)){
    const ms=Math.min(min*60000,tally[kind]), b=document.createElement('button');
    b.innerHTML=`<b>${exerciseNames[kind]}</b><span class="bar"><i style="width:${ms/(min*600)}%"></i></span><span>${duration(ms)} / ${min}:00 ›</span>`;
    b.onclick=()=>{$('journal').close();setMode(kind);};
    $('plan').append(b);
  }
  $('erase').disabled=!entries.length;$('erase').textContent='清空记录';eraseUntil=0;
  $('log').replaceChildren();
  if(!entries.length)$('log').textContent='完成练习后，结果会显示在这里。';
  for(const item of entries){
    const row=document.createElement('div'), top=document.createElement('div'), title=document.createElement('b'), stamp=document.createElement('span');
    top.className='split';stamp.className='sub';title.textContent=exerciseNames[item.kind];
    stamp.textContent=new Date(item.at).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
    top.append(title,stamp);row.append(top,`${item.label||'已练习'} · ${duration(item.ms)}`);$('log').append(row);
  }
  $('log').scrollTop=0;
}
function openPanel(id){
  if(active || (mode==='blind' && !finished)){stop();idle();}else{epoch++;silence();}
  if(id==='journal')renderJournal();
  $(id).showModal();
}
function beginSession(){
  session={at:performance.now()};
  $('record').disabled=true;$('take').hidden=true;
  if($('record').checked)startCapture();
  if(mode==='range'){
    limits={low:Infinity,high:-Infinity,since:0,last:0,anchor:null};
    $('status').textContent='测量音域';$('goText').textContent='结束并查看音域';
  }else if(mode==='drill')startDrill();
}
function finishSession(result){
  endCapture();
  $('record').checked=false;$('record').disabled=!window.MediaRecorder;
  if(!session)return;
  const elapsed=performance.now()-session.at;session=null;
  if(result || elapsed>=1000) saveEntry(mode,elapsed,result);
  $('take').hidden=!objectURL;
  updateDay();
}

let capture=null, objectURL=null, captureId=0, captureTimer;
function dropClip(){
  captureId++;$('clip').pause();$('clip').removeAttribute('src');$('clip').load();
  if(objectURL)URL.revokeObjectURL(objectURL);
  objectURL=null;$('take').hidden=true;
}
function endCapture(){
  clearTimeout(captureTimer);
  if(capture && capture.state!=='inactive')capture.stop();
  capture=null;$('recLight').hidden=true;
}
function startCapture(){
  dropClip();const id=captureId, title=exerciseNames[mode];
  try{
    const rec=new MediaRecorder(stream), chunks=[];
    rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
    rec.onstop=()=>{
      if(id!==captureId)return;
      $('recLight').hidden=true;
      if(!chunks.length){$('recTip').textContent='未录到声音';return;}
      objectURL=URL.createObjectURL(new Blob(chunks,{type:rec.mimeType||chunks[0].type}));
      $('clip').src=objectURL;$('takeTitle').textContent=title+' · 上次回放';
      $('take').hidden=active;
    };
    rec.onerror=()=>{if(id===captureId)$('recTip').textContent='录音失败，可继续练习';};
    rec.start();capture=rec;$('recLight').hidden=false;
    $('recTip').textContent='仅本机 · 最长 60 秒';
    captureTimer=setTimeout(()=>{endCapture();$('recTip').textContent='已录满 60 秒';},60000);
  }catch{$('recTip').textContent='无法录音，可继续练习';}
}
function initStudio(){
  try{
    const prev=JSON.parse(localStorage.getItem(storeKey)||'[]');
    if(Array.isArray(prev))entries=prev.filter(r=>r && Object.hasOwn(exerciseNames,r.kind) && Number.isFinite(r.at) && Number.isFinite(r.ms) && r.ms>=0).slice(0,1000);
  }catch{$('storage').hidden=false;}
  $('record').checked=false;
  if(!window.MediaRecorder){$('record').disabled=true;$('recTip').textContent='此浏览器不支持录音';}
  $('discard').onclick=dropClip;
  $('clip').onplay=()=>{if(active)$('clip').pause();else{silenceDrill();if(oscillator)oscillator.stop();}};
  $('today').onclick=$('review').onclick=()=>openPanel('journal');
  $('repeat').onclick=()=>askBlind(true);
  $('erase').onclick=()=>{
    clearTimeout(eraseTimer);
    if(performance.now()<eraseUntil){entries=[];persist();renderJournal();return;}
    eraseUntil=performance.now()+4000;$('erase').textContent='再次点击清空';
    eraseTimer=setTimeout(()=>{$('erase').textContent='清空记录';},4000);
  };
  $('speed').onchange=$('pattern').onchange=()=>{stop();idle();};
  updateDay();setInterval(()=>{if(!document.hidden)updateDay();},1000);
}
