const fs = require('node:fs')
const path = require('node:path')
const v3 = require('../v3/timeline.cjs')

const {fps, rate, step, beat} = v3
const duration = 60
const frames = duration * fps
const beats = frames / step
const root = path.resolve(__dirname, '../..')
const output = path.join(root, 'output', 'Launch-60s')
const scratch = path.join(root, 'tmp', 'launch-60s')
for (const directory of [output, scratch]) fs.mkdirSync(directory, {recursive:true})

// Source beats in the V3 clock, then score beats in the 60-second cut.
// The V3.1 brand pickup occupies the two negative source beats.
const marks = [
  [-2,0], [-.22,2.75], [1.06,4.5], [2.25,6.5], [5,10],
  [8.8,16], [10.8,19.5], [12.5,23], [14.5,26.5], [16,29],
  [17.3,31], [20,35.5], [21,37], [23,40], [26,44.5], [28,47.5],
  [29,49], [31,53], [33,57], [36,63], [38,66], [39,67.25],
  [40,69], [43,74.5], [44,76], [47.25,81.5], [51,88], [53,92],
  [57,98.5], [58,100], [61,104.5], [63,107.25], [68,112.5]
]

// Monotone cubic interpolation. Harmonic means preserve a continuous camera
// velocity while allowing individual reveals and holds to breathe.
const slope = marks.slice(1).map(([x,y],i) => (y-marks[i][1])/(x-marks[i][0]))
const tangents = marks.map((_,i) =>
  i===0 ? slope[0] : i===marks.length-1 ? slope.at(-1) : 2/(1/slope[i-1]+1/slope[i]))
function toBeat(source) {
  if (source <= -2) return 0
  if (source >= 68) return beats
  const i = marks.findIndex(([x]) => x > source) - 1
  const [x0,y0] = marks[i], [x1,y1] = marks[i+1]
  const span = x1-x0, p = (source-x0)/span, p2=p*p, p3=p*p*p
  return (2*p3-3*p2+1)*y0 + (p3-2*p2+p)*span*tangents[i] +
    (-2*p3+3*p2)*y1 + (p3-p2)*span*tangents[i+1]
}
function sourceAt(beatPosition) {
  let lo = -2, hi = 68
  for (let i=0;i<38;i++) {
    const mid = (lo+hi)/2
    if (toBeat(mid) < beatPosition) lo=mid
    else hi=mid
  }
  return (lo+hi)/2
}
const chapters = [
  [0, 'Arrival and opening question'], [10, 'The article comes into focus'],
  [19.5, 'Read, highlight and capture'], [37, 'Connect sources and synthesize'],
  [63, 'Recall and reveal'], [76, 'Write, publish and share'],
  [100,'Brand and call to action'], [112.5,'End']
]
module.exports = {fps,rate,step,beat,duration,frames,beats,output,scratch,toBeat,sourceAt,chapters}
