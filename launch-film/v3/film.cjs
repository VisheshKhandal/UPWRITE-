const {C,seek,preload,createCanvas}=require('./motion.cjs')
const {step,frames,scratch,output}=require('./timeline.cjs')
const room=require('./environment.cjs')
const {opening,introduce,reader,notebook}=require('./reading.cjs')
const {sources}=require('./synthesis.cjs')
const deck=require('./recall.cjs')
const {writing,signature}=require('./publish.cjs')
const fs=require('node:fs'),path=require('node:path')
function frame(index){
  const b=index/step
  seek(b)
  room()
  if(b<8.6)opening()
  if(b>5.41&&b<10.12)introduce()
  if(b<21.81)reader()
  if(b>=16&&b<20)notebook()
  if(b>=28.36&&b<44.94)deck()
  if(b>=20&&b<35.97)sources()
  if(b>=43.12&&b<58.14)writing()
  if(b>=58.14)signature()
  return C
}
async function proof(times){
  await preload()
  if(!times.length)times=[.75,3.73,7.92,11.05,14.16,18.94,22.74,26.7,28.85,31.98,37.55,41.8,46.6,50.65,54.61,57.08,59.63,65]
  let thumb=createCanvas(3*576,324*Math.ceil(times.length/3)),ctx=thumb.getContext('2d')
  ctx.imageSmoothingQuality='high'
  times.forEach((b,i)=>{
    frame(Math.round(b*step))
    ctx.drawImage(C,576*(i%3),324*Math.floor(i/3),576,324)
  })
  fs.writeFileSync(path.join(scratch,'proof.jpg'),thumb.toBuffer('image/jpeg',95))
  if(times.includes(65))fs.writeFileSync(path.join(output,'Upwrite-V3-Endframe.png'),frame(frames-1).toBuffer('image/png'))
}
module.exports={preload,frame}
if(require.main===module)proof(process.argv.slice(2).map(Number)).catch(err=>{console.error(err);process.exit(1)})
