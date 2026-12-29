const {frame:drawApproved,preload,createCanvas}=require('../v3.1/opening.cjs')
const {step,frames,sourceAt}=require('./timeline.cjs')
const {prepare,details}=require('./finish.cjs')
const insight=require('./insight.cjs')

function frame(index){
  const beat=index/step
  const source=sourceAt(beat)
  const canvas=drawApproved((source+2)*step)
  prepare(canvas,source)
  details(source,beat)
  insight(source)
  return canvas
}
module.exports={frame,preload,createCanvas,frames}
