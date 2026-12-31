import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { analyze, defaults } from './analyze'
import { contrast } from './contrast'
import { matchReview } from './fictional'
import { PairMaps } from './PairMaps'
import { expect, test } from 'vitest'
import { pairFrame } from './pairGeometry'
import { toScreen } from './floor'
import type { XY } from './model'

const frame = { mid: [50, 31] as XY, width: 100 }
const far: [XY, XY] = [[10, 20], [90, 30]]

test('fit uses the full review frame regardless of the selected anchor', () => {
  expect(pairFrame(frame, far, 1, 1)).toMatchObject({ box: [0, 0, 100, 62], visible: [true, true] })
  expect(pairFrame(frame, far, 1, 1)).toEqual(pairFrame(frame, far, 1, 0))
})

test('separated origins share a frame that always contains the selected cast', () => {
  const a = pairFrame(frame, far, 2, 0)
  const b = pairFrame(frame, far, 2, 1)
  expect(a.visible).toEqual([true, false])
  expect(b.visible).toEqual([false, true])
  expect(a.box.slice(2)).toEqual(b.box.slice(2))
  expect(a.box[0]).toBe(0)
  expect(b.box[0]).toBe(50)
})

test('close or identical origins stay in view together, including at the map edge', () => {
  const near: [XY, XY] = [[94, 4], [99, 6]]
  for (const points of [near, [near[1], near[1]] as [XY, XY]]) {
    const view = pairFrame(frame, points, 2.5, 1)
    expect(view.visible).toEqual([true, true])
    expect(view.box.slice(0, 2)).toEqual([60, 0])
    expect(view).toEqual(pairFrame(frame, points, 2.5, 0))
  }
})

test('local axes use the same screen projection and crop vertically when needed', () => {
  const points: [XY, XY] = [toScreen([-2, 55], true), toScreen([-58, 51], true)]
  expect(pairFrame(frame, points, 2, 0).visible).toEqual([true, false])
  expect(pairFrame(frame, points, 2, 1).visible).toEqual([false, true])
})

test('the first view shares a frame and draws only the observed origin of each round', () => {
  const s = analyze(matchReview, defaults(matchReview))
  const pair = contrast(s)!
  const html = renderToStaticMarkup(createElement(PairMaps, { pair, s, local: false }))
  const boxes = [...html.matchAll(/class="pairMap" viewBox="([^"]+)"/g)].map((m) => m[1])
  expect(boxes).toHaveLength(2)
  expect(boxes[0]).toBe(boxes[1])
  expect(html.match(/data-origin="[AB]"/g)).toEqual(['data-origin="A"', 'data-origin="B"'])
  for (const label of ['Zoom both in', 'Zoom both out', 'Fit both maps', 'Show differences']) {
    expect(html).toContain(label)
  }
  expect(html).toContain('aria-pressed="false"')
})

test('unsupported pairs have no map or controls', () => {
  const s = analyze(matchReview, defaults(matchReview))
  const [a, b] = contrast(s)!
  const html = renderToStaticMarkup(createElement(PairMaps, { pair: [a, { ...b, cast: undefined }], s, local: false }))
  expect(html).toBe('')
})
