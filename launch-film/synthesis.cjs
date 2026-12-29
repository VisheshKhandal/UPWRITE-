const {g,B,P,PI,time,mix,ease,flow,q,out,gate,press,layer,fade,clip,txt,headline,icon,sheet,line,box,width,gradient,cursor}=require('./stage.cjs')
const {passage,title}=require('./reader.cjs')
const {mint,paper,sage,ink,white}=P
const second='Finding the Gaps'
function source(i,lift,exit){
  const entry=i?flow(13.58,14.69):flow(12.46,13.64)
  const selected=out(i?B.sourceB:B.sourceA,(i?B.sourceB:B.sourceA)+.26)
  const x=i?1404+468*(1-entry):516,y=480-191*lift+(i?50:-212)*(1-entry)-380*exit
  layer(entry*(1-exit),x,y,1-.07*lift-.024*press(i?B.sourceB:B.sourceA),i?.068*(1-entry):0,()=>{
    sheet(-409,-121,818,242,31,P.elevated,selected>.25?'#5f977f':P.edge)
    box(-389,-94,7,188,4,P.accent)
    icon('Highlighter',-334,-54,31)
    txt('Highlight',-306,-44,28,500,sage)
    txt('·  '+(i?second:title),-167,-44,28,400,sage,'left',-.7)
    box(318,-77,48,48,14,selected?'#225341':'#101915','#699382',2)
    layer(selected,342,-53,selected,0,()=>icon('Check',0,0,36))
    if(i){
      txt('Notice where you get stuck.',-348,54,48,400,white,'left',-1.34)
      line(-347,72,-347+370*ease(15.02,15.66),72,P.accent,3)
    }
  })
  if(!i){
    // The reader's baseline, tracking and selection bounds at the end of the camera move.
    const k=1-.07*lift,xx=mix(93.2,x-348*k,entry),yy=y+54*k
    layer(1-exit,xx,yy,mix(1.2,k,entry),0,()=>{
      const w=width(passage,49,400,-1.45)
      fade(1-.63*entry,()=>box(-9,-52,w+21,70,8,'#255342'))
      txt(passage,0,0,49,400,white,'left',-1.45)
      line(0,12,w*(1-.59*entry),12,mint,2.6)
    })
  }
}
function strand(i,p,alpha){
  // Editorial connectors stay in the air between the actual interface surfaces.
  fade(alpha,()=>{
    const x=i?1404:516
    g.beginPath();g.moveTo(x,397);g.bezierCurveTo(x,514,960,426,960,564)
    g.lineWidth=3;g.strokeStyle=mint;g.setLineDash([Math.max(.01,570*p),1600]);g.stroke()
    box(x-6,391,12,12,6,mint)
  })
}
function synthesis(){
  const lift=flow(15.86,16.95),exit=flow(18.94,20.2)
  layer(gate(12.83,13.76,15.9,16.55),960,193-212*lift,1,0,()=>{
    headline('Connect what you','discover.',0,0,103,out(12.9,13.7))
  })
  layer(gate(13.06,13.83,18.98,19.35),960,293-172*lift-125*exit,1,0,()=>{
    icon('Layers',-112,-12,41)
    txt('Synthesis',-73,0,37,600,mint,'left',-1)
  })
  source(0,lift,exit);source(1,lift,exit)
  const join=flow(15.87,16.76)
  layer(gate(15.17,15.52,16.06,16.43),960,759-230*join,1-.04*press(B.generate)-.36*join,0,()=>{
    box(-231,-52,462,104,22,'#213e33','#53977e')
    icon('Sparkles',-168,0,40);txt('Generate AI draft',25,13,38,500,mint,'center',-1.1)
  })
  cursor(1134-120*out(15.48,15.98),863-91*out(15.48,15.98),B.generate,gate(15.48,15.7,16,16.16))
  for(let i of [0,1])strand(i,ease(16.51,17.12),gate(16.5,16.9,18.85,19.44))
}
function insight(k){
  const reveal=out(16.71,17.31)
  layer(reveal,0,-89*k,1,0,()=>{
    icon('Sparkles',-554,-110,39)
    txt('Upwrite AI',-512,-97,34,600,mint,'left',-.8)
    const p=out(16.88,17.98)
    clip(-582,-57,1180*p,119,0,()=>{
      headline('Teaching reveals','what you missed.',0,15,71)
    })
    const labels=['[1] '+title,'[2] '+second]
    for(let i of [0,1]){
      const a=out(17.62+i*.19,18.17+i*.19),x=i?53:-576,w=width(labels[i],30,500,-.65)+112
      layer(a,x,114+21*(1-a),1,0,()=>{
        box(0,-36,w,72,36,'#1d342b','#375c4d')
        icon('Quote',41,0,29);txt(labels[i],75,10,30,500,sage,'left',-.65)
      })
    }
  })
}
module.exports={synthesis,insight}
