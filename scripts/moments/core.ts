import { floorAt, type CourtFit } from '../../src/shared/courtGeometry.ts'

export function nearestFrame(frames: {t:number}[], time: number) {
  return frames.reduce((best,f,i) => Math.abs(f.t-time)<Math.abs(frames[best].t-time)?i:best,0)
}

export function courtPoint(corners: CourtFit['corners'], near: boolean, point: {x:number,y:number}) {
  const p=floorAt({corners},point)
  if(!p || !Number.isFinite(p.x+p.y))return null
  return {fromCameraLeftM: p.x*9, fromNetM: (p.y-.5)*(near?18:-18)}
}
export function ordered(phase:string,time:number,other?:number) {
  if(other===undefined)return true
  return phase==='S'||phase==='E'?time<other:time>other
}
