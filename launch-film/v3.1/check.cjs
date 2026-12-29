const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const {spawnSync} = require('node:child_process')
const assert = require('node:assert/strict')
const {binary} = require('../tools.cjs')
const {baseline,output,scratch,frames,fps,rate,samplesPerFrame,videoSourceJoin,videoJoin,audioOffset} = require('./timeline.cjs')
const {packets} = require('./audio.cjs')

function run(tool,args) {
  const result = spawnSync(binary(tool),args,{encoding:'utf8',maxBuffer:16*1024*1024})
  if (result.status !== 0) throw Error(result.stderr || result.error)
  return result
}
const old = path.join(baseline,'Upwrite-V3.mp4')
const film = path.join(output,'Upwrite-V3.1.mp4')
function videoHashes(file) {
  return run('ffmpeg',['-v','error','-xerror','-threads','6','-i',file,
    '-map','0:v:0','-an','-f','framemd5','-']).stdout.trim().split(/\r?\n/)
    .filter(line => line && !line.startsWith('#')).map(line => line.split(',').map(v => v.trim()))
}
function decode(file,name) {
  const fileOut = path.join(scratch,name+'.f32')
  run('ffmpeg',['-v','error','-xerror','-y','-i',file,'-map','0:a:0','-c:a','pcm_f32le','-f','f32le',fileOut])
  return fs.readFileSync(fileOut)
}
function compare() {
  const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
  const streams = JSON.parse(run('ffprobe',['-v','error','-show_streams','-of','json',film]).stdout).streams
  const [video,audio] = streams
  assert.equal(video.width,1920)
  assert.equal(video.height,1080)
  assert.equal(video.codec_name,'h264')
  assert.equal(video.pix_fmt,'yuv420p')
  assert.equal(video.color_space,'bt709')
  assert.equal(video.avg_frame_rate,'60/1')
  assert.equal(video.start_pts,0)
  assert.equal(audio.codec_name,'aac')
  assert.equal(audio.start_pts,0)
  assert.equal(Number(audio.sample_rate),rate)
  assert.equal(audio.channels,2)
  // Packet timestamps for this file's 1/15360 base are exact multiples of 256 ticks.
  assert.equal(video.time_base,'1/15360')
  const pts = JSON.parse(run('ffprobe',['-v','error','-select_streams','v:0','-show_packets',
    '-show_entries','packet=pts','-of','json',film]).stdout).packets.map(v=>v.pts).sort((a,b)=>a-b)
  assert.equal(pts.length,frames)
  pts.forEach((t,i) => assert.equal(t,i*256,'Video packet timestamp at frame '+i))
  const oldFrames = videoHashes(old)
  const newFrames = videoHashes(film)
  assert.equal(newFrames.length,frames)
  assert.equal(newFrames.length - videoJoin,oldFrames.length - videoSourceJoin)
  for (let i = videoJoin; i < frames; i++) {
    assert.equal(newFrames[i][5],oldFrames[i - videoJoin + videoSourceJoin][5],'Protected frame '+i)
  }
  const origAudio = decode(old,'approved')
  const newAudio = decode(film,'v31')
  assert.equal(newAudio.length - origAudio.length,audioOffset*8,'Decoded stereo sample offset')
  const from = videoSourceJoin * samplesPerFrame * 8
  const by = audioOffset * 8
  const exactAudio = origAudio.subarray(from).equals(newAudio.subarray(from + by))
  assert.ok(exactAudio,'Protected decoded audio differs')
  assert.ok(origAudio.equals(newAudio.subarray(by)), 'Approved audio differs after the two-beat pickup')
  for (const [name,file] of [['qa-old',old],['qa-new',film]]) {
    run('ffmpeg',['-v','error','-y','-i',file,'-map','0:a:0','-c:a','copy','-f','adts',path.join(scratch,name+'.aac')])
  }
  const oldPackets = packets(fs.readFileSync(path.join(scratch,'qa-old.aac')))
  const newPackets = packets(fs.readFileSync(path.join(scratch,'qa-new.aac'))).slice(audioOffset/1024)
  assert.equal(oldPackets.length,newPackets.length)
  oldPackets.forEach((p,i)=>assert.ok(p.equals(newPackets[i]),'Protected AAC packet '+i))
  const log = run('ffmpeg',['-hide_banner','-nostats','-i',film,'-vf','scale=320:180,blackdetect=d=0.016:pix_th=0.02',
    '-af','ebur128=peak=true','-f','null','-']).stderr
  assert.ok(!log.includes('black_start:'))
  const truePeak = +log.split('True peak:').pop().match(/Peak:\s*([-.\d]+)/)[1]
  assert.ok(truePeak < -.9)
  const report = {
    durationSeconds:frames/fps, resolution:[1920,1080], fps, frames,
    verifiedFrameTimestamps:pts.length, offsetFrames:videoJoin-videoSourceJoin,
    baselineJoinFrame:videoSourceJoin, v31JoinFrame:videoJoin,
    identicalProtectedFrames:frames-videoJoin, identicalApprovedAacPackets:oldPackets.length,
    protectedAudioSamplesPerChannel:(origAudio.length-from)/8, decodedAudioBitExact:exactAudio,
    identicalApprovedDecodedSamplesPerChannel:origAudio.length/8, truePeakDbtp:truePeak,
    approvedVideoSha256:hash(old), approvedSourceArchiveSha256:hash(path.join(baseline,'Upwrite-V3-Source.zip'))
  }
  fs.writeFileSync(path.join(output,'QA.json'),JSON.stringify(report,null,2)+'\n')
  console.log(report)
}
compare()
