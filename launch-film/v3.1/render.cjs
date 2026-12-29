const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')
const { once } = require('node:events')
const { binary } = require('../tools.cjs')
const { fps, rate, videoJoin, videoSourceJoin, baseline, output, scratch } = require('./timeline.cjs')
const { frame, preload, createCanvas } = require('./opening.cjs')
const { pickup, splice } = require('./audio.cjs')

for (const dir of [output,scratch]) fs.mkdirSync(dir,{recursive:true})
const ff = binary('ffmpeg')
const approved = path.join(baseline,'Upwrite-V3.mp4')
const color = ['-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709']
const base = ['-hide_banner','-loglevel','error','-y']

async function command(args) {
  const child = spawn(ff,[...base,...args],{cwd:scratch,stdio:'inherit'})
  const [exit] = await once(child,'close')
  if (exit !== 0) throw Error('FFmpeg export failed')
}
async function proof() {
  await preload()
  const t = [0,.25,.46,.68,.88,1.06,1.35,1.58,1.76,1.91,2.04,2.23,2.32,2.35,2.60,3.08]
  const board = createCanvas(1536,864)
  const context = board.getContext('2d')
  t.forEach((s,i) => context.drawImage(frame(Math.round(s*fps)),384*(i%4),216*Math.floor(i/4),384,216))
  fs.writeFileSync(path.join(scratch,'opening.jpg'),board.toBuffer('image/jpeg',94))
}
async function picture() {
  await preload()
  const child = spawn(ff,[...base,'-f','rawvideo','-s','1920x1080','-r',String(fps),
    '-pix_fmt','rgba','-i','pipe:0','-an',
    '-vf','scale=out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,setsar=1',
    '-c:v','libx264','-preset','veryfast','-threads','7','-crf','13','-pix_fmt','yuv420p',
    ...color,'-g','120','-video_track_timescale','15360','opening.mp4'],
  {cwd:scratch,stdio:['pipe','inherit','inherit']})
  const closed = once(child,'close')
  for (let i=0;i<videoJoin;i++) {
    if (!child.stdin.write(Buffer.from(frame(i).data()))) await once(child.stdin,'drain')
  }
  child.stdin.end()
  if ((await closed)[0] !== 0) throw Error('Opening encode failed')
}
async function finish() {
  pickup()
  await command(['-i','pickup.wav','-c:a','aac','-aac_pns','0','-b:a','320k','-f','adts','pickup.aac'])
  await command(['-i',approved,'-map','0:a:0','-c:a','copy','-f','adts','approved.aac'])
  splice()
  await command(['-ss',String(videoSourceJoin/fps),'-i',approved,'-map','0:v:0','-an','-c:v','copy',
    '-video_track_timescale','15360','tail.mp4'])
  fs.writeFileSync(path.join(scratch,'video.txt'),
    "file 'opening.mp4'\nduration " + (videoJoin/fps).toFixed(6) + "\nfile 'tail.mp4'\n")
  await command(['-f','concat','-safe','0','-i','video.txt','-itsoffset',(-1024/rate).toFixed(9),'-i','joined.aac',
    '-map','0:v:0','-map','1:a:0','-c','copy','-bsf:a','aac_adtstoasc',
    '-video_track_timescale','15360','-use_editlist','1','-avoid_negative_ts','disabled',
    '-movflags','+faststart',path.join(output,'Upwrite-V3.1.mp4')])
}
async function main(mode) {
  if (mode === 'proof') return proof()
  if (mode !== 'finish') await picture()
  await finish()
}
main(process.argv[2]).catch(error => { console.error(error); process.exitCode=1 })
