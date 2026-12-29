const path=require('node:path'),fs=require('node:fs')
const score=require('./score.cjs'),effects=require('./effects.cjs')
const {output,rate,beat}=require('./timeline.cjs')
const {wave,size}=require('./studio.cjs')
// Soft bus compression with a stereo-linked ceiling. Retain the same gain
// envelope on both buses so the 24-bit stems add back to the delivered mix.
function sound(){
  const {rhythm,synth}=score(),{sum:fx,cueSheet}=effects()
  const mixL=new Float32Array(size),mixR=new Float32Array(size)
  let peak=0,power=0
  for(let i=0;i<size;i++){
    const at=i/(rate*beat),phase=at%1
    const side=1-.27*Math.exp(-phase*7)
    const env=Math.min(1,i/75,(size-i)/(.62*rate))
    for(const ch of ['l','r']){
      synth[ch][i]=(synth[ch][i]*side+rhythm[ch][i])*env
      fx[ch][i]*=env
    }
    let l=synth.l[i]+fx.l[i],r=synth.r[i]+fx.r[i]
    power+=l*l+r*r;peak=Math.max(peak,Math.abs(l),Math.abs(r))
  }
  const gain=.156/Math.sqrt(power/(2*size))
  let release=1
  for(let i=0;i<size;i++){
    const l=synth.l[i]+fx.l[i],r=synth.r[i]+fx.r[i]
    const v=Math.max(Math.abs(l),Math.abs(r),Math.abs(synth.l[i]),Math.abs(synth.r[i]),.001)*gain
    const lim=v>.61?(.61+.207*Math.tanh((v-.61)/.207))/v:1
    release=Math.min(lim,release+(1-release)*.0013)
    const k=gain*release
    mixL[i]=l*k;mixR[i]=r*k
    for(const ch of ['l','r']){synth[ch][i]*=k;fx[ch][i]*=k}
  }
  wave('Music',synth.l,synth.r);wave('Interactions',fx.l,fx.r);wave('Mix',mixL,mixR)
  fs.writeFileSync(path.join(output,'Cue-sheet.csv'),'Effect,Beat,Frame,Sample (48 kHz)\r\n'+cueSheet.map(c=>Object.values(c).join(',')).join('\r\n'))
  console.log('Rendered 3 stereo WAVs, '+cueSheet.length+' interaction groups.')
}
if(require.main===module)sound()
module.exports=sound
