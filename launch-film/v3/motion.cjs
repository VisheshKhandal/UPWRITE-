const stage = require('../stage.cjs')
const {g,P,clamp,layer,fade,box,line,width,txt,clip,mix,PI,gradient,ease,flow,time} = stage
const {cues:A}=require('./timeline.cjs')

// Keyframes are poses in stage space, in beats. Quintic blends keep
// velocity and acceleration continuous through a held composition.
function track(keys){
  const b=time()
  let i=1
  while(i<keys.length && keys[i][0]<b)i++
  if(i===keys.length)return keys[i-1].slice(1)
  const a=keys[i-1], z=keys[i], k=flow(a[0],z[0])
  return a.slice(1).map((v,j)=>mix(v,z[j+1],k))
}
function camera(keys,paint,depth=1){
  const [x,y,s,r=0]=track(keys)
  layer(1,960,540,1+(s-1)*depth,r*depth,()=>{
    g.translate(-960-(x-960)*depth,-540-(y-540)*depth)
    paint()
  })
}
// Slightly pull the near edge forward when the camera approaches a surface.
function plane(x,y,angle,tilt,fn){
  layer(1,x,y,1,angle,()=>{
    g.transform(1,0,tilt,Math.cos(tilt*2.6),0,0)
    fn()
  })
}
function settle(a,d){
  const t=clamp((time()-a)/d)*9
  return (1-(1+t)*Math.exp(-t))/(1-10*Math.exp(-9))
}
function arc(a,b,x1,y1,x2,y2,bend){
  const p=flow(a,b)
  return [mix(x1,x2,p),mix(y1,y2,p)+4*p*(1-p)*bend]
}
function reveal(x,y,w,h,p,paint){
  if(p<=0)return
  if(p>=1)return paint()
  g.save()
  const u=x-85+(w+170)*p
  g.beginPath();g.moveTo(x,y);g.lineTo(u+85,y);g.lineTo(u-85,y+h);g.lineTo(x,y+h)
  g.closePath();g.clip();paint();g.restore()
}
function lineIn(text,x,y,size,k,face='s',color=P.paper,align='left',spacing=-.045){
  if(k<=0)return
  const l=spacing*size, w=width(text,size,face,l)
  const left=x-(align==='center'?w/2:align==='right'?w:0)
  clip(left-.2*size,y-size*1.08,w+.4*size,size*1.35,0,()=>{
    txt(text,left,y+size*1.37*(1-k),size,face,color,'left',l)
  })
}
function light(x,y,rx,ry,color,amount=1,rotation=0){
  layer(amount,x,y,1,rotation,()=>{
    g.scale(rx,ry)
    const d=g.createRadialGradient(0,0,0,0,0,1)
    d.addColorStop(0,color);d.addColorStop(.45,color+'89');d.addColorStop(1,color+'00')
    g.fillStyle=d;g.fillRect(-1,-1,2,2)
  })
}
function contact(x,y,w,k=1){light(x,y,w*.64,74,'#000604',.68*k)}
// A broad pen stroke with a cut nib, derived from the actual run width.
function stroke(x,y,w,h,p,col,slant=9){
  if(p<=0)return
  const e=x+w*p,s=Math.min(slant,w*p*.35)
  g.beginPath();g.moveTo(x+s,y);g.lineTo(e,y);g.lineTo(e-s,y+h)
  g.lineTo(x,y+h);g.closePath();g.fillStyle=col;g.fill()
}
function softPress(a,d=.42){return Math.sin(PI*stage.q(a-d*.45,a+d*.55))**2}
function keys(text,x,y,size,a,b,weight,color,tracking=-1.5){
  const p=stage.q(a,b)
  const n=Math.floor(text.length*(p+.014*Math.sin(5*PI*p)))
  const w=txt(text.slice(0,n),x,y,size,weight,color,'left',tracking)
  if(time()>=a&&time()<b+.48)line(x+w+5,y-size*.83,x+w+5,y+size*.12,P.accent,3)
}
module.exports={...stage,A,track,camera,plane,settle,arc,reveal,lineIn,light,contact,stroke,softPress,keys}
