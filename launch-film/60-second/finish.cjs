const {g,P,layer,light,box,line,txt,width,gradient,createCanvas}=require('../v3/motion.cjs')

const lerp=(a,b,p)=>a+(b-a)*p
function ramp(at,a,b){
  const p=Math.max(0,Math.min(1,(at-a)/(b-a)))
  return p*p*p*(10+p*(6*p-15))
}
const pulse=(at,a,b,c,d)=>ramp(at,a,b)*(1-ramp(at,c,d))
const stage=createCanvas(1920,1080)
const copy=stage.getContext('2d')
function prepare(canvas,source){
  // Optical push around the excerpt and then the result. Keep all controls
  // inside the frame and let the paper workspace rise in its own direction.
  const reader=pulse(source,10.8,12.4,15.15,16.3)
  const insight=pulse(source,29.7,31.65,33.35,35.1)
  const paper=pulse(source,44.8,46.75,49.2,50.8)
  const recall=pulse(source,36.6,37.8,41.1,43)
  const s=1+reader*.039+insight*.034+paper*.023+recall*.031
  const x=960+reader*142+recall*126
  const y=540+reader*48-insight*66-paper*39
  if(s<=1.00001)return
  copy.clearRect(0,0,1920,1080)
  copy.drawImage(canvas,0,0)
  g.resetTransform()
  g.globalAlpha=1
  g.drawImage(stage,x*(1-s),y*(1-s),1920*s,1080*s)
}
function editorialLine(text,x,y,progress,alpha,color){
  if(progress<=0 || alpha<=0)return
  layer(alpha,x,y,1,0,()=>{
    const length=width(text,42,'i',-1.15)
    g.save()
    g.beginPath()
    g.rect(-length/2-12,-45, (length+24)*progress,58)
    g.clip()
    txt(text,0,0,42,'i',color,'center',-1.15)
    g.restore()
  })
}
function rule(x,y,w,p,alpha){
  if(p<=0)return
  layer(alpha,x,y,1,0,()=>{
    const extent=w*p
    line(-extent/2,0,extent/2,0,gradient(-extent/2,0,extent/2,0,'#7fddb800','#b7f3d2','#7fddb800'),2)
  })
}
function corner(x,y,dx,dy,p,color){
  if(p<=0)return
  line(x,y,x+dx*p,y,color,1.8)
  line(x,y,x,y+dy*p,color,1.8)
}

function details(source, beat){
  // A restrained glancing light across the wordmark, repeated at the final lockup.
  const intro=pulse(source,-1.28,-.55,.55,1.33)
  light(660+545*ramp(source,-1.4,1.22),458,520,140,'#84cba9',.11*intro,-.2)
  rule(960,657,280,ramp(source,-.4,.35),.38*intro)

  // The hint lives outside the review deck, using the existing editorial column.
  const recall=pulse(source,36.36,36.9,38.45,38.78)
  editorialLine('Try to recall it.',272,750,ramp(source,36.38,37),recall,P.sage)
  rule(264,788,220,ramp(source,36.5,37.25),.43*recall)

  // The original excerpt becomes the insight. Trace just its emphasis,
  // then let the citations carry attention on the next beat.
  const bridge=pulse(source,30.35,31.05,31.85,33.46)
  const k=ramp(source,30.7,31.65)
  light(963,588,900,330,'#69c09a',.16*bridge,-.06)
  rule(960,680,907,k,.60*bridge)
  const paper=pulse(source,52.83,53.9,54.45,55.7)
  layer(.36*paper,0,0,1,0,()=>{
    const distance=ramp(source,53,54.1)
    const color='#225d4b'
    corner(232,633,37,31,distance,color)
    corner(1686,633,-37,31,distance,color)
    corner(232,908,37,-31,distance,color)
    corner(1686,908,-37,-31,distance,color)
  })
  const editor=pulse(source,44.36,45.02,46.04,46.67)
  editorialLine('Make it your own.',960,82,ramp(source,44.36,45.09),editor,'#244e40')

  // Light replaces static decorative graphics on the final four-second read.
  const last=pulse(source,59.65,61.5,65.3,68)
  light(783+205*Math.sin(beat*.19),390,725,550,'#3a8067',.155*last)
  rule(960,742,570,ramp(source,60.25,62),.40*last)
}
module.exports={prepare,details}
