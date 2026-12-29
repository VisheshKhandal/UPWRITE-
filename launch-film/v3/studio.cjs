// Deterministic offline instrument rack. Musical positions use quarter notes,
// acoustic envelopes use seconds. No files, sample packs or system audio.
const fs=require('node:fs'),path=require('node:path')
const {output,rate,beat,total}=require('./timeline.cjs')
const tau=Math.PI*2,{sin,cos,exp,tanh,min,max}=Math
const size=Math.round(rate*beat*total),hz=key=>440*2**((key-69)/12)
function bus(seed){
  const l=new Float32Array(size),r=new Float32Array(size)
  const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1}
  function event(at,sec,gain,pan,sample){
    const start=Math.round(at*rate*beat),n=min(size-start,Math.round(sec*rate))
    const left=gain*Math.sqrt(1-pan),right=gain*Math.sqrt(1+pan)
    for(let i=0;i<n;i++){
      const y=sample(i/rate,i)*min(1,i/26,(n-i)/min(520,n*.22))
      if(start+i>=0){l[start+i]+=y*left;r[start+i]+=y*right}
    }
  }
  function kick(at,amp=1){
    let air=0
    event(at,.41,.49*amp,0,t=>{
      air+=.42*(noise()-air)
      const phase=tau*(51.91*t+1.43*(1-exp(-t*58))+.21*(1-exp(-t*680)))
      return tanh(1.7*sin(phase)*exp(-t*11.6)+air*.49*exp(-t*329))*.89
    })
  }
  function bass(at,n,len,amp=1){
    const w=tau*hz(n)
    event(at,len*beat,.255*amp,0,t=>{
      const phase=w*t+.071*(1-exp(-65*t))
      const body=sin(phase+.28*exp(-24*t)*sin(2*phase))+.29*sin(phase*2)+.115*sin(phase*3)
      return tanh(1.25*body)*(1-exp(-140*t))*exp(-t*2.3)*min(1,(beat*len-t)/.064)
    })
  }
  function tick(at,amp,pan,len=.052){
    let last=0,band=0
    event(at,len,amp,pan,t=>{
      let v=noise(),d=v-last;last=v;band+=.68*(d-band)
      return (band+.08*sin(tau*t*7350)+.05*sin(tau*t*9180))*exp(-t*4.1/len)
    })
  }
  function snap(at,gain=1){
    for(let j=0;j<3;j++){
      let fast=0,slow=0
      event(at+[0,.014,.031][j],j===2?.17:.052,.17*gain,[-.18,.25,0][j],t=>{
        let x=noise()
        fast+=.69*(x-fast);slow+=.13*(x-slow)
        return (fast-slow)*exp(-(j===2?28:93)*t)
      })
    }
    event(at,.122,.105*gain,0,t=>sin(tau*(194*t+.32*(1-exp(-t*211))))*exp(-37*t))
  }
  function pluck(at,n,amp,pan=0,length=.25,shape=1){
    // Phase modulation closes quickly into a short, glassy digital pulse.
    const w=tau*hz(n)
    event(at,length,amp,pan,t=>{
      const p=t*w,cut=exp(-t*19)
      const main=sin(p+shape*cut*sin(2*p+.32*sin(p)))
      return (main+.25*sin(2.004*p+.5)+.17*sin(.997*p))*(1-exp(-t*1100))*exp(-3.65*t/length)
    })
  }
  function chord(at,notes,len,gain,open){
    notes.forEach((key,j)=>{
      const w=tau*hz(key)
      const pan=[-.55,.38,-.28,.62,0][j]
      let lp=0,lp2=0
      event(at+.006*j,len,gain,pan,t=>{
        const x=w*t,env=exp(-t*3.7/len)
        // A detuned pulse pair, followed by a closing two-pole low pass.
        const signal=tanh(2.4*sin(.996*x+.12))+.83*tanh(2.6*sin(1.004*x+.64))+.46*sin(2*x)
        const f=.039+open*.19*env
        lp+=f*(signal-lp);lp2+=f*(lp-lp2)
        return lp2*(1-exp(-t*68))*env*.56
      })
    })
  }
  function delay(time,level,feedback=.15){
    const d=Math.round(rate*time),u=new Float32Array(size),v=new Float32Array(size)
    let a=0,b=0
    for(let i=d;i<size;i++){
      a+=.41*(r[i-d]+v[i-d]*feedback/level-a)
      b+=.41*(l[i-d]+u[i-d]*feedback/level-b)
      u[i]=a*level;v[i]=b*level
    }
    for(let i=d;i<size;i++){l[i]+=u[i];r[i]+=v[i]}
  }
  return {l,r,noise,event,kick,bass,tick,snap,pluck,chord,delay}
}
function wave(name,left,right,from=0,to=size){
  const start=Math.max(0,Math.round(from)),end=Math.min(size,Math.round(to))
  const b=Buffer.alloc(44+(end-start)*6)
  b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8)
  b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(2,22)
  b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*6,28);b.writeUInt16LE(6,32);b.writeUInt16LE(24,34)
  b.write('data',36);b.writeUInt32LE(b.length-44,40)
  for(let i=start;i<end;i++){
    const offset=44+(i-start)*6
    b.writeIntLE(Math.round(left[i]*8388607),offset,3)
    b.writeIntLE(Math.round(right[i]*8388607),offset+3,3)
  }
  fs.writeFileSync(path.join(output,name+'.wav'),b)
}
module.exports={bus,wave,hz,size,tau}
