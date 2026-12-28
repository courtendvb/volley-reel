import {zipSync,strToU8} from 'fflate'
import {clamp,valid,move,labels} from './boxes.ts'
const $=id=>document.getElementById(id)
const canvas=$('draw'), ctx=canvas.getContext('2d'), img=$('photo')
const suffix=assets[0].phase?'-reception':''
const ids=assets.map(a=>a.id+':'+a.name)
const key=i=>'scout-player-v1:'+ids[i]
const check=r=>r && ['draft','done','skip'].includes(r.status) && Array.isArray(r.boxes) && r.boxes.every(valid) && (r.status!=='done'||r.boxes.length)
let storageOK=true
let rows=assets.map((a,i)=>{
  try { const r=JSON.parse(localStorage.getItem(key(i))); if(check(r))return r }
  catch {storageOK=false}
  return {boxes:a.boxes,status:'draft'}
})
let index=0,selected=-1,adding=false,hidden=false,drag=null,history=[],zoom=false
const current=()=>rows[index]
function save(i){
  try{localStorage.setItem(key(i),JSON.stringify(rows[i]))}catch{storageOK=false}
}
function paint(){
  const w=canvas.width,h=canvas.height
  ctx.clearRect(0,0,w,h)
  if(hidden)return
  const scale=w/Math.max(canvas.clientWidth,1)
  const boxes=drag?.preview||current().boxes
  boxes.forEach(([l,t,r,b],i)=>{
    const active=i===selected
    ctx.strokeStyle=active?'#ffbd46':'#43ffd3'
    ctx.lineWidth=(active?2.6:1.6)*scale
    ctx.strokeRect(l*w,t*h,(r-l)*w,(b-t)*h)
    if(active){
      ctx.fillStyle='#ffbd4622';ctx.fillRect(l*w,t*h,(r-l)*w,(b-t)*h)
      ctx.fillStyle='#ffbd46'
      for(const x of [l,r])for(const y of [t,b])ctx.fillRect(x*w-4*scale,y*h-4*scale,8*scale,8*scale)
    }
  })
}
const cells=assets.map((a,i)=>{
  const el=document.createElement('button')
  el.textContent=i+1;el.title=a.file;el.onclick=()=>go(i);$('grid').append(el);return el
})
function refresh(){
  const done=rows.filter(r=>r.status==='done').length
  $('progress').textContent='確認済み　'+done+' / '+rows.length
  $('meter').max=rows.length;$('meter').value=done
  $('saved').textContent=storageOK?'ブラウザに自動保存':'自動保存不可・進捗を保存してください'
  $('filename').textContent=(index+1)+'　'+({hit:'サーブ時　',touch:'受球時　'}[assets[index].phase]||'')+assets[index].file
  $('state').textContent=({done:'確認済み',draft:'未確認',skip:'保留'})[current().status]
  $('count').textContent=current().boxes.length+' 枠'
  $('add').classList.toggle('on',adding)
  $('hide').textContent=hidden?'枠を表示':'枠を隠す'
  $('erase').disabled=selected<0||hidden
  $('undo').disabled=!history.length
  $('prev').disabled=index===0;$('next').disabled=index===rows.length-1
  $('export').disabled=!done
  $('approve').disabled=hidden||!current().boxes.length||!img.naturalWidth
  cells.forEach((el,i)=>el.className=rows[i].status+(i===index?' active':''))
  paint()
}
function go(i){
  if(drag||i<0||i>=rows.length)return
  index=i;selected=-1;adding=hidden=false;history=[]
  img.onload=()=>{canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;refresh()}
  img.src=assets[i].src
  $('view').scrollTo(0,0);cells[i].scrollIntoView({block:'nearest'});refresh()
}
function commit(boxes,status='draft'){
  history.push(current()); rows[index]={boxes,status};save(index);refresh()
}
function review(status){
  commit(current().boxes,status)
  const next=rows.findIndex((r,i)=>i>index&&r.status==='draft')
  const i=next>=0?next:rows.findIndex(r=>r.status==='draft')
  if(i>=0)go(i)
}
function point(e){
  const b=canvas.getBoundingClientRect()
  return [clamp((e.clientX-b.left)/b.width),clamp((e.clientY-b.top)/b.height)]
}
canvas.oncontextmenu=e=>{
  e.preventDefault()
  if(hidden||drag||!img.naturalWidth)return
  const [x,y]=point(e)
  const hits=current().boxes.flatMap(([l,t,r,b],i)=>l<=x&&x<=r&&t<=y&&y<=b?[i]:[])
  if(!hits.length)return
  if(hits.length>1&&!hits.includes(selected)){
    selected=hits[0];refresh();return
  }
  const remove=hits.includes(selected)?selected:hits[0]
  selected=-1
  commit(current().boxes.filter((_,i)=>i!==remove))
}
canvas.onpointerdown=e=>{
  if(hidden||drag||e.button!==0||!img.naturalWidth)return
  const [x,y]=point(e), boxes=current().boxes
  const hit=[]
  let anchor
  if(!adding){
    if(selected>=0){
      const b=boxes[selected]
      for(const i of [0,2])for(const j of [1,3])
        if(Math.hypot((x-b[i])*canvas.clientWidth,(y-b[j])*canvas.clientHeight)<10)anchor=[b[2-i],b[4-j]]
    }
    boxes.forEach(([l,t,r,b],i)=>{if(l<=x&&x<=r&&t<=y&&y<=b)hit.push(i)})
  }
  if(!anchor)selected=hit.includes(selected)?selected:(hit[0]??-1)
  drag={x,y,hit,anchor,original:selected}
  canvas.setPointerCapture(e.pointerId);paint()
}
canvas.onpointermove=e=>{
  if(!drag)return
  const [x,y]=point(e), dx=x-drag.x,dy=y-drag.y
  if(!drag.preview&&Math.hypot(dx*canvas.clientWidth,dy*canvas.clientHeight)<3)return
  const copy=current().boxes.slice()
  if(!drag.anchor&&drag.original>=0)copy[selected]=move(copy[selected],dx,dy)
  else{
    const [a,b]=drag.anchor||[drag.x,drag.y]
    if(drag.original<0)selected=copy.length
    copy[selected]=[Math.min(a,x),Math.min(b,y),Math.max(a,x),Math.max(b,y)]
  }
  drag.preview=copy;paint()
}
canvas.onpointerup=e=>{
  if(!drag)return
  canvas.onpointermove(e)
  const {preview,hit,original}=drag
  drag=null
  if(preview){
    const b=preview[selected]
    if(valid(b)&&(b[2]-b[0])*canvas.width>=3&&(b[3]-b[1])*canvas.height>=3){
      adding=false;commit(preview);return
    }
    selected=original
  }else if(hit.length>1)selected=hit[(hit.indexOf(selected)+1)%hit.length]
  refresh()
}
canvas.onpointercancel=()=>{drag=null;selected=-1;refresh()}
function action(id,fn){$(id).onclick=()=>{if(!drag)fn()}}
action('add',()=>{adding=!adding;hidden=false;selected=-1;refresh()})
action('hide',()=>{hidden=!hidden;adding=false;refresh()})
action('zoom',()=>{
  zoom=!zoom
  $('surface').style.cssText=zoom?'width:200%;max-width:none':''
  $('zoom').textContent=zoom?'全体表示':'拡大 2×';paint()
})
action('undo',()=>{rows[index]=history.pop();selected=-1;save(index);refresh()})
action('erase',()=>{const boxes=current().boxes.filter((_,i)=>i!==selected);selected=-1;commit(boxes)})
action('prev',()=>go(index-1));action('next',()=>go(index+1))
action('approve',()=>review('done'));action('skip',()=>review('skip'))
window.onkeydown=e=>{
  if(e.repeat||drag||e.altKey)return
  const id=(e.ctrlKey||e.metaKey)?(e.key.toLowerCase()==='z'?'undo':null):
    ({a:'add',s:'skip',delete:'erase',backspace:'erase',arrowleft:'prev',arrowright:'next',enter:'approve',h:'hide'})[e.key.toLowerCase()]
  if(id){e.preventDefault();$(id).click()}
  if(e.key==='Escape'){adding=hidden=false;selected=-1;refresh()}
}
function download(file,data){
  const a=document.createElement('a')
  a.download=file;a.href=URL.createObjectURL(new Blob([data]));a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
action('backup',()=>download('scout-review'+suffix+'.json',JSON.stringify({ids,rows,index})))
$('load').onchange=async e=>{
  const file=e.target.files[0];if(!file)return
  e.target.value=''
  try{
    const data=JSON.parse(await file.text())
    if(JSON.stringify(data.ids)!==JSON.stringify(ids)||data.rows.length!==rows.length||!data.rows.every(check))throw Error()
    if(!confirm('現在の進捗をこのファイルの内容に置き換えますか？'))return
    rows=data.rows;rows.forEach((_,i)=>save(i));go(Number.isInteger(data.index)&&rows[data.index]?data.index:0)
  }catch{alert('画像セットまたは保存形式が一致しません。')}
}
action('export',()=>{
  const files={'classes.txt':strToU8('player\n')}
  rows.forEach((r,i)=>{
    const txt=labels(r);if(txt===null)return
    const a=assets[i]
    files['labels/'+a.name+'.txt']=strToU8(txt)
    files['images/'+a.file]=Uint8Array.from(atob(a.src.split(',')[1]),c=>c.charCodeAt(0))
  })
  download('scout-players'+suffix+'.zip',zipSync(files,{level:0}))
})
window.onresize=paint
go(Math.max(0,rows.findIndex(r=>r.status==='draft')))
