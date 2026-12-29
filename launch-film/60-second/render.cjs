const fs=require('node:fs')
const path=require('node:path')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {binary}=require('../tools.cjs')
const {frame,preload,createCanvas}=require('./film.cjs')
const {frames,fps,scratch,output,duration}=require('./timeline.cjs')

const ff=binary('ffmpeg')
const ffOptions=['-hide_banner','-loglevel','error','-y']
const color=['-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709']
const starts=[0,900,1800,2700]
async function run(executable,args){
  const child=spawn(executable,args,{cwd:scratch,stdio:'inherit'})
  if((await once(child,'close'))[0]!==0)throw Error(executable+' failed')
}
async function segment(start){
  await preload()
  const end=Math.min(start+900,frames)
  const video=spawn(ff,[...ffOptions,'-f','rawvideo','-s','1920x1080','-pix_fmt','rgba','-r',String(fps),
    '-i','pipe:0','-an','-c:v','libx264','-crf','13','-preset','veryfast','-threads','3',
    '-g','120','-pix_fmt','yuv420p','-video_track_timescale','15360',...color,
    '-vf','scale=out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,setsar=1',start+'.mp4'],
    {cwd:scratch,stdio:['pipe','inherit','inherit']})
  const exit=once(video,'close')
  for(let i=start;i<end;i++){
    const pixels=frame(i).data()
    if(!video.stdin.write(Buffer.from(pixels)))await once(video.stdin,'drain')
    if((i-start)%240===0)console.log('Segment',start,'frame',i)
  }
  video.stdin.end()
  if((await exit)[0]!==0)throw Error('Encoding failed at frame '+start)
}
async function proof(){
  await preload()
  const points=[1.2,3,4.54,8.5,11.1,13.47,17.9,21,24,27.85,29.44,31.1,33,35.5,36.7,39,43.6,47.2,50.2,54,58.4]
  const board=createCanvas(1536,Math.ceil(points.length/4)*216),g=board.getContext('2d')
  points.forEach((t,i)=>g.drawImage(frame(Math.round(t*fps)),384*(i%4),216*Math.floor(i/4),384,216))
  fs.writeFileSync(path.join(scratch,'proof.jpg'),board.toBuffer('image/jpeg',94))
  fs.writeFileSync(path.join(output,'Upwrite-60s-Endframe.png'),frame(frames-1).toBuffer('image/png'))
}
async function finish(){
  fs.writeFileSync(path.join(scratch,'concat.txt'),
    starts.map(start=>"file '"+start+".mp4'\nduration 15.000000").join('\n'))
  await run(ff,[...ffOptions,'-f','concat','-safe','0','-i','concat.txt','-i',path.join(output,'Mix.wav'),
    '-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','320k','-video_track_timescale','15360',
    '-t',String(duration),'-movflags','+faststart',path.join(output,'Upwrite-60s.mp4')])
}
async function main([mode='all',argument]){
  if(mode==='proof')return proof()
  if(mode==='segment')return segment(Number(argument))
  if(mode==='finish')return finish()
  if(mode==='sound')return require('./sound.cjs')()
  require('./sound.cjs')()
  await Promise.all(starts.map(start=>run(process.execPath,[__filename,'segment',String(start)])))
  await finish()
}
main(process.argv.slice(2)).catch(error=>{console.error(error);process.exitCode=1})
