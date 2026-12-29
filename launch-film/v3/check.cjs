const {spawnSync}=require('node:child_process')
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const {binary}=require('../tools.cjs')
const {output,rate,frames,duration,fps,name}=require('./timeline.cjs')
function run(tool,args){
  const p=spawnSync(binary(tool),args,{encoding:'utf8',maxBuffer:32*1024*1024})
  if(p.status!==0)throw Error(p.error||p.stderr)
  return p
}
function inspect(fileName,master){
  const file=path.join(output,fileName)
  const probe=opts=>JSON.parse(run('ffprobe',['-v','error',...opts,'-of','json',file]).stdout)
  const [v,a]=probe(['-show_streams']).streams
  assert.equal(v.width,1920);assert.equal(v.height,1080)
  assert.equal(v.codec_name,master?'prores':'h264')
  assert.equal(v.pix_fmt,master?'yuv422p10le':'yuv420p')
  assert.equal(v.color_space,'bt709')
  assert.equal(+v.nb_frames,frames);assert.equal(v.avg_frame_rate,fps+'/1')
  assert.equal(a.codec_name,master?'pcm_s24le':'aac')
  assert.equal(a.channels,2);assert.equal(+a.sample_rate,rate)
  assert.ok(Math.abs(+a.duration-duration)<.002)
  const pts=probe(['-select_streams','v','-show_entries','packet=pts_time']).packets.map(p=>Number(p.pts_time)).sort((a,b)=>a-b)
  assert.equal(pts.length,frames)
  pts.forEach((p,i)=>assert.ok(Math.abs(p-i/fps)<.000001,'PTS at '+i+' = '+p))
  const log=run('ffmpeg',['-hide_banner','-nostats','-xerror','-threads','6','-i',file,
    '-vf','scale=320:180,blackdetect=d=0.015:pix_th=0.02','-af','ebur128=peak=true','-f','null','-']).stderr
  assert.ok(!log.includes('black_start:'))
  const lufs=+log.split('Integrated loudness:').pop().match(/I:\s*([-.\d]+)/)[1]
  const truePeak=+log.split('True peak:').pop().match(/Peak:\s*([-.\d]+)/)[1]
  assert.ok(truePeak<-.9)
  return {fileName,frames,seconds:+v.duration,fps,resolution:[v.width,v.height],video:v.codec_name,
    profile:v.profile,pixelFormat:v.pix_fmt,colorSpace:v.color_space,audio:a.codec_name,rate,
    channels:2,integratedLUFS:lufs,truePeakDBTP:truePeak,bytes:fs.statSync(file).size}
}
const files=[inspect(name+'.mp4',false),inspect(name+'-Master.mov',true)]
const [mix,music,fx]=['Mix','Music','Interactions'].map(n=>fs.readFileSync(path.join(output,n+'.wav')))
assert.equal(mix.length,Math.round(duration*rate)*6+44)
let err=0
for(let i=44;i<mix.length;i+=3)err=Math.max(err,Math.abs(mix.readIntLE(i,3)-music.readIntLE(i,3)-fx.readIntLE(i,3)))
assert.ok(err<=2)
const solos=fs.readdirSync(path.join(output,'Effects')).filter(n=>n.endsWith('.wav'))
assert.equal(solos.length,23)
for(const file of solos){
  const data=fs.readFileSync(path.join(output,'Effects',file))
  assert.equal(data.readUInt32LE(24),rate)
  assert.equal(data.readUInt16LE(34),24)
  assert.ok(data.length>44&&data.subarray(44).some(v=>v!==0))
}
fs.writeFileSync(path.join(output,'QA.json'),JSON.stringify({files,soloCues:solos.length,maxStemDifferenceIn24BitSteps:err},null,2))
console.table(files)
