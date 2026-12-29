const path = require('node:path')
const {fps, rate, step, frames} = require('../v3/timeline.cjs')
const root = path.resolve(__dirname, '../..')

const offset = 2 * step
const enter = {
  glow: 1, mark: 13, word: 39, lock: 64, handoff: 91,
  headline: 99, cardsMatch: 140
}
const videoSourceJoin = 120
const samplesPerFrame = rate / fps

module.exports = {
  fps, rate, step, offset, enter, frames: frames + offset,
  samplesPerFrame, videoSourceJoin, videoJoin: videoSourceJoin + offset,
  audioOffset: offset * samplesPerFrame,
  baseline: path.join(root, 'output', 'Launch-V3'),
  output: path.join(root, 'output', 'Launch-V3.1'),
  scratch: path.join(root, 'tmp', 'launch-v3.1')
}
