const {g,P,PI,W,H,time,createCanvas,layer,light,box,gradient,ease,gate,flow,fade}=require('./motion.cjs')
// Silk-screen grain and light fields are baked once per worker. All movement
// comes from the relative position of the subject and the large soft lights.
const fields=[]
const palette=[
  ['#040c0d',[455,270,1000,'#15342e'],[1760,1120,1110,'#13483c']],
  ['#081914',[1340,545,870,'#326955'],[170,20,940,'#153932']],
  ['#071312',[1220,440,1040,'#224e42'],[350,670,980,'#11392f']],
  ['#061410',[410,140,1120,'#2f6253'],[1680,820,1000,'#164334']],
  ['#04201c',[970,-110,1030,'#428473'],[1030,1280,670,'#184337']],
  ['#bfc8b5',[950,160,1170,'#fff6de'],[1830,820,910,'#ece2c6']],
  ['#04100e',[1040,180,1140,'#163a30'],[1770,955,780,'#0c211c']]
]
function field(i){
  if(fields[i])return fields[i]
  const c=createCanvas(W,H),ctx=c.getContext('2d')
  const [col,...bulbs]=palette[i]
  ctx.fillStyle=col;ctx.fillRect(0,0,W,H)
  for(const [x,y,r,color] of bulbs){
    const d=ctx.createRadialGradient(x,y,0,x,y,r)
    d.addColorStop(0,color);d.addColorStop(1,color+'00')
    ctx.fillStyle=d;ctx.fillRect(0,0,W,H)
  }
  let pixels=ctx.getImageData(0,0,W,H),seed=51
  for(let j=0;j<pixels.data.length;j+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    let grain=(seed/4294967296-.5)*6
    for(let k=0;k<3;k++)pixels.data[j+k]+=grain
  }
  ctx.putImageData(pixels,0,0)
  return fields[i]=c
}
function room(){
  const b=time(),times=[[4.85,7],[9,11],[19.9,23],[33.5,37],[43.15,45.4],[56.25,58]]
  let base=0
  while(base<times.length&&b>=times[base][1])base++
  g.drawImage(field(base),0,0)
  if(base<times.length)fade(ease(...times[base]),()=>g.drawImage(field(base+1),0,0))
  // Early arcs belong to the fan of saved pages. The same curvature returns
  // only underneath the two excerpts, as a folio opening along its spine.
  if(b<9)layer(.59*(1-ease(5,9)),960,540,1+.09*flow(0,6),-.18+.019*b,()=>{
    for(let j=0;j<9;j++){
      g.beginPath();g.ellipse(0,0,845+j*50,477+j*43,0,0,2*PI)
      g.strokeStyle='#afdcca24';g.lineWidth=1.65;g.stroke()
    }
  })
  light(1030+250*Math.sin(b*.22),389,950,680,'#55b28f',.19*gate(5,9,13,18))
  const join=flow(26,31)
  layer(gate(20,23,32,36),960,790+84*join,1,0,()=>{
    for(let d of [-1,1]){
      g.save();g.scale(d,1)
      for(let j=0;j<7;j++){
        g.beginPath();g.moveTo(0,450)
        g.bezierCurveTo(142,-32-j*19,610-j*38,-100-j*52,1120,-876+j*12+join*580)
        g.lineTo(1190,470);g.closePath()
        g.fillStyle=gradient(0,290,690,-310,'#0209072b','#35705a16','#96ddbd08')
        g.fill();g.strokeStyle='#aecfba1e';g.lineWidth=1.2;g.stroke()
      }
      g.restore()
    }
  })
  light(960,565,880,740,'#83cead',.2*gate(29.5,31,32,35))
  light(960,985,1350,190,'#90e6bc',.18*gate(35,37,42,44))
  layer(gate(43.1,45,55.8,58),960,540,1,-.26,()=>{
    for(let j=-2;j<=2;j++){
      const x=j*545-140+12*(b-49)
      box(x,-1000,360,2000,0,gradient(x,0,x+360,0,'#18342400','#17392515','#25463130','#2138230f','#16352200'))
    }
  })
  light(958,305,630,475,'#61c9a3',.22*gate(56.9,58.25,59,62.4))
}
module.exports=room
