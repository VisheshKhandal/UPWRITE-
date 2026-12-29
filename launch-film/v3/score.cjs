const {beat}=require('./timeline.cjs')
const {bus}=require('./studio.cjs')
// Original 112.5 BPM cue. Narrow pulses open into syncopated, wide stabs.
// Common tones in the upper voices carry across the scene boundaries.
const harmony=[
  [37,49,56,63,64], [37,49,56,59,63], [33,52,56,59,64], [35,51,54,61,64],
  [37,49,56,63,64], [40,52,56,59,66], [30,49,57,59,64], [35,51,54,61,64],
  [33,52,56,59,64], [37,49,56,59,63], [35,51,56,61,66], [30,49,57,59,64],
  [33,52,56,59,64], [35,51,54,61,64], [37,49,56,63,64], [40,52,56,59,66],
  [37,49,56,63,64]
]
module.exports=function score(){
  const rhythm=bus(1984),synth=bus(6302)
  for(let bar=0;bar<16;bar++){
    const t=bar*4,[bass,...c]=harmony[bar]
    const first=bar<2,half=bar===7||bar===14,breakdown=bar===9
    const drive=bar>=4&&bar<14&&!half
    // Negative space ahead of the lift, answer and sonic mark.
    const kicks=first?[0,1.5,3]:half?[0]:breakdown?[0,2.5]:bar%2?[0,1,2,3.25]:[0,1,2,3]
    for(const p of kicks){
      if(t+p>=58||t+p===39)continue
      rhythm.kick(t+p,p===0?.94:.72)
    }
    const bassline=half?[[0,0,.73],[1.5,12,.33]]:
      [[0,0,.72],[.76,12,.21],[1.5,0,.4],[2.01,0,.66],[2.77,7,.19],[3.5,12,.38]]
    for(let [p,k,len] of bassline){
      if(first&&p!==0&&p!==1.5)continue
      if(t+p>=58||t+p>=38.6&&t+p<40)continue
      rhythm.bass(t+p,bass+k,len,k?.61:1)
    }
    if(t<56)for(const p of [1,3]){
      if(half||t+p===39)continue
      rhythm.snap(t+p,first?.39:.76)
    }
    for(let j=0;j<16;j++){
      const at=t+j*.25+(j%2?.018:0)
      if(at>=58||at>29.55&&at<31||at>38.6&&at<40)continue
      if(j%4===2)rhythm.tick(at,.092,Math.sin(j+t)*.36,j===14?.158:.089)
      else if(drive&&(j%4===0||[3,7,13].includes(j)))rhythm.tick(at,.037,j%3?.43:-.36)
      else if(first&&j%4===0)rhythm.tick(at,.056,-.13,.035)
    }
    if(t<56&&!half){
      synth.chord(t+(first?.01:.52),c,first?.56:1,.058,drive?.92:.5)
      if(!first)synth.chord(t+2.53,c,.56,.049,.7)
    }
    if(t>=58)continue
    const phrase=first?[0,.5,1.5,2.25,3.5]:half?[0,.5,1.25]:bar%2?
      [.25,.75,1.5,2,2.75,3.25,3.5]:[0,.5,1.25,1.75,2.5,3,3.75]
    const order=bar%2?[1,2,0,1,3,0,1]:[0,1,3,1,2,1,0]
    phrase.forEach((p,i)=>{
      if(t+p>=58||t+p>=38.8&&t+p<40)return
      const octave=(i===3||drive&&i===0)&&bar>1?12:0
      synth.pluck(t+p,c[order[i]]+octave,i%3===0?.081:.059,.48*Math.sin(1.9*i+t),.235,.97)
    })
  }
  for(const [t,key] of [[6,61],[9,64],[16,68],[21,66],[26,68],[31,71],[36,68],[40,66],[44,69],[51,68],[53,66]]){
    synth.pluck(t,key,.075,.18,.39,1.5)
    synth.pluck(t+.26,key-12,.048,-.39,.33,.6)
  }
  // The merged excerpt opens the registers, the writing passage doubles the pulse.
  synth.chord(31,[52,56,59,64,71],1.22,.073,1.1)
  rhythm.kick(31,.9);rhythm.bass(31,33,.82,.95)
  for(let i=0;i<14;i++){
    const p=44.25+i*.5
    synth.pluck(p,harmony[Math.floor(p/4)][1+i%3]+12,.039,i%2?.65:-.65,.178,.61)
  }
  // Make space for the three-note ident. Retain a pulse under the CTA.
  rhythm.kick(58,.86);rhythm.bass(58,37,1.56,.96)
  synth.chord(58,[49,56,63,64],1.63,.061,.71)
  for(let j=0;j<7;j++){
    rhythm.tick(60.5+j*.5,.058*(1-j/8),.2,.093)
    synth.pluck(60.5+j*.5,[56,61,63,56,64,63,61][j],.064-j*.006,.29,.36,.62)
  }
  rhythm.kick(61,.62);rhythm.bass(61,37,1.25,.75)
  synth.chord(61,[49,56,59,64],1.38,.048,.42)
  synth.chord(64,[49,56,63,64],1.98,.037,.29)
  rhythm.bass(64,37,2,.51)
  synth.delay(beat*.75,.2,.22);synth.delay(.047,.11,.08)
  return {rhythm,synth}
}
