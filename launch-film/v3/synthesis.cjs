const {g,P,PI,A,time,layer,fade,track,plane,camera,flow,ease,gate,q,out,mix,settle,
  sheet,clip,box,txt,width,line,lineIn,icon,gradient,light,stroke,arc,cursor,softPress,contact,reveal}=require('./motion.cjs')
const {notebook,title}=require('./reading.cjs')
const {mint,white,sage,paper,ink}=P
const phrase='where you get stuck.'
const other='Finding the Gaps'
function horizon(){
  if(time()<34.13)return 1080
  const h=836-182*flow(33.66,36.17)
  return 540-9*flow(33.66,36.17)+h*(.5-flow(34.13,35.97))
}
function framing(){
  const lift=flow(22.85,25.24),leave=flow(27.6,29)
  layer(gate(20.51,21.83,27.65,28.72),139+1177*lift,144+27*lift,1,0,()=>{
    icon('Layers',24,-18,54)
    txt('Synthesis',77,0,53,600,mint,'left',-2.3)
  })
  layer(1-ease(23.64,24.8),1282+180*lift,411,1,0,()=>{
    lineIn('How do',0,0,103,settle(21.28,1.13))
    lineIn('these ideas',0,112,103,settle(21.47,1.13))
    lineIn('fit?',0,230,118,settle(21.71,1.13),'i',mint)
  })
  const show=settle(26.2,.9)
  layer(show*(1-ease(28.03,28.7)),402+520*leave,805-210*leave,1-.043*softPress(A.draft),-.03*(1-show),()=>{
    box(-245,-57,490,114,23,'#16362b','#729782',2)
    icon('Sparkles',-181,0,44)
    txt('Generate AI draft',32,14,42,500,mint,'center',-1.6)
    const [x,y]=arc(26.89,28,202,140,86,12,-42)
    cursor(x,y,A.draft,gate(26.88,27.22,28.11,28.36))
  })
}
function secondSource(){
  const arrive=flow(23.32,25.44),join=flow(28,28.59),depart=flow(28.39,29.55)
  const [x,y,angle]=track([[23.32,1726,1310,.14],[25.44,1285,731,.034],
    [26.12,1285,731,.034],[27.97,1267,715,.011],[30.1,960,584,0]])
  const k=settle(A.right,.58),focus=ease(26.26,27.22)
  layer(arrive*(1-depart),x,y,1,angle,()=>{
    sheet(-537,-160,1074,320,35,gradient(-510,-125,532,114,'#22372e','#131d19'),'#749381',1.26)
    box(-494,-112,8,224,4,P.accent)
    fade(1-join,()=>{
      icon('Highlighter',-430,-64,35)
      txt('Highlight   ·   '+other,-393,-52,36,500,sage,'left',-1)
      box(407,-93,57,57,16,'#162922','#689883')
      layer(k,435,-65,k,0,()=>icon('Check',0,0,42))
      txt('Notice',-448,61,62,500,white,'left',-1.84)
    })
  })
  // The actual words from source two travel to the insight. Grow the
  // highlight about the type baseline, then trade the UI face for Georgia.
  const localX=-448+width('Notice ',62,500,-1.84),localY=61
  const fromX=x+Math.cos(angle)*localX-Math.sin(angle)*localY
  const fromY=y+Math.cos(angle)*localY+Math.sin(angle)*localX
  const w0=width(phrase,62,500,-1.84),w1=width(phrase,131,'i',-5.3)
  const travel=flow(28.34,31),dest=flow(33.52,36.19)
  const xx=mix(fromX,960-w1/2,travel),yy=mix(fromY,632,travel)
  const size=mix(w0,w1,travel)
  clip(0,0,1920,horizon(),0,()=>layer(arrive,xx+138*dest,yy-112*dest,1-.13*dest,angle*(1-travel),()=>{
    fade(1-ease(30.1,31.43),()=>{
      stroke(-14,-64-39*travel,size+34,86+45*travel,focus,'#315942')
      if(focus>0)line(0,18,size*focus,18,mint,3)
    })
    const match=settle(29.75,1.18)
    layer(1-match,0,0,size/w0,0,()=>txt(phrase,0,0,62,500,white,'left',-1.84))
    layer(match,0,0,size/w1,0,()=>txt(phrase,0,0,131,'i',mint,'left',-5.3))
  }))
}
function sources(){
  camera([[20,960,540,1],[22.25,960,540,1],[23.38,925,510,1.035],[25.55,962,545,1],
    [27.4,978,556,1.023],[30.3,960,540,1]],()=>{
    framing()
    notebook()
    secondSource()
  })
}
// Shallow blank leaves under the insight become the practice deck.
function insightPlate(x,y,w,h,depth){
  const show=flow(28.36,30.17)
  layer(show,x,y,1,0,()=>{
    for(let i=2;i>=1;i--){
      const s=1-i*.037
      layer(depth,0,34*depth*i,s,-.015*i*depth,()=>{
        sheet(-w/2,-h/2,w,h,45,'#152f27','#527265',.38)
      })
    }
    sheet(-w/2,-h/2,w,h,46,gradient(-w*.48,-h*.45,501,301,'#173429','#0b1915'),'#648372',.9)
  })
}
function insightText(){
  const form=settle(29.57,1.92),exit=flow(34.06,35.26)
  clip(0,0,1920,horizon(),0,()=>layer(1,960+124*exit,0-10*exit,1-.086*exit,0,()=>{
    layer(settle(29.43,1.21),0,270,1,0,()=>{
      icon('Sparkles',-114,-13,44)
      txt('Upwrite AI',-74,0,41,600,mint,'left',-1.55)
    })
    lineIn('Teaching shows you',0,464,137,form,'s',paper,'center')
    const names=['[1] '+title,'[2] '+other]
    const widths=names.map(s=>width(s,33,500,-.86)+111)
    let x=-(widths[0]+widths[1]+36)/2
    for(let i=0;i<2;i++){
      const p=settle(31.08+i*.37,1.13)
      layer(p,x,794+79*(1-p),1,0,()=>{
        box(0,-44,widths[i],88,44,'#173029','#365747')
        icon('Quote',41,0,32);txt(names[i],78,12,33,500,sage,'left',-.86)
      })
      x+=widths[i]+36
    }
  }))
}
module.exports={sources,insightPlate,insightText}
