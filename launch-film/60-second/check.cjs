const fs=require('node:fs')
const path=require('node:path')
const {spawnSync}=require('node:child_process')
const assert=require('node:assert/strict')
const {binary}=require('../tools.cjs')
const {output,scratch,frames,fps,rate,duration}=require('./timeline.cjs')

function run(tool,args){
  const result=spawnSync(binary(tool),args,{encoding:'utf8',maxBuffer:32*1024*1024})
  if(result.status!==0)throw Error(result.stderr||result.error)
  return result.stdout||result.stderr
}
const file=path.join(output,'Upwrite-60s.mp4')
const {streams,format}=JSON.parse(run('ffprobe',['-v','error','-show_streams','-show_format','-of','json',file]))
const [video,audio]=streams
assert.equal(Number(format.duration),duration)
assert.equal(Number(video.duration),duration)
assert.equal(Number(audio.duration),duration)
assert.equal(+video.nb_frames,frames)
assert.equal(video.avg_frame_rate,fps+'/1')
assert.equal(video.codec_name,'h264')
assert.deepEqual([video.width,video.height],[1920,1080])
assert.equal(video.color_space,'bt709')
assert.equal(video.pix_fmt,'yuv420p')
assert.equal(audio.codec_name,'aac')
assert.equal(+audio.sample_rate,rate)
assert.equal(audio.channels,2)

const times=JSON.parse(run('ffprobe',['-v','error','-select_streams','v:0','-show_entries','packet=pts','-of','json',file]))
  .packets.map(p=>p.pts).sort((a,b)=>a-b)
assert.equal(times.length,frames)
assert.equal(video.time_base,'1/15360')
times.forEach((t,i)=>assert.equal(t,i*256,'Unexpected timestamp at frame '+i))

const log=run('ffmpeg',['-hide_banner','-nostats','-xerror','-threads','6','-i',file,
  '-vf','scale=320:180,blackdetect=d=0.04:pix_th=0.015','-af','ebur128=peak=true','-f','null','-'])
assert.ok(!log.includes('black_start:'))
const loudness=+log.split('Integrated loudness:').pop().match(/I:\s*([-.\d]+)/)[1]
const peak=+log.split('True peak:').pop().match(/Peak:\s*([-.\d]+)/)[1]
assert.ok(peak<=-1)
const cueSheet=fs.readFileSync(path.join(output,'Cue-sheet.csv'),'utf8').trim().split(/\r?\n/).slice(1)
let maxCueError=0
for(const line of cueSheet){
  const [, ,frame,sample]=line.split(',')
  maxCueError=Math.max(maxCueError,Math.abs(+frame/fps-+sample/rate))
}
assert.ok(maxCueError<=.5/fps+.5/rate)

const stems=['Mix','Music','Interactions'].map(name=>fs.readFileSync(path.join(output,name+'.wav')))
assert.ok(stems.every(wav=>wav.length===duration*rate*6+44))
let stemError=0
for(let i=44;i<stems[0].length;i+=3){
  stemError=Math.max(stemError,Math.abs(stems[0].readIntLE(i,3)-stems[1].readIntLE(i,3)-stems[2].readIntLE(i,3)))
}
assert.ok(stemError<=2)
const report={durationSeconds:duration,frames,fps,resolution:[1920,1080],video:'H.264 BT.709',audio:'AAC-LC stereo at 48 kHz',
  verifiedFrameTimestamps:times.length,blackIntervalsDetected:0,integratedLUFS:loudness,truePeakDBTP:peak,
  synchronizedInteractionGroups:cueSheet.length,maxCueToFrameErrorMs:+(maxCueError*1000).toFixed(3),
  maxStemDifferenceIn24BitSteps:stemError}
fs.writeFileSync(path.join(output,'QA.json'),JSON.stringify(report,null,2)+'\n')
console.log(report)
