const fs=require('node:fs')
const path=require('node:path')
const {bus}=require('../v3/studio.cjs')
const {design}=require('../v3/effects.cjs')
const {output,rate,duration,beat,toBeat,chapters,step}=require('./timeline.cjs')
const samples=rate*duration
const methods=['pluck','chord','bass','kick','tick','snap','event']

// Render on the original synthesizer, in three overlapping windows.
// Scheduling is in score beats. Envelopes and delays retain their seconds.
function timeline(seed){
  const windows=[0,40,80].map((start,i)=>({start,rack:bus(seed+i*313)}))
  const track={}
  for(const name of methods){
    track[name]=(at,...args)=>{
      const window=windows[Math.min(2,Math.floor(at/40))]
      window.rack[name](at-window.start,...args)
    }
  }
  track.noise=windows[0].rack.noise
  track.finish=(space=false)=>{
    const left=new Float32Array(samples),right=new Float32Array(samples)
    for(const {start,rack} of windows){
      if(space){
        rack.delay(.078,.13,.11)
        rack.delay(beat*.75,.15,.17)
      }
      const offset=Math.round(start*beat*rate)
      for(let i=0;i<Math.min(rack.l.length,samples-offset);i++){
        left[offset+i]+=rack.l[i]
        right[offset+i]+=rack.r[i]
      }
    }
    return [left,right]
  }
  return track
}

const voicings=[
  [37,49,56,63,64], [37,49,56,59,63], [33,52,56,59,64], [35,51,54,61,64],
  [40,52,56,59,66], [30,49,57,59,64], [35,51,56,61,66]
]
const order=[0,0,1,2,3,0,4,2,5,3,2,3,1,2,4,0,1,6,3,5,2,4,3,1,0,0,1,0]
function arrange(){
  const synth=timeline(6302), drums=timeline(1984)
  synth.chord(0,[49,56,63,64],2.1,.063,.54)
  synth.pluck(.07,49,.14,-.08,.65,.67)
  synth.pluck(.72,61,.126,-.21,.48,.84)
  synth.pluck(1.58,68,.086,.26,.37,.76)
  synth.pluck(2.65,73,.102,0,.5,.59)

  order.forEach((chord,index)=>{
    const t=index*4
    if(t>=100)return
    const [bass,...notes]=voicings[chord]
    const gentle=t<16 || t===52 || t===68 || t===96
    const pulse=t>=16&&t<=92&&t!==52&&t!==68
    if(t>=4){
      synth.chord(t+.025,notes,gentle?1.6:1.15,gentle?.063:.05,gentle?.53:.85)
      synth.bass(t,bass,.79,gentle?.67:.78)
      if(pulse) {
        synth.bass(t+1.5,bass,.61,.62)
        synth.bass(t+2.76,bass+12,.39,.46)
      }
      const phrase=gentle?[.75,2.5,3.25]:[.25,1,1.75,2.5,3.25,3.75]
      const path=gentle?[1,2,0]:[0,1,3,2,0,1]
      phrase.forEach((p,j)=>{
        synth.pluck(t+p,notes[path[j]]+(j%3===0?12:0),j===0?.074:.052,
          .38*Math.sin(j*1.69+index),gentle?.42:.30,.90)
      })
    }
    for(const p of (pulse?[0,1.5,2.5]:t<12?[2.5]:[0])){
      drums.kick(t+p,pulse?.76:.49)
    }
    if(pulse){
      drums.snap(t+1,.45)
      drums.snap(t+3,.51)
      for(const p of [.5,1.75,2,3.5,3.78])drums.tick(t+p,p===3.5?.075:.044,p%1?.27:-.23,.067)
    }
  })
  for(const [source,note] of [[5,64],[9,66],[14.5,76],[21,66],[26,68],[31,71],[40,68],[44,73],[51,76],[53,68]]){
    synth.pluck(toBeat(source),note,.087,.21,.6,1.04)
  }
  synth.chord(53,[52,56,59,64,71],1.95,.075,.85)
  synth.chord(69,[49,56,61,64],1.55,.072,.70)
  synth.chord(88,[49,56,64,68],1.35,.071,.62)
  synth.chord(100,[49,56,63,64],2.64,.076,.60)
  drums.kick(100,.65)
  synth.bass(100,37,2,.75)
  synth.pluck(101,73,.070,.14,.79,.43)
  synth.chord(104.5,[49,56,63,64],2.3,.053,.55)
  for(const [t,n] of [[104.5,68],[105.5,73],[107,76],[109,73]]){
    synth.pluck(t,n,.047,.14,.78,.54)
  }
  return {harmonic:synth.finish(true),rhythm:drums.finish()}
}

function interactionTrack(){
  const fx=timeline(902)
  const mapped={}
  for(const name of methods)mapped[name]=(at,...args)=>fx[name](toBeat(at),...args)
  mapped.noise=fx.noise
  const cues=design(mapped)
  for(const [, ,draw] of cues)draw()
  fs.writeFileSync(path.join(output,'Cue-sheet.csv'),
    'Interaction,Seconds,Frame,Sample\n'+cues.map(([name,at])=>{
      const seconds=toBeat(at)*beat
      return [name,seconds.toFixed(6),Math.round(toBeat(at)*step),Math.round(seconds*rate)].join(',')
    }).join('\n')+'\n')
  return fx.finish(true)
}

function save(name,data){
  const wav=Buffer.alloc(44+samples*6)
  wav.write('RIFF',0); wav.writeUInt32LE(wav.length-8,4)
  wav.write('WAVEfmt ',8); wav.writeUInt32LE(16,16)
  wav.writeUInt16LE(1,20); wav.writeUInt16LE(2,22)
  wav.writeUInt32LE(rate,24); wav.writeUInt32LE(rate*6,28)
  wav.writeUInt16LE(6,32); wav.writeUInt16LE(24,34)
  wav.write('data',36); wav.writeUInt32LE(samples*6,40)
  for(let i=0;i<samples;i++){
    wav.writeIntLE(Math.round(data[0][i]*8388607),44+i*6,3)
    wav.writeIntLE(Math.round(data[1][i]*8388607),47+i*6,3)
  }
  fs.writeFileSync(path.join(output,name+'.wav'),wav)
}

function renderSound(){
  const {harmonic,rhythm}=arrange()
  const fx=interactionTrack()
  const mix=[new Float32Array(samples),new Float32Array(samples)]
  let energy=0
  for(let i=0;i<samples;i++){
    const seconds=i/rate, phase=seconds/beat%1
    const fade=Math.min(1,i/150,(samples-i)/(rate*1.13))
    for(let ch=0;ch<2;ch++){
      harmonic[ch][i]=(harmonic[ch][i]*(1-.19*Math.exp(-phase*7))+rhythm[ch][i]) * fade
      fx[ch][i]*=.68*fade
      mix[ch][i]=harmonic[ch][i]+fx[ch][i]
      energy+=mix[ch][i]**2
    }
  }
  const gain=.147/Math.sqrt(energy/(samples*2))
  let trim=1
  for(let i=0;i<samples;i++){
    const peak=gain*Math.max(Math.abs(mix[0][i]),Math.abs(mix[1][i]),.0001)
    const clean=peak>.57?(.57+.19*Math.tanh((peak-.57)/.19))/peak:1
    trim=Math.min(clean,trim+.0017*(1-trim))
    for(let ch=0;ch<2;ch++){
      harmonic[ch][i]*=gain*trim
      fx[ch][i]*=gain*trim
      mix[ch][i]=harmonic[ch][i]+fx[ch][i]
    }
  }
  save('Music',harmonic)
  save('Interactions',fx)
  save('Mix',mix)
}
module.exports=renderSound
if(require.main===module)renderSound()
