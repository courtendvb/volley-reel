import {it,expect} from 'vitest'
import {nearestFrame,courtPoint,ordered} from './core'
import {homography,project,DEFAULT_CORNERS} from '../../src/shared/courtGeometry.ts'
it('selects real frame timestamps and rejects inverted event times',()=>{
  expect(nearestFrame([{t:1},{t:1.04},{t:1.12}],1.06)).toBe(1)
  expect(ordered('R',1,1.3)).toBe(false)
  expect(ordered('A',1,1)).toBe(false)
  expect(ordered('E',1,1.2)).toBe(true)
  expect(ordered('S',1)).toBe(true)
})
it('projects either half from the same camera left reference',()=>{
  for(const near of [true,false]){
    const p=project(homography(DEFAULT_CORNERS),1/3,near?.75:.25)
    const q=courtPoint(DEFAULT_CORNERS,near,p)!
    expect(q.fromCameraLeftM).toBeCloseTo(3)
    expect(q.fromNetM).toBeCloseTo(4.5)
  }
})
