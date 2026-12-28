import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {courtPoint,nearestFrame} from './core.ts'
import {serveDelay,DELAY_SEC} from '../../src/internal/receptionSpots.ts'
const [dir,replay,retry,baseline]=process.argv.slice(2)
const same=(t,q)=>q.match===t.match&&q.fp===t.fp&&q.phase===t.phase
function loadReview(path){
  const raw=fs.readFileSync(join(path,'tasks.json'))
  const d=JSON.parse(fs.readFileSync(join(path,'review.json')))
  if(d.batch!==createHash('sha256').update(raw).digest('hex'))throw Error('Wrong review')
  return JSON.parse(raw).map((t,i)=>{
    const row=d.rows[i],r=d.results.find(q=>same(t,q))
    if(row.status!=='done')return {t,status:row.status}
    if(!r||r.frame!==t.frames[row.frame].image||r.time!==t.frames[row.frame].t)throw Error('Misaligned review')
    return {t,r,status:row.status}
  })
}
const entries=loadReview(dir)
if(retry)for(const replacement of loadReview(retry)){
  const i=entries.findIndex(({t})=>same(t,replacement.t))
  if(i<0||entries[i].status!=='skip')throw Error('Unexpected replacement')
  entries[i]=replacement
}
const readTasks=path=>JSON.parse(fs.readFileSync(join(path,'tasks.json')))
const updated=readTasks(replay),original=baseline?readTasks(baseline):null
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length
const results=[]
for(const {t,r} of entries){
  if(!r)continue
  const u=updated.find(q=>same(t,q)),b=original?original.find(q=>same(t,q)):t
  if(!u||!b)throw Error('Missing replay')
  const offsets=entries.flatMap(({r:q})=>q&&q.match===t.match&&q.fp!==t.fp&&q.phase==='S'?[q.time-q.candidate+DELAY_SEC]:[])
  const correction=t.kind==='receive'?serveDelay(offsets)-DELAY_SEC:0
  const errors=r.players.filter(p=>p.court).map(p=>[b,u].map(v=>{
    const f=v.frames[nearestFrame(v.frames,r.time)]
    if(Math.abs(f.t-r.time)>.025)throw Error('Lost reviewed frame')
    const j=v.slots.findIndex(s=>s.key===p.key)
    if(j<0||v.slots[j].jersey!==p.jersey)throw Error('Slot changed')
    const a=courtPoint(v.corners,v.near,f.points[j])
    const dx=a.fromCameraLeftM-p.court.fromCameraLeftM,dy=a.fromNetM-p.court.fromNetM
    return t.kind==='receive'?Math.hypot(dx,dy):Math.abs(dx)
  }))
  results.push({phase:t.phase,time:[Math.abs(b.time+(baseline?correction:0)-r.time),Math.abs(u.time+correction-r.time)],errors,
    jumps:t.phase==='A'?[b,u].map(v=>v.jumps.every((x,j)=>x===r.players[j].jumped)):null})
}
for(const phase of 'SREA'){
 const list=results.filter(o=>o.phase===phase),points=list.flatMap(o=>o.errors)
 if(!list.length)continue
 console.log(phase,list.length,points.length,[0,1].map(j=>({
   ms:Math.round(mean(list.map(o=>o.time[j]))*1000),cm:Math.round(mean(points.map(pair=>pair[j]))*100),
   ok:points.filter(pair=>pair[j]<=(phase==='S'||phase==='R' ? .5 : .3)).length,
   jumps:list.filter(o=>o.jumps?.[j]).length
 })))
}
