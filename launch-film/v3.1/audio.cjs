const fs = require('node:fs')
const path = require('node:path')
const {bus} = require('../v3/studio.cjs')
const {rate, audioOffset, scratch} = require('./timeline.cjs')

function pickup() {
  // Use the original rack and the approved opening's C-sharp harmony.
  const intro = bus(317)
  intro.chord(0, [49,56,63,64], 1.08, .055, .48)
  intro.pluck(.03125, 49, .118, -.03, .47, .73)
  intro.pluck(.4375, 61, .101, -.21, .39, .93)
  intro.pluck(.8125, 68, .073, .16, .29, .64)
  intro.pluck(1.4375, 73, .068, .08, .31, .52)
  intro.delay(.078, .16, .11)

  const count = audioOffset + 4096
  const wav = Buffer.alloc(44 + count * 6)
  wav.write('RIFF',0)
  wav.writeUInt32LE(wav.length - 8, 4)
  wav.write('WAVEfmt ',8)
  wav.writeUInt32LE(16,16)
  wav.writeUInt16LE(1,20)
  wav.writeUInt16LE(2,22)
  wav.writeUInt32LE(rate,24)
  wav.writeUInt32LE(rate*6,28)
  wav.writeUInt16LE(6,32)
  wav.writeUInt16LE(24,34)
  wav.write('data',36)
  wav.writeUInt32LE(count * 6, 40)
  const ramp = 215
  const fadeEnd = audioOffset - 2048
  for (let sample = 0; sample < fadeEnd; sample++) {
    const tail = Math.min(1, (fadeEnd - sample) / 6900)
    const gain = 1.35 * tail * tail * Math.min(1,sample / ramp)
    for (const [channel, data] of [intro.l, intro.r].entries()) {
      const index = 44 + 6 * sample + channel * 3
      wav.writeIntLE(Math.round(data[sample] * gain * 8388607), index, 3)
    }
  }
  fs.writeFileSync(path.join(scratch,'pickup.wav'),wav)
}

function packets(buffer) {
  const result = []
  for (let p = 0; p < buffer.length;) {
    if (buffer[p] !== 255 || (buffer[p + 1] & 240) !== 240) throw Error('Invalid AAC ADTS sync')
    const end = p + (((buffer[p + 3] & 3) << 11) | (buffer[p + 4] << 3) | (buffer[p + 5] >> 5))
    if (end < p + 7 || end > buffer.length) throw Error('Invalid AAC ADTS packet length')
    result.push(buffer.subarray(p,end))
    p = end
  }
  return result
}

function splice() {
  const head = packets(fs.readFileSync(path.join(scratch,'pickup.aac')))
  const old = packets(fs.readFileSync(path.join(scratch,'approved.aac')))
  // Keep V3's priming packet as well as all its audible packets. Encoding the
  // pickup without perceptual noise substitution preserves the decoder's
  // noise state at the start of the approved stream.
  const newIndex = audioOffset / 1024
  if (!Number.isInteger(newIndex) || head.length <= newIndex || old.length === 0) {
    throw Error('AAC splice is off the packet grid')
  }
  fs.writeFileSync(path.join(scratch,'joined.aac'), Buffer.concat([
    ...head.slice(0,newIndex), ...old
  ]))
}
module.exports = {pickup, splice, packets}
