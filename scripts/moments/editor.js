import {nearestFrame,courtPoint,ordered} from './core.ts'
const $=id=>document.getElementById(id)
const canvas=$('overlay'),ctx=canvas.getContext('2d'),pic=$('pic')
const names={S:'サーブ',R:'レセプション',E:'トス',A:'アタック'}
const tips={S:'サーバーの手がボールに当たるコマ。',R:'レシーバーがボールに触れるコマ。',E:'セッターの手からボールが離れるコマ。',A:'打ち手の手がボールに当たるコマ。'}
const colors=['#5affd0','#ffcf63','#9ac6ff']
const cache='scout-moments-v1-'+batch
const active=t=>t.slots.map((s,i)=>i).filter(i=>t.receiver?t.slots[i].key===t.receiver:!t.outsideOnly||t.slots[i].key!=='L')
const blank=()=>tasks.map(t=>({frame:nearestFrame(t.frames,t.startAt??t.time),status:'draft',edits:{},jumps:t.jumps?.slice()}))
let rows=blank(),idx=0,slot=0,hidden=false,drag=null,history=[],running=false,timer,ready=false
const task=()=>tasks[idx],row=()=>rows[idx],frame=()=>task().frames[row().frame]
const other=()=>rows[idx^1]
function validate(d){
  if(d.batch!==batch||!Array.isArray(d.rows)||d.rows.length!==tasks.length)throw Error()
  d.rows.forEach((r,i)=>{
    const t=tasks[i]
    if(!Number.isInteger(r.frame)||!t.frames[r.frame]||!['draft','done','skip'].includes(r.status))throw Error()
    if(t.jumps&&(!Array.isArray(r.jumps)||r.jumps.length!==3||!r.jumps.every(b=>typeof b==='boolean')))throw Error()
    for(const [n,a] of Object.entries(r.edits)){
      if(!t.frames[n]||!Array.isArray(a)||a.length!==3||!a.every(p=>p===null||[p.x,p.y].every(v=>Number.isFinite(v)&&v>=0&&v<=1)))throw Error()
    }
  })
  return d.rows
}
try{const data=localStorage.getItem(cache);if(data)rows=validate(JSON.parse(data))}catch{$('save').textContent='保存ファイルから復元してください'}
function save(){
  try{localStorage.setItem(cache,JSON.stringify({batch,rows}));$('save').textContent='ブラウザに保存済み'}
  catch{$('save').textContent='自動保存不可・ファイルで保存してください'}
}
function points(r=row(),t=task()){return r.edits[r.frame]??(t.blind?[null,null,null]:t.frames[r.frame].points)}
const jersey=(t,i)=>t.receiverOnly?'受球':t.slots[i].jersey?'#'+t.slots[i].jersey:t.slots[i].key
const keyLabel=(t,i)=>t.kind==='block'?['左','中央','右'][i]:['前衛OH','リベロ','後衛OH'][i]
function draw(){
  ctx.clearRect(0,0,1440,810)
  if(hidden||!ready)return
  for(const i of active(task())){
    const p=drag?.i===i?drag.p:points()[i]
    if(!p)continue
    const x=p.x*1440,y=p.y*810
    ctx.beginPath();ctx.ellipse(x,y,22,9,0,0,Math.PI*2)
    ctx.strokeStyle='#081320';ctx.lineWidth=7;ctx.stroke()
    ctx.strokeStyle=colors[i];ctx.lineWidth=i===slot?4:2;ctx.stroke()
    ctx.fillStyle=colors[i];ctx.beginPath();ctx.arc(x,y,3,0,Math.PI*2);ctx.fill()
    const top=y>750?y-39:y+13
    ctx.fillStyle='#081320e6';ctx.fillRect(x-25,top,50,26)
    ctx.font='bold 20px Arial';ctx.textAlign='center';ctx.fillStyle=colors[i];ctx.fillText(jersey(task(),i),x,top+20)
  }
}
const cells=tasks.map((t,i)=>{
  const b=document.createElement('button');b.textContent=t.id+t.phase
  b.title=names[t.phase];b.onclick=()=>go(i);$('list').append(b);return b
})
function controls(){
  const t=task(),r=row()
  if(t.timingOnly){
    for(const id of ['guess','hide','delta','unknown','positionHelp','positionNote']) $(id).hidden=true
    $('overlay').style.pointerEvents='none'
    document.title='SyncScout ｜ 接触時刻の確認'
  }
  if(t.receiverOnly){
    $('guess').hidden=$('delta').hidden=true
    document.title='SyncScout ｜ 受球者の確認'
  }
  $('title').textContent=t.id+'　'+names[t.phase]+(t.city?'　'+t.city.split('/').pop():'')+(t.attack?'　攻撃 #'+t.attack+' ・ ゾーン '+(t.zone??'不明'):'')
  $('side').textContent=t.impactOnly?(t.near?'奥':'手前')+'からのサーブ':t.timingOnly?'':(t.near?'手前':'奥')+'の'+(t.kind==='block'?'ブロッカー':t.receiver?'受球者':'レシーバー')
  $('tip').textContent=tips[t.phase]
  $('how').textContent=t.outsideOnly?'接触のコマを選び、指定されたOHの両足の中間をクリック。足元が見えない場合は「不明」を選んでください。':t.blind?'先に接触のコマを選択。選択中の選手の両足の中間をクリックすると、次の未指定選手に移ります。背番号は推定です。':t.phase==='A'?'跳んだ選手は真下の床に印を置き、下で参加者を選択。':'両足の中間の床に合わせます。背番号は推定です。'
  if(t.receiverOnly){
    $('how').textContent='ボールに触れた選手の両足の中間をクリック。足元が見えない場合や、誰が触れたか分からない場合は「保留」にしてください。'
    $('tip').textContent=t.confirmed?'確認済みの接触コマです。':'ボールが選手に触れるコマを選んでください。'
  }
  const skipped=rows.filter(r=>r.status==='skip').length
  $('progress').textContent='確認済み '+rows.filter(r=>r.status==='done').length+' / '+rows.length+(skipped?'　保留 '+skipped:'')
  $('status').textContent=({done:'確認済み',draft:'未確認',skip:'保留'})[r.status]
  cells.forEach((b,i)=>b.className=rows[i].status+(i===idx?' here':''))
  $('players').replaceChildren()
  active(t).forEach((i,j)=>{
    const b=document.createElement('button')
    b.style.setProperty('--c',colors[i]);b.className=i===slot?'selected':''
    b.textContent=t.receiverOnly?'受球者'+(points()[i]?'　指定済み':'　未指定'):(j+1)+'　'+jersey(t,i)+'　'+keyLabel(t,i)+(points()[i]?'':'　不明')
    b.onclick=()=>select(i);$('players').append(b)
  })
  $('jump').replaceChildren()
  if(t.phase==='A'){
    const p=document.createElement('p');p.textContent='③ ブロック参加者（黄色が参加）';$('jump').append(p)
    r.jumps.forEach((up,i)=>{
      const b=document.createElement('button');b.textContent=jersey(t,i);b.className=up?'up':''
      b.onclick=()=>{stop();remember();r.jumps[i]=!up;changed()};$('jump').append(b)
    })
  }
  $('hide').textContent=hidden?'印を表示 H':'印を隠す H'
  $('undo').disabled=!history.length
  $('prev').disabled=!idx;$('next').disabled=idx===rows.length-1
  $('ok').disabled=!ready||running||hidden
  $('unknown').disabled=!ready||running||hidden
  draw()
}
function show(){
  const t=task(),r=row(),f=frame()
  ready=false;drag=null
  $('seek').max=t.frames.length-1;$('seek').value=r.frame
  $('time').textContent=Math.floor(f.t/60)+':'+(f.t%60).toFixed(3).padStart(6,'0')+'　'+(r.frame+1)+' / '+t.frames.length
  $('delta').textContent='候補から '+Math.round((f.t-t.time)*1000)+' ms'
  $('message').textContent=''
  pic.onload=()=>{if(frame()!==f)return;ready=true;controls()}
  pic.onerror=()=>{stop();$('message').textContent='画像を開けません。同じフォルダの JPG を確認してください。'}
  pic.src=f.image;controls()
}
function stop(){
  if(!running)return
  clearTimeout(timer);running=false;$('play').textContent='▶ 再生';save();controls()
}
function go(i){
  if(i<0||i>=rows.length)return
  stop();idx=i;history=[];hidden=false;slot=active(task())[0];show()
}
function select(i){stop();slot=i;hidden=false;controls()}
function remember(){history.push(structuredClone(row()));if(history.length>70)history.shift()}
function changed(){row().status='draft';save();controls()}
function seek(i){
  stop()
  const n=Math.max(0,Math.min(task().frames.length-1,i))
  if(n===row().frame)return
  remember();row().frame=n;row().touched=true;row().status='draft';show();save()
}
function play(){
  if(running){stop();return}
  remember();running=true;$('play').textContent='Ⅱ 停止'
  const tick=()=>{
    if(!running)return
    if(!ready){timer=setTimeout(tick,20);return}
    const r=row(),next=task().frames[r.frame+1]
    if(!next){stop();return}
    const wait=(next.t-frame().t)*1000
    r.frame++;r.touched=true;r.status='draft';show();timer=setTimeout(tick,wait)
  }
  tick()
}
function edit(i,p){
  remember()
  const r=row(),list=points().slice();list[i]=p;r.edits[r.frame]=list
  if(task().blind&&p)slot=active(task()).find(j=>!list[j])??i
  changed()
}
function position(e){
  const b=canvas.getBoundingClientRect(),clip=v=>Math.max(0,Math.min(1,v))
  return {x:clip((e.clientX-b.left)/b.width),y:clip((e.clientY-b.top)/b.height)}
}
canvas.onpointerdown=e=>{
  if(task().timingOnly||!ready||hidden||running||e.button!==0||drag)return
  const p=position(e)
  const hit=active(task()).find(i=>{
    const q=points()[i]
    return q&&Math.hypot((p.x-q.x)*1440,(p.y-q.y)*810)<21
  })
  slot=hit??slot
  drag={p,i:slot};canvas.setPointerCapture(e.pointerId);draw()
}
canvas.onpointermove=e=>{if(drag){drag.p=position(e);draw()}}
canvas.onpointercancel=()=>{drag=null;draw()}
canvas.onpointerup=e=>{if(drag){drag=null;edit(slot,position(e))}}
function finish(status){
  if(status==='done'&&task().receiverOnly&&!points()[0]){
    $('message').textContent='受球者の足元をクリックしてください。';return
  }
  if(status==='done'&&task().blind&&active(task()).some(i=>!points()[i])&&!confirm('未指定の選手は不明として保存しますか？'))return
  stop()
  if(status==='done'){
    const t=task(),otherTime=!t.receiverOnly&&!t.impactOnly&&other().status==='done'?tasks[idx^1].frames[other().frame].t:undefined
    if(!ordered(t.phase,frame().t,otherTime)){
      $('message').textContent='同じプレーの時刻が前後しています。コマを調整してください。';return
    }
  }
  // Serve times vary relative to the scout's key press. Start the paired reception
  // near the corrected serve, unless that frame has already been worked on.
  if(status==='done' && !task().impactOnly && task().phase==='S' && other().status==='draft' &&
      !other().touched && !Object.keys(other().edits).length){
    const partner=tasks[idx+1]
    other().frame=nearestFrame(partner.frames,frame().t+1)
  }
  row().status=status;save()
  let next=rows.findIndex((r,i)=>i>idx&&r.status==='draft')
  if(next<0)next=rows.findIndex(r=>r.status==='draft')
  if(next>=0)go(next)
  else{controls();$('message').textContent='一巡しました。「進捗・結果を保存」で JSON を保存してください。'}
}
$('seek').oninput=e=>seek(Number(e.target.value))
$('back').onclick=()=>seek(row().frame-1);$('forward').onclick=()=>seek(row().frame+1)
$('guess').onclick=()=>seek(nearestFrame(task().frames,task().time))
$('prev').onclick=()=>go(idx-1);$('next').onclick=()=>go(idx+1)
$('unknown').onclick=()=>edit(slot,null)
$('undo').onclick=()=>{stop();if(history.length){rows[idx]=history.pop();show();save()}}
$('play').onclick=play
$('hide').onclick=()=>{hidden=!hidden;controls()}
$('ok').onclick=()=>finish('done');$('skip').onclick=()=>finish('skip')
window.onkeydown=e=>{
  if(drag||e.altKey)return
  if(e.ctrlKey||e.metaKey){if(e.key==='z'){e.preventDefault();$('undo').click()}return}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();seek(row().frame+(e.shiftKey?5:1)*(e.key==='ArrowLeft'?-1:1));return
  }
  const id=({enter:'ok',' ':'play',s:'skip',h:'hide'})[e.key.toLowerCase()]
  if(id){e.preventDefault();if(!e.repeat)$(id).click();return}
  if(task().timingOnly)return
  const i=active(task())[Number(e.key)-1]
  if(i!==undefined)select(i)
}
function result(t,i){
  const r=rows[i],f=t.frames[r.frame]
  return {match:t.match,fp:t.fp,phase:t.phase,near:t.near,candidate:t.time,time:f.t,frame:f.image,
    players:active(t).map(j=>{
      const p=points(r,t)[j]
      return {...t.slots[j],pixelRatio:p,court:p?courtPoint(t.corners,t.near,p):null,
        prediction:f.points[j],jumped:r.jumps?.[j]}
    })}
}
$('download').onclick=()=>{
  stop()
  const data={version:1,batch,rows,results:tasks.flatMap((t,i)=>rows[i].status==='done'?[result(t,i)]:[])}
  const a=document.createElement('a')
  a.download=tasks[0].impactOnly?'scout-impact-'+(tasks[0].impactBatch??'13')+'.json':tasks[0].timingOnly?'scout-timing-11.json':tasks[0].outsideOnly?'scout-reception-oh-09.json':tasks[0].city?'scout-reception-07.json':tasks[0].blind?'scout-reception-05.json':tasks.length===4?'scout-moments-03-retry.json':'scout-moments-03.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}))
  if(tasks[0].receiverOnly)a.download='scout-receiver-27.json'
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
$('restore').onchange=async e=>{
  const file=e.target.files[0];if(!file)return
  stop();e.target.value=''
  try{
    const next=validate(JSON.parse(await file.text()))
    if(!confirm('保存ファイルの進捗に置き換えますか？'))return
    rows=next;save();go(Math.max(0,rows.findIndex(r=>r.status==='draft')))
  }catch{alert('この画像セットの保存ファイルを選んでください。')}
}
go(Math.max(0,rows.findIndex(r=>r.status==='draft')))
