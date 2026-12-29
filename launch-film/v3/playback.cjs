// Headless 1x playback. Inspect every consecutive pair and keep contact
// sheets, including unskipped runs of critical transition frames.
const {spawn}=require('node:child_process')
const path=require('node:path'),fs=require('node:fs')
const {dep,binary}=require('../tools.cjs')
const {output,scratch,fps,frames,name,step}=require('./timeline.cjs')
const {createCanvas,ImageData}=dep('@napi-rs/canvas')
const w=320,h=180,bytes=w*h*4
function board(name,indices,cols){
  const sheet=createCanvas(w*cols,h*Math.ceil(indices.length/cols)),ctx=sheet.getContext('2d')
  const lookup=new Map(indices.map((n,i)=>[n,i]))
  return {record(n,buf){
    if(!lookup.has(n))return
    const i=lookup.get(n)
    ctx.putImageData(new ImageData(new Uint8ClampedArray(buf),w,h),w*(i%cols),h*Math.floor(i/cols))
  },save(){fs.writeFileSync(path.join(scratch,name+'.jpg'),sheet.toBuffer('image/jpeg',95))}}
}
async function play(key){
  const cut={name,frames},boards=[board(key+'-story',Array.from({length:68},(_,i)=>i*step+14),5)]
  if(key==='film'){
    const beats=[6.3,9.68,14.58,16.77,21,28.6,29.93,35.1,39.42,44.23,52.53,57.62,58.14,59.28,61,66.9]
    for(let i=0;i<beats.length;i+=4){
      boards.push(board('frames-'+i,beats.slice(i,i+4).flatMap(t=>Array.from({length:8},(_,j)=>Math.round(t*step)+j-4)),8))
    }
  }
  const ff=spawn(binary('ffmpeg'),['-loglevel','error','-xerror','-re','-i',path.join(output,cut.name+'.mp4'),
    '-map','0:v','-vf','scale=320:180','-pix_fmt','rgba','-f','rawvideo','pipe:1',
    '-map','0:a','-f','null','-'],{stdio:['ignore','pipe','inherit']})
  const closed=new Promise(resolve=>ff.on('close',resolve))
  let i=0,prior,data=Buffer.alloc(0),changes=[]
  for await(const chunk of ff.stdout){
    data=Buffer.concat([data,chunk])
    while(data.length>=bytes){
      const frame=data.subarray(0,bytes)
      if(prior){
        let sum=0
        for(let j=1;j<bytes;j+=4)sum+=Math.abs(frame[j]-prior[j])
        changes.push({frame:i,time:i/fps,delta:+(sum/(w*h)).toFixed(3)})
      }
      for(let b of boards)b.record(i,frame)
      prior=frame;i++;data=data.subarray(bytes)
    }
  }
  if(await closed||i!==cut.frames||data.length)throw Error('Incomplete playback '+key+' '+i)
  for(let b of boards)b.save()
  console.log(key,i,'frames, largest visible changes',changes.sort((a,b)=>b.delta-a.delta).slice(0,6))
}
play(process.argv[2]||'film').catch(e=>{console.error(e);process.exit(1)})
