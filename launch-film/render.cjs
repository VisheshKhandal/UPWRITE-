const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events')
const {output,scratch,binary}=require('./tools.cjs')
const {edit,fps,width,height}=require('./timeline.cjs')
const {C,preload,seek,createCanvas}=require('./stage.cjs')
const world=require('./world.cjs'),opening=require('./opening.cjs'),{reader}=require('./reader.cjs')
const {synthesis}=require('./synthesis.cjs'),deck=require('./deck.cjs'),writing=require('./writing.cjs'),brand=require('./brand.cjs')
function frame(t){
  seek(t);world()
  if(t<7.25)opening()
  if(t>4.25&&t<13.58)reader()
  if(t>=12.46&&t<20.25)synthesis()
  if(t>16.68&&t<=25.68)deck()
  if(t>24.87&&t<33.4)writing()
  if(t>32.27)brand()
}
function proof(times){
  const thumb=createCanvas(576*3,324*Math.ceil(times.length/3)),ctx=thumb.getContext('2d')
  ctx.imageSmoothingQuality='high'
  times.forEach((t,i)=>{
    frame(t)
    ctx.drawImage(C,i%3*576,Math.floor(i/3)*324,576,324)
    if(t===37)fs.writeFileSync(path.join(output,'Upwrite-Endframe.png'),C.toBuffer('image/png'))
  })
  fs.writeFileSync(path.join(scratch,'proof.jpg'),thumb.toBuffer('image/jpeg',95))
}
async function segment(key,from,to){
  const cut=edit(key)
  const file=path.join(scratch,key+'-'+from+'.mp4')
  const ff=spawn(binary('ffmpeg'),['-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgba',
    '-s',width+'x'+height,'-r',String(fps),'-i','pipe:0','-c:v','libx264','-preset','veryfast',
    '-crf','14','-pix_fmt','yuv420p','-threads','3','-g','120','-vf','scale=out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,setsar=1',
    '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-an',file],{stdio:['pipe','inherit','inherit']})
  const complete=once(ff,'close')
  for(let i=from;i<to;i++){
    frame(cut.time(i))
    if(!ff.stdin.write(Buffer.from(C.data())))await once(ff.stdin,'drain')
    if(i%240===0)console.log(key,i,cut.frames,new Date().toISOString())
  }
  ff.stdin.end()
  if((await complete)[0]!==0)throw Error('Encoding failed')
  console.log(file)
}
async function render(key,mode){
  const cut=edit(key)
  const breaks=key==='film'?[0,750,1500,cut.frames]:key==='cut'?[0,450,cut.frames]:[0,cut.frames]
  const starts=breaks.slice(0,-1)
  if(!['mux','reuse'].includes(mode))await Promise.all(starts.map(async(start,i)=>{
    const child=spawn(process.execPath,[__filename,'segment',key,String(start),String(breaks[i+1])],{stdio:'inherit'})
    if((await once(child,'close'))[0])throw Error('Segment failed')
  }))
  if(mode==='silent')return
  const track=mode==='reuse'?path.join(key==='film'?output:scratch,cut.name+'.wav'):require('./sound.cjs')(cut)
  const list=path.join(scratch,key+'.txt')
  fs.writeFileSync(list,starts.map(i=>"file '"+key+"-"+i+".mp4'").join('\n'))
  const ff=spawn(binary('ffmpeg'),['-loglevel','error','-y','-f','concat','-safe','0','-i',path.basename(list),'-i',track,
    '-c:v','copy','-c:a','aac','-b:a','256k','-movflags','+faststart','-t',String(cut.duration),path.join(output,cut.name+'.mp4')],{cwd:scratch,stdio:'inherit'})
  if((await once(ff,'close'))[0])throw Error('Mux failed')
}
async function main(){
  let [key='proof',...args]=process.argv.slice(2)
  if(key==='proof'||key==='segment')await preload()
  if(key==='segment')return segment(args[0],Number(args[1]),Number(args[2]))
  if(key==='proof')proof(args.length?args.map(Number):[.9,2.7,5.26,7.9,9.42,12,13.57,15.62,16.86,18.72,21.41,23.77,26.44,29.43,31.51,33.29,34,37])
  else await render(key,args[0])
}
main().catch(e=>{console.error(e);process.exit(1)})
