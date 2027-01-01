import { expect, it } from 'vitest'
import { ballScale, tapes, type Mesh } from './eyeMesh'

it('keeps the lighting normal perpendicular to the flattened ball', () => {
  expect(ballScale(0.01)).toEqual({ axial: 1, radial: 1, compression: 0 })
  for (const amount of [0.1, 0.45, 1]) {
    const { axial, radial, compression } = ballScale(amount)
    expect(axial).toBeLessThan(1)
    expect(radial).toBeGreaterThan(1)
    // At 45 degrees a tangent scales to (radial, -axial), the normal to (1, 1 + compression).
    expect(radial - axial * (1 + compression)).toBeCloseTo(0, 10)
  }
})

it.each([2.24, 2.43])('anchors both ends of a %sm net to the floor outside the sidelines', net => {
  const mesh: Mesh = []
  tapes(mesh, net, 22)
  expect(mesh.every(Number.isFinite)).toBe(true)
  for (const post of [-1, 10]) {
    const heights = mesh.filter((_, i) => i % 10 === 2 && Math.abs(mesh[i - 2] - post) < 0.13)
    expect(Math.min(...heights)).toBeCloseTo(0)
    expect(Math.max(...heights)).toBeGreaterThan(net)
  }
})
