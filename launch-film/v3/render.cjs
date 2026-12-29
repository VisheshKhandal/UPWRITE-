const path=require('node:path'),fs=require('node:fs')
const {spawn}=require('node:child_process'),{once}=require('node:events')
const {fps,frames,scratch,output,name}=require('./timeline.cjs')
const {binary}=require('../tools.cjs')
const ff=binary('ffmpeg'), base=['-hide_banner','-loglevel','error','-y']
const colour=['-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709']
const boundaries=[0,672,1408,frames]
const starts=boundaries.slice(0,-1)
function run(cmd,args){
  return new Promise((resolve,reject)=>{
    const child=spawn(cmd,args,{cwd:scratch,stdio:'inherit'})
    child.on('error',reject)
    child.on('close',code=>code?reject(Error(cmd+' exit '+code)):resolve())
  })
}
async function segment(start){
  const {frame,preload}=require('./film.cjs')
  await preload()
  const end=boundaries[starts.indexOf(start)+1]
  if(!starts.includes(start))throw Error('Segment must start at a cut boundary')
  const child=spawn(ff,[...base,'-f','rawvideo','-s','1920x1080','-pix_fmt','rgba','-r',String(fps),'-i','pipe:0',
    '-an','-c:v','prores_aw','-threads','3','-profile:v','3','-pix_fmt','yuv422p10le',
    '-vf','scale=out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,setsar=1',...colour,
    '-video_track_timescale','60000',path.join(scratch,start+'.mov')],{stdio:['pipe','inherit','inherit']})
  const exit=once(child,'close')
  for(let n=start;n<end;n++){
    const painted=frame(n)
    if(!child.stdin.write(Buffer.from(painted.data())))await once(child.stdin,'drain')
    if((n-start)%192===0)console.log('Paint',n,end,new Date().toISOString())
  }
  child.stdin.end()
  if((await exit)[0])throw Error('ProRes encode failed')
}
async function finish(){
  const master=path.join(output,name+'-Master.mov')
  // MOV container durations round to milliseconds. Declare frame-exact cut
  // lengths so the next segment starts at an integer video tick.
  fs.writeFileSync(path.join(scratch,'pieces.txt'),starts.map((n,i)=>
    "file '"+n+".mov'\nduration "+((boundaries[i+1]-n)/fps).toFixed(6)).join('\n'))
  await run(ff,[...base,'-f','concat','-safe','0','-i','pieces.txt','-i',path.join(output,'Mix.wav'),
    '-c:v','copy','-c:a','pcm_s24le','-video_track_timescale','60000','-movflags','+write_colr',...colour,master])
  if(process.argv[2]==='master')return
  await run(ff,[...base,'-i',master,'-c:v','libx264','-preset','veryfast','-threads','7','-crf','13',
    '-pix_fmt','yuv420p','-r',String(fps),...colour,'-g','120','-c:a','aac','-b:a','320k','-movflags','+faststart',
    path.join(output,name+'.mp4')])
}
async function main([mode='all',start]){
  if(mode==='part')return segment(Number(start))
  if(mode==='all'||mode==='picture')await Promise.all(starts.map(n=>run(process.execPath,[__filename,'part',String(n)])))
  if(mode==='all'||mode==='sound')require('./sound.cjs')()
  if(['all','finish','master'].includes(mode))await finish()
}
main(process.argv.slice(2)).catch(err=>{console.error(err);process.exit(1)})
