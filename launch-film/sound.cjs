// Original, sample-free stereo score. All pitches are MIDI numbers.
// Piano partials, bowed pad, paper friction and clicks share the edit map.
const fs=require('node:fs'),path=require('node:path')
const {output,scratch}=require('./tools.cjs')
const {beats:B}=require('./timeline.cjs')
const sr=48000,tau=Math.PI*2,sin=Math.sin,exp=Math.exp,hz=n=>440*2**((n-69)/12)
function mix(cut){
  const n=Math.round(cut.duration*sr),L=new Float32Array(n),R=new Float32Array(n)
  let seed=15
  function noise(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1}
  function voice(start,length,pan,vol,sample){
    const a=Math.round(start*sr),b=Math.min(n-a,Math.floor(length*sr)),l=vol*Math.sqrt(1-pan),r=vol*Math.sqrt(1+pan)
    for(let j=0;j<b;j++){
      const t=j/sr,v=sample(t)*Math.min(1,(b-j)/1320)
      if(a+j>=0){L[a+j]+=v*l;R[a+j]+=v*r}
    }
  }
  function piano(at,note,vol=.1,pan=0,len=2.2){
    const f=tau*hz(note)
    let key=0
    voice(at,len*1.65,pan,vol,t=>{
      const x=f*t,v=exp(-3*t/len)
      key=.83*key+.17*noise()
      return (1-exp(-t*320))*v*(.6*sin(x)+.32*sin(x*1.0019)+.42*sin(x*2.001)*v+.19*sin(x*3.004)*v*v+
        .11*sin(x*4.009)*v*v+.09*sin(x*5.019)*v*v*v+
        (.085*sin(x*6.033)+.075*sin(x*7.044)+.05*sin(x*9.099)+.52*key)*exp(-t*16))
    })
  }
  function bow(at,note,vol,len,pan){
    const f=tau*hz(note)
    voice(at,len,pan,vol,t=>{
      const x=f*t,curve=sin(Math.PI*t/len)**1.6
      return curve*(.55*sin(x+.17*sin(13*t))+.3*sin(x*.996)+.25*sin(x*1.003)+.16*sin(2*x+.4*sin(3*t)))
    })
  }
  function paper(at,dur,level,pan=0){
    let fast=0,slow=0,lp=0
    voice(at,dur,pan,level*.194,t=>{
      let v=noise();fast+=.26*(v-fast);slow+=.046*(v-slow);lp+=.18*(fast-slow-lp)
      return lp*sin(Math.PI*t/dur)**2*(.81+.19*sin(99*t))
    })
  }
  function tap(at,gain=.09,pitch=1,pan=.12){
    let flick=0
    voice(at,.125,pan,gain*.54,t=>{
      flick=.55*flick+.45*noise()
      return (1-exp(-1700*t))*(.51*sin(tau*pitch*(364*t+1.15*(1-exp(-t*180))))*exp(-88*t)+
       .43*sin(tau*pitch*1231*t)*exp(-220*t)+1.18*flick*exp(-151*t))
    })
  }
  function pulse(at,gain){
    voice(at,.62,0,gain,t=>sin(tau*(54*t+.65*(1-exp(-49*t))))*(1-exp(-199*t))*exp(-10*t))
  }
  const chords=[
    [38,50,57,61,64,66],[33,45,52,59,61,64],[35,47,54,57,62,66],[31,43,50,57,59,62],
    [38,50,54,57,61,64],[40,52,55,59,62,66],[33,45,52,57,59,64],[35,47,54,57,62,66],
    [31,43,50,57,59,62],[38,50,57,61,64,66],[40,52,55,59,62,66],[33,45,52,57,59,64],
    [38,50,57,61,64,66]
  ]
  function bar(at,index,len,energy){
    const notes=chords[index]
    notes.forEach((note,i)=>{
      bow(at-.71+i*.036,note,i===0?.092:.065,len+1.7,(i%2?1:-1)*i*.14)
    })
    piano(at,notes[1],.094,-.11,2.85)
    piano(at+.018,notes[2],.054,.18,2.55)
    if(energy>0){
      pulse(at,.09)
      const pattern=index%2?[3,4,5,2,4,3]:[5,3,4,5,3,2]
      ;[0,.25,.375,.5,.75,.875].forEach((b,j)=>{
        if(energy===1&&j%2)return
        piano(at+len*b+.011*(j%2),notes[pattern[j]],j===0?.076:.043,.32*sin(index+2*j),1.32)
      })
      if(energy===2){
        pulse(at+len*.5,.052);paper(at+.47*len,.16,.042,-.4)
        piano(at+len*.75,notes[2]+12,.031,.4,1.68)
      }
    }
  }
  if(cut.key==='film'){
    bow(-.58,35,.082,5,0);bow(-.3,54,.065,4.9,-.4);bow(-1,61,.047,5.2,.53)
    piano(0,66,.082,-.3,2.9);piano(.72,61,.077,.3);piano(1.57,59,.095,0,3.6)
    ;[4,6.5,9,11.5,14,16.5,19,21.5,24,26.5,29,31,33].forEach((at,i)=>{
      bar(at,i,i<10?2.5:i===12?4:2,i===12?0:i>2&&i<11?2:1)
    })
    ;[[4,69],[4.625,73],[5.25,76],[7.75,71],[9.625,69],[12.125,66],[14,69],[14.94,73],
      [16.9,78],[17.52,76],[18.15,74],[20.25,71],[21.52,69],[22.8,66],[24.02,67],
      [25.25,71],[26.52,73],[27.46,76],[28.08,78],[29.99,76],[31.06,73],[32.05,71]].forEach(([at,note],i)=>
        piano(at,note,.071+.011*Math.cos(i),.27*sin(i*1.7),2.78))
  }else if(cut.key==='cut'){
    ;[0,2.35,4.7,7.05,9.4,11.75].forEach((at,i)=>bar(at,[0,2,3,4,6,12][i],i===5?3:2.35,i===5?0:2))
    ;[69,73,76,71,69,66,69,74].forEach((p,i)=>piano(.07+i*1.39,p,.078,.27*sin(i),2.6))
  }else{
    bar(0,3,1.65,1);bar(1.65,6,1.65,1);bar(3.3,12,2,0)
    piano(.19,71,.082);piano(1.69,73,.087)
  }
  // A small return chamber, different delay lengths on each side.
  for(const [ms,amount] of [[79,.22],[113,.19],[171,.14],[283,.115],[439,.082],[659,.068]]){
    let d=Math.round(ms*48),u=0,v=0
    for(let i=d;i<n;i++){
      u+=.27*(L[i-d]-u);v+=.27*(R[i-d]-v)
      L[i]+=v*amount;R[i]+=u*amount
    }
  }
  const on=(time,fn)=>{let at=cut.cue(time);if(at!==null)fn(at)}
  for(let at of [.18,.42,.81,1.14,3.61,4.34,6.42,12.54,13.76,19.39,24.84,30.04,32.63])
    on(at,t=>paper(t,at<2?.28:.56,at<2?.13:.083,.53*sin(at*3)))
  on(B.select,t=>paper(t,.71,.16,-.13))
  for(let t of [B.highlight,B.note,B.save,B.sourceA,B.sourceB,B.generate,B.good,B.publish])
    on(t,at=>tap(at,.145,.9+.15*sin(t*2),.31*sin(t)))
  for(let [a,b] of [[10.72,11.9],[26.53,28.79]]){
    for(let i=a;i<b;i+=.067+.09*Math.abs(noise()))on(i,t=>tap(t,.046,.68+noise()*.26,noise()*.3))
  }
  on(16.42,t=>{paper(t,.53,.13,-.34);paper(t+.12,.42,.13,.34)})
  on(B.insight,t=>{piano(t,83,.056,.4,2);piano(t+.125,78,.043,-.5,1.61)})
  on(B.flip,t=>{tap(t);paper(t,.42,.24);tap(t+.4,.057,.7)})
  on(29.91,t=>{piano(t,71,.09,-.3);piano(t+.145,76,.072,.3)})
  const brandAt={film:33.13,cut:11.96,bumper:3.29}[cut.key]
  ;[62,69,76,78].forEach((note,i)=>piano(brandAt+[0,.24,.51,.97][i],note,.102-i*.012,.21*sin(i*3.8),3))
  // Leave intersample headroom for AAC and finish the release inside the last frame.
  let sum=0
  for(let i=0;i<n;i++)sum+=L[i]**2+R[i]**2
  const gain=.183/Math.sqrt(sum/(2*n))
  const wave=Buffer.alloc(44+n*4)
  wave.write('RIFF');wave.writeUInt32LE(wave.length-8,4);wave.write('WAVEfmt ',8)
  wave.writeUInt32LE(16,16);wave.writeUInt16LE(1,20);wave.writeUInt16LE(2,22);wave.writeUInt32LE(sr,24)
  wave.writeUInt32LE(sr*4,28);wave.writeUInt16LE(4,32);wave.writeUInt16LE(16,34)
  wave.write('data',36);wave.writeUInt32LE(n*4,40)
  for(let i=0;i<n;i++){
    const level=26700*Math.min(1,i/440,(n-i)/(sr*.62))
    wave.writeInt16LE(Math.round(level*Math.tanh(L[i]*gain)),44+i*4)
    wave.writeInt16LE(Math.round(level*Math.tanh(R[i]*gain)),46+i*4)
  }
  const file=path.join(cut.key==='film'?output:scratch,cut.name+'.wav')
  fs.writeFileSync(file,wave);return file
}
module.exports=mix
