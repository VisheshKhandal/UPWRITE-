const {
  C, g, P, seek, flow, box, sheet, layer, fade, line, mark, txt, width,
  light, reveal, lineIn, gradient, icon, createCanvas
} = require('../v3/motion.cjs')
const { preload, frame: approvedFrame } = require('../v3/film.cjs')
const room = require('../v3/environment.cjs')
const { reader } = require('../v3/reading.cjs')
const { offset, step, enter } = require('./timeline.cjs')

const lerp = (a, b, p) => a + (b - a) * p
const progress = (frame, a, b) => Math.max(0, Math.min(1, (frame - a) / (b - a)))
function drift(frame, a, b) {
  const p = progress(frame, a, b)
  return p ** 3 * (10 - 15 * p + 6 * p ** 2)
}

// The approved opening's front cards. Their final trajectories and drawing
// parameters match the V3 opening exactly at the handoff.
const cards = [
  ['StickyNote','Note','Read this after class.','Learning Out Loud',-45,563,-.12,.9,.15,112,-135,52],
  ['Highlighter','Highlight','“Test yourself tomorrow.”','The Science of Memory',1580,856,-.08,1.06,0,98,165,235],
  ['Bookmark','Reading list','Finding the Gaps','Saved for later',383,197,-.103,1,0,87,-185,-226],
  ['BookOpen','Article','Why We Forget','A guide to active recall',1040,28,.048,.9,.61,109,112,-153],
  ['StickyNote','Note','Try this with a friend.','Practice without a script',1933,476,.10,.91,1.16,116,206,44],
  ['Bookmark','Saved','Learning Out Loud','What a listener can teach us',1580,200,.09,1.1,.22,91,151,-214],
  ['Highlighter','Highlight','“Start with one idea.”','Study Notes',1150,1123,.075,1.18,1.68,119,105,136]
]
function titleGeometry(b) {
  // Pre-roll follows the existing phase without advancing V3's story.
  const curve = Math.min(1, Math.max(0,b) / 5)
  return 1 + .048 * curve ** 2 * (3 - 2 * curve)
}
function pages(frame, b) {
  const ask = flow(1.85, 3.08)
  for (const [i, card] of cards.entries()) {
    const [symbol,label,name,body,x,y,r,z,starts,arrives,dx,dy] = card
    const p = drift(frame, arrives, enter.cardsMatch)
    const local = progress(b, starts, starts + 1.34) * 9
    const original = starts === 0 ? 1 : (1 - (1 + local) * Math.exp(-local)) / (1 - 10 * Math.exp(-9))
    const radius = 1 + .10 * ask + .22 * (1 - original) + .025 * Math.sin(b * 1.04 + i)
    layer(p * original * (1 - .65 * ask), 960 + (x - 960) * radius + dx * (1 - p),
      540 + (y - 540) * radius + dy * (1 - p), z * lerp(.92,1,p),
      r + .014 * Math.sin(b + i) + .042 * (1 - p) * Math.sign(dx), () => {
        sheet(-343,-111,686,222,27,gradient(-250,-128,243,170,'#243f35','#101d19'),'#436455',.77)
        icon(symbol,-290,-61,32)
        txt(label,-256,-51,28,500,P.mint)
        txt(name,-306,18,43,600,P.white,'left',-1.7)
        txt(body,-305,72,30,400,P.sage,'left',-.65)
      })
  }
}
function brand(frame) {
  const up = drift(frame, enter.handoff, 119)
  const tile = drift(frame, enter.mark, 50)
  const word = drift(frame, enter.word, enter.lock)
  const fontSize = 155
  const size = 172
  const span = width('Upwrite', fontSize, 's', -7.1)
  const wordX = 209
  const origin = 960 - (wordX + span) / 2
  const alignment = drift(frame,28,46)
  const markCenter = lerp(960 - origin, size / 2, alignment)
  const edge = 1 - drift(frame,47,71)
  layer(1 - up, origin, 526 - 147 * up, 1, 0, () => {
    layer(tile * (1 - .21 * up), markCenter, (1 - tile) * 30, .92 + .08 * tile - .08 * up, 0, () => {
      const sweep = drift(frame, 13, 45)
      const half = size / 2
      light(3, 66, 132, 68, '#030a08', .54)
      g.save()
      g.beginPath()
      g.moveTo(-half - 14, half + 20)
      g.lineTo(lerp(-half - 56,half + 26,sweep),half + 20)
      g.lineTo(lerp(-half - 22,half + 60,sweep),-half - 20)
      g.lineTo(-half - 14,-half - 20)
      g.closePath()
      g.clip()
      box(-half,-half,size,size,size*.226,'#070e0d','#668475',1.6)
      mark(0,0,size)
      fade(.41 * edge, () => line(-57,-half+.7,52,-half+.7,'#b9edda',1.5))
      g.restore()
    })
    reveal(wordX - 11,-103,span + 18,217,word,() => {
      txt('Upwrite',wordX,46 + 12 * (1 - word),fontSize,'s',P.paper,'left',-7.1)
    })
  })
}
function frame(index) {
  if (index >= enter.cardsMatch) return approvedFrame(index - offset)

  const b = Math.max(0, (index - offset) / step)
  seek(b)
  room()
  const merge = drift(index, 87, enter.cardsMatch)
  const glow = drift(index, enter.glow, 49)
  // Let the approved emerald room remain visible around the initial pool of light.
  fade((1 - merge) * (.58 - .17 * glow), () => box(0,0,1920,1080,0,'#030a09'))
  light(884 + 84 * glow, 562 - 75 * glow, 565 + 303 * merge, 349 + 181 * merge,
    '#438164',(.20 + .39 * glow) * (1 - merge),-.11)
  light(507, 229, 751, 225, '#4c9c81', .10 * (1 - merge),-.38)

  pages(index, b)
  const readerProgress = drift(index, 94, 134)
  layer(readerProgress,-191 * (1 - readerProgress),209 * (1 - readerProgress),1,0,reader)

  // At the seam these baselines and type sizes are exactly V3's opening.
  layer(1,960,546 - 77 * flow(1.85, 3.08),titleGeometry(b),0,() => {
    lineIn('You save so much.',0,43,132,drift(index,enter.headline,125),'s',P.paper,'center')
    const t = progress(b, 2.25, 3.37) * 9
    const question = (1 - (1 + t) * Math.exp(-t)) / (1 - 10 * Math.exp(-9))
    lineIn('But how much stays with you?',0,185,97,question,'i',P.mint,'center')
  })
  brand(index)
  return C
}
module.exports = { preload, frame, createCanvas }
