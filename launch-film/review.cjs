const {spawnSync}=require('node:child_process')
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const {output,scratch,binary}=require('./tools.cjs')
const {edit,films,fps,width,height}=require('./timeline.cjs')
function run(app,args){
  let result=spawnSync(binary(app),args,{maxBuffer:96*1024*1024,encoding:'utf8'})
  if(result.status!==0)throw Error(result.error||result.stderr)
  return result
}
function inspect(key){
  let {name,frames,duration}=edit(key),file=path.join(output,name+'.mp4')
  const meta=JSON.parse(run('ffprobe',['-loglevel','error','-show_streams','-of','json',file]).stdout)
  const [v,a]=meta.streams
  assert.equal(v.width,width);assert.equal(v.height,height)
  assert.equal(v.codec_name,'h264');assert.equal(a.codec_name,'aac')
  assert.equal(v.pix_fmt,'yuv420p');assert.equal(v.color_space,'bt709')
  assert.equal(v.avg_frame_rate,fps+'/1');assert.equal(+v.nb_frames,frames)
  assert.equal(+a.sample_rate,48000);assert.equal(a.channels,2)
  assert.ok(Math.abs(+a.duration-duration)<.03)
  const pts=JSON.parse(run('ffprobe',['-v','error','-select_streams','v','-show_entries','packet=pts_time','-of','json',file]).stdout)
    .packets.map(p=>Number(p.pts_time)).sort((a,b)=>a-b)
  assert.equal(pts.length,frames)
  pts.forEach((v,i)=>assert.ok(Math.abs(v-i/fps)<.00001,'Frame '+i+' has timestamp '+v))
  const info=run('ffmpeg',['-hide_banner','-xerror','-i',file,'-vf','blackdetect=d=0.04:pix_th=0.02','-af','ebur128=peak=true','-f','null','-']).stderr
  assert.ok(!info.includes('black_start:'))
  const lufs=info.split('Integrated loudness:').pop().match(/I:\s*([-.\d]+)/)[1]
  const peak=info.split('True peak:').pop().match(/Peak:\s*([-.\d]+)/)[1]
  assert.ok(Number(peak)<-1)
  return {name,frames,duration,dimensions:[width,height],fps,video:v.codec_name,color:v.color_space,audio:a.codec_name,sampleRate:a.sample_rate,channels:a.channels,integratedLUFS:+lufs,truePeakDBTP:+peak,bytes:fs.statSync(file).size}
}
const keys=process.argv.slice(2)
const results=(keys.length?keys:Object.keys(films)).map(inspect)
console.table(results)
fs.writeFileSync(path.join(scratch,'checks.json'),JSON.stringify(results,null,2))
