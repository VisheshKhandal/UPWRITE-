const {g,P,PI,A,time,layer,fade,track,flow,ease,gate,q,mix,settle,createCanvas,target,
  sheet,clip,box,txt,line,lineIn,icon,gradient,light,stroke,arc,cursor,softPress,contact}=require('./motion.cjs')
const {insightPlate,insightText}=require('./synthesis.cjs')
const {mint,white,sage,ink}=P
const W=1270,H=654
function face(answer){
  txt(answer?'Answer':'Question',-555,-223,34,500,sage)
  txt('Card 1 of 3',555,-223,34,500,sage,'right')
  if(!answer){
    txt('What does teaching',0,-32,87,600,white,'center',-4.2)
    txt('a friend reveal?',0,76,87,600,white,'center',-4.2)
    txt('Tap to reveal answer',0,252,37,400,sage,'center',-1)
  }else{
    txt('Where my explanation',0,-59,82,500,white,'center',-3.65)
    txt('breaks down.',0,49,85,500,mint,'center',-3.8)
    line(-553,148,553,148,'#385348')
    txt('Again',-238,249,37,500,'#f0b4aa','center')
    box(131,190,209,91,20,'#183128','#46735e')
    txt('Easy',235,249,37,500,mint,'center')
    const k=softPress(A.good)
    layer(1,0,235,1-.068*k,0,()=>{
      box(-108,-46,216,92,20,P.accent)
      txt('Good',0,14,38,600,ink,'center',-1.45)
    })
  }
}
const textures=[]
function texture(back){
  if(!textures[back]){
    const buffer=createCanvas(W+8,H+8)
    target(buffer,ctx=>{
      ctx.translate(W/2+4,H/2+4)
      sheet(-W/2,-H/2,W,H,46,gradient(-W*.48,-H*.45,501,301,'#173429','#0b1915'),'#648372',0)
      face(back)
    })
    textures[back]=buffer
  }
  return textures[back]
}
// Inverse projection along the card's hinge. For each destination scanline,
// intersect the eye ray with the plane and resample the matching texture.
// The back has its own upright local axes. There is no shared mirrored face.
const projection=createCanvas(1560,740)
function project(turn){
  const ctx=projection.getContext('2d')
  ctx.resetTransform();ctx.clearRect(0,0,1560,740);ctx.translate(780,370)
  const back=turn>.5?1:0
  const a=PI*(turn-back),s=Math.sin(a),c=Math.cos(a),focal=2400
  const top=-H*.5*c*focal/(focal+H*.5*s),bot=H*.5*c*focal/(focal-H*.5*s)
  const img=texture(back),edge=9*Math.sin(PI*turn)
  if(edge>0)box(-W/2+29,back?top-edge:bot-2,W-58,edge+2,4,'#76aa94')
  if(c<.005)return
  for(let y=Math.floor(top)-2;y<=Math.ceil(bot)+1;y++){
    const z=focal*c+(y+.5)*s
    if(z<=0)continue
    const sy=(y+.5)*focal/z
    const scale=z/(focal*c),inc=focal*focal*c/(z*z)
    if(Math.abs(sy)>H*.5+2)continue
    ctx.drawImage(img,0,H/2+4+sy-inc*.5,W+8,inc,-(W/2+4)*scale,y,(W+8)*scale,1)
  }
  g.drawImage(projection,-780,-370)
  const gloss=Math.sin(PI*turn)
  light(0,back?bot:top,535,84,'#a8ebd5',.13*gloss)
}
function deck(){
  const k=flow(33.66,36.17),ready=flow(35,36.3),turn=flow(38.78,40.08)
  const leave=flow(43.07,44.67),pull=flow(28.36,30.09)
  const [x,y,w,h]=track([[28,960,542,1090,280],[30.12,960,540,1640,836],
    [33.66,960,540,1640,836],[36.17,1153,531,W,H],[43.07,1153,531,W,H],[44.67,960,540,1660,838]])
  const pitch=Math.sin(PI*turn),bank=.017*Math.sin(2*PI*turn)
  const focus=1+.022*ease(36.8,38.8)-.022*ease(40.8,43)
  const depth=gate(33.4,36.3,43,44.5)
  contact(x,y+h/2+70+pitch*35,w,depth*(1-.55*pitch))
  layer(1,x,y-34*pitch,focus,bank,()=>{
    const flip=turn>0&&turn<1
    if(flip){
      for(let i=2;i>=1;i--){
        layer(1,0,34*i,1-i*.037,-.015*i,()=>sheet(-w/2,-h/2,w,h,45,'#152f27','#527265',.45))
      }
      light(0,264,701,155,'#020b08',.68*pitch)
      project(turn)
    }else{
      insightPlate(0,0,w,h,depth)
      const appear=flow(34.13,35.97)
      clip(-w/2,h/2-h*appear,w,h*appear,46,()=>{
        layer(1,0,63*(1-appear),.93+.07*appear,0,()=>face(turn===1))
      })
    }
    fade(ready*(1-ease(43,43.7)),()=>{
      box(-635,-373,1270,10,5,'#476659')
      box(-635,-373,1270*(1+ease(43,43.43))/3,10,5,mint)
    })
    const back=time()>40.5
    const [u,v]=back?arc(42,43,247,160,41,242,-11):arc(37.67,38.98,286,281,46,251,-35)
    cursor(u,v,back?43:39,back?gate(42.01,42.39,43.07,43.38):gate(37.7,38.11,38.94,39.1))
  })
  if(time()<35.5)insightText()
  layer(1-ease(42.98,44.12),107-395*leave,501,1,0,()=>{
    lineIn('Will it',0,0,129,settle(35.13,1.25))
    lineIn('stick?',0,151,138,settle(35.38,1.26),'i',mint)
  })
}
module.exports=deck
