import {readFileSync as read, writeFileSync as write, mkdirSync, existsSync} from 'node:fs'
import {join,basename} from 'node:path'
import {spawnSync} from 'node:child_process'
import {receptionTargets,settle,follow as receivers,spotAt,SLOTS} from '../../src/internal/receptionSpots.ts'
import {follow as blockers,stepAt,standsAt,readRow,blockTargets,matchShift} from '../../src/internal/blockSpots.ts'
import {homography,project} from '../../src/shared/courtGeometry.ts'
import {decodeScout} from '../../src/shared/scoutText.ts'
import {parseScout} from '../../src/shared/vsm.ts'

const [root,ff,out,reviewDir,mode]=process.argv.slice(2)
const json=f=>JSON.parse(read(join(root,f),'utf8'))
const outsideOnly=mode==='outside'
const impactOnly=mode==='impact'
const timingOnly=mode==='timing'||impactOnly
const venues=mode==='venues'||outsideOnly||timingOnly
const selection=venues?process.argv.slice(7):[]
const countOption=impactOnly?selection.find(arg=>arg.startsWith('--per-match=')):undefined
const perMatch=countOption?Number(countOption.split('=')[1]):3
const selected=selection.filter(arg=>arg!==countOption)
if(countOption){
  if(!Number.isInteger(perMatch)||perMatch<2||perMatch%2||!selected.length||new Set(selected).size!==selected.length)
    throw Error('Expected distinct matches and an even number of serves per match')
}else if(venues&&selected.length!==(timingOnly?4:3))throw Error('Unexpected match count')
const matches=venues?Object.fromEntries(selected.map(id=>[id,json('matches/'+id+'.json')])):json('blocker-truth/courts.json'), items=json('blocker-truth/items.json')
const tasks=[]
const previous=reviewDir?JSON.parse(read(join(reviewDir,'tasks.json'))):[]
const blind=venues||mode==='receive'
const review=reviewDir&&!blind?JSON.parse(read(join(reviewDir,'review.json'))):null
const retry=previous.filter((t,i)=>t.phase==='A'&&review?.rows[i].status==='skip')
mkdirSync(out)
function clip(m,k,kind,events,at){
  const id=retry.find(t=>t.fp===k.fp&&matches[t.match]===m)?.id??String(tasks.length/(impactOnly?1:2)+1).padStart(2,'0')
  const begin=Math.max(0,events[0].time-(impactOnly?2:timingOnly?0.5:1.8)),end=impactOnly?events[0].time+3.8:events[1].time+(timingOnly?3.5:2.5)
  const args=['-hide_banner','-nostats','-copyts','-start_at_zero','-ss',begin.toFixed(6),'-t',(end-begin).toFixed(6),'-i',m.videoPath,'-an','-vf','scale=960:540,showinfo','-fps_mode','passthrough','-q:v','4',join(out,id+'-%04d.jpg')]
  const run=spawnSync(ff,args,{windowsHide:true,encoding:'utf8',maxBuffer:8000000})
  if(run.status!==0)throw Error(run.stderr?.slice(-400))
  const times=Array.from(run.stderr.matchAll(/n:\s*\d+\s+pts:\s*(-?\d+)\s+pts_time:/g),r=>Number(r[1]))
  const base=run.stderr.match(/config in time_base:\s*(\d+)\/(\d+)/)
  if(!base)throw Error('Missing frame time base')
  const frames=times.map((pts,i)=>{
    const t=pts*Number(base[1])/Number(base[2])
    return {t,image:id+'-'+String(i+1).padStart(4,'0')+'.jpg',points:at(t)}
  })
  if(!frames.length||Math.abs(frames[0].t-begin)>.1||frames.at(-1).t<end-.12||!frames.every(f=>existsSync(join(out,f.image))))throw Error('Frame alignment '+[begin,end,frames[0]?.t,frames.at(-1)?.t])
  for(const event of events)tasks.push({id,kind,fp:k.fp,near:k.near,corners:m.court.corners,attack:k.attacker,zone:k.zone,match:Object.keys(matches).find(key=>matches[key]===m),...event,frames})
  console.log(kind,id,frames.length,k.near)
}
if(!review)for(const [match,m] of Object.entries(matches)){
  if(timingOnly){
    const scoutText=decodeScout(read(m.dvwPath)).text
    const dvw=parseScout(scoutText)
    const city=scoutText.trimStart().startsWith('{')?JSON.parse(scoutText).city:undefined
    const choices=receptionTargets(dvw,m.court,m.offsetSec).filter(k=>{
      const serve=dvw.plays.find(p=>p.id===k.playId)
      return !previous.some(t=>t.match===match&&t.fp===k.fp)&&!m.serveMarks?.[k.fp]&&
        !serve.code.includes('#')&&dvw.plays.some(p=>p.rallyId===serve.rallyId&&p.skill==='R'&&p.side!==serve.side&&p.id>serve.id)
    })
    const sides=countOption?Array.from({length:perMatch},(_,i)=>i%2===1):impactOnly?[false,true,tasks.length%2===0]:[false,true]
    for(const [index,near] of sides.entries()){
      const options=choices.filter(k=>k.near===near&&(countOption||!tasks.some(t=>t.match===match&&t.fp===k.fp)))
      if(countOption&&options.length<perMatch/2)throw Error('Too few serves for one side')
      const fraction=countOption?(Math.floor(index/2)+0.5)/(perMatch/2):near?2/3:1/3
      const k=options[Math.floor(options.length*fraction)]
      if(!k)throw Error('Missing reception')
      const time=dvw.plays.find(p=>p.id===k.playId).time+m.offsetSec
      const common={slots:[],blind,city,timingOnly:true}
      if(impactOnly){
        clip(m,k,'receive',[{...common,phase:'S',time,startAt:time+(countOption?1.3:0.6),impactOnly:true,impactBatch:basename(out).match(/^impact(\d+)$/)?.[1]}],()=>[null,null,null])
        continue
      }
      clip(m,k,'receive',[{...common,phase:'S',time,startAt:time+1.6},{...common,phase:'R',time:time+1}],()=>[null,null,null])
    }
    continue
  }
  const path='reception/'+match
  if(!existsSync(join(root,path+'.tracks.json')))continue
  const dvw=parseScout(decodeScout(read(m.dvwPath)).text)
  const tracks=json(path+'.tracks.json').tracks
  const targets=receptionTargets(dvw,m.court,m.offsetSec)
  const initial=settle(targets,json(path+'.json').rows)
  const choices=targets.filter(k=>(!blind||!previous.some(t=>t.match===match&&t.fp===k.fp))&&k.receiver&&k.libero&&initial.has(k.fp)&&tracks[k.fp]&&Math.abs(tracks[k.fp].at-k.at)<.15)
  console.log('available',choices.length)
  const h=homography(m.court.corners)
  const chosen=new Set(), second=tasks.length>0
  for(let i=0;i<(venues?2:3);i++){
    const options=choices.filter(k=>!chosen.has(k.fp)&&
      (outsideOnly ? !k.near && k.receiver===(i===0?'F':'B') : k.near===(blind?i===1:i%2===Number(second))))
    const eligible=venues?options.filter(k=>!k.fp.split('|')[2]?.includes('#')):options
    let k
    if (outsideOnly) k=eligible[Math.floor(eligible.length*(i+1)/3)]
    else if (venues) k=options.slice(Math.floor(options.length*(i+1)/3)).find(k=>eligible.includes(k))??eligible[0]
    else k=options[Math.floor(options.length*(i+1)/4)]??choices.find(k=>!chosen.has(k.fp))
    if(!k)break
    chosen.add(k.fp)
    if(venues){
      const id=String(tasks.length/2+1).padStart(2,'0')
      write(join(out,'seed'+id+'.json'),JSON.stringify({k,three:initial.get(k.fp),t:tracks[k.fp]}))
      const city=JSON.parse(read(m.dvwPath,'utf8')).city
      const slots=SLOTS.map(s=>({key:s,jersey:s==='L'?k.libero:k.outsides.find(o=>o.front===(s==='F'))?.jersey}))
      const common={slots,blind,city,...(outsideOnly?{outsideOnly:true}:{})}
      clip(m,k,'receive',[{...common,phase:'S',time:k.at,startAt:k.at+1},{...common,phase:'R',time:k.at+1,receiver:k.receiver}],()=>[null,null,null])
      continue
    }
    const t=tracks[k.fp],paths=receivers(t,initial.get(k.fp),k.opBack)
    const slots=SLOTS.map(s=>({key:s,jersey:s==='L'?k.libero:k.outsides?.find(o=>o.front===(s==='F'))?.jersey}))
    clip(m,k,'receive',[{phase:'S',time:k.at,slots,...(blind?{blind,startAt:k.at+1}:{} )},{phase:'R',time:k.at+1,slots,...(blind?{blind}:{} ),receiver:k.receiver}],time=>SLOTS.map(s=>{
      const p=spotAt(paths[s],t,time)
      return project(h,k.near?p.x/9:1-p.x/9,.5+(k.near?1:-1)*p.d/18)
    }))
  }
}
if(!blind)for(const num of [4,11,21,28,37,59]){
  const item=items[num-1],m=matches[item.id],h=homography(m.court.corners)
  if(review&&!retry.some(t=>t.match===item.id&&t.fp===item.fp))continue
  const {track}=json('blocker-truth-wide3/reads/'+String(num).padStart(2,'0')+'.json')
  const dvw=parseScout(decodeScout(read(m.dvwPath)).text)
  const targets=blockTargets(dvw,m.court,m.offsetSec)
  const k=targets.find(o=>o.fp===item.fp)
  if(!k||track.fp!==k.fp||Math.abs(track.from-Math.max(0,k.time-3))>.01)throw Error('Attack mismatch '+num)
  const offsets=[]
  for(const q of items.filter(q=>q.id===item.id&&q.fp!==k.fp)){
    const target=targets.find(o=>o.fp===q.fp)
    const path='blocker-truth-wide3/reads/'+String(q.n).padStart(2,'0')+'.json'
    if(!target||!existsSync(join(root,path)))continue
    const other=json(path).track
    if(other.fp!==q.fp||Math.abs(other.from-Math.max(0,target.time-3))>.01)continue
    offsets.push(readRow(target,other).blockTime-target.time)
  }
  const shift=matchShift(offsets)
  console.log(num,'zone',k.zone,'offset',shift,'block',readRow(k,track,shift).blockTime)
  const row=readRow(k,track,shift),paths=blockers(k,track,row)
  if(paths.length!==3||k.fp!==item.fp)throw Error('Missing front row '+num)
  const slots=paths.map((p,i)=>({key:'ABC'[i],jersey:p.jersey}))
  clip(m,k,'block',[{phase:'E',time:row.setTime,slots},{phase:'A',time:row.blockTime,slots,jumps:paths.map(p=>p.jumped)}],time=>paths.map(p=>{
    const s=standsAt(m.court,k.near,stepAt(p.path,track,time))
    return project(h,s.across/9,.5+(k.near?1:-1)*s.off/18)
  }))
}
if(tasks.length!==(impactOnly?selected.length*perMatch:timingOnly?16:blind?12:review?retry.length*2:24))throw Error('Incomplete set')
write(join(out,'tasks.json'),JSON.stringify(tasks))
