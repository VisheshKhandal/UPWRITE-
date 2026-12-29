// One 16th note = 8 frames = 6400 stereo samples. The shutter and score
// run on the same clock, including sub-beat gestures.
const path = require('node:path')
const fs = require('node:fs')
const fps = 60, rate = 48000, step = 32, total = 68
const beat = step / fps
const cues = {
  question: 2.25, gather: 5, logo: 6, book: 9, select: 12.5,
  highlight: 14.5, note: 16, type: 17.3, save: 20, hinge: 21,
  left: 23, right: 26, draft: 28, merge: 29, insight: 31,
  citation: 33, recall: 36, flip: 39, answer: 40, good: 43,
  write: 44, compose: 47.25, publish: 51, portfolio: 53,
  close: 57, sign: 58, promise: 59, cta: 61, hold: 62
}
const shots = [0,10,21,36,44,58,total]
const root = path.resolve(__dirname, '../..')
const output = path.join(root,'output','Launch-V3')
const scratch = path.join(root,'tmp','launch-v3')
for (const dir of [output,scratch]) fs.mkdirSync(dir,{recursive:true})
module.exports = { fps,rate,step,beat,cues,shots,total,frames:total*step,duration:total*beat,
  output,scratch,url:'upwrite-eta.vercel.app',name:'Upwrite-V3' }
