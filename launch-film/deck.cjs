const {g,B,P,PI,time,mix,ease,flow,q,out,gate,press,layer,fade,clip,txt,headline,icon,sheet,line,box,width,gradient,cursor,createCanvas,C}=require('./stage.cjs')
const {insight}=require('./synthesis.cjs')
const {mint,paper,sage,ink,white}=P
function face(answer){
  txt(answer?'Answer':'Question',-568,-209,34,500,sage)
  txt('Card 1 of 3',568,-209,32,500,sage,'right')
  if(answer){
    txt('It shows me exactly where',0,-51,72,500,white,'center',-2.7)
    txt('my explanation breaks down.',0,43,72,500,mint,'center',-2.7)
    line(-564,126,564,126)
    txt('Again',-222,229,35,500,'#e4a9a4','center')
    const hit=press(B.good)
    layer(1,0,216,1-.06*hit,0,()=>{
      box(-100,-41,200,82,18,P.accent)
      txt('Good',0,13,35,600,ink,'center',-1)
    })
    box(128,175,188,82,18,'#17211d','#497062')
    txt('Easy',222,229,35,500,mint,'center')
  }else{
    txt('What does teaching',0,-38,82,500,white,'center',-3.2)
    txt('a friend reveal?',0,67,82,500,white,'center',-3.2)
    txt('Tap to reveal answer',0,227,34,400,sage,'center',-.8)
  }
}
// Project the front and reverse faces around a horizontal hinge. Each strip
// is assigned its own pinhole projection, including the far edge.
const textures=[]
function flipCard(turn){
  const back=turn>.5?1:0
  if(!textures[back]){
    const tile=createCanvas(1360,660)
    require('./stage.cjs').target(tile,ctx=>{
      ctx.translate(680,330)
      box(-651,-303,1302,606,39,gradient(-633,-317,601,362,'#19241f','#111a16'),'#527765',2)
      face(back)
    })
    textures[back]=tile
  }
  const a=PI*(turn-back),cs=Math.cos(a),sn=Math.sin(a)
  const project=y=>1/(1-y*sn/3000)
  const ymin=-304*cs*project(-304),ymax=304*cs*project(304)
  box(-615,ymax-5,1230,10,5,'#446655')
  if(cs<.01)return
  for(let row=-306;row<306;row+=2){
    const s=project(row),y=row*cs*s,h=(row+2)*cs*project(row+2)-y
    g.drawImage(textures[back],0,330+row,1360,2,-680*s,y,1360*s,h+.32)
  }
}
function deck(){
  let show=out(16.69,17.4),k=flow(19.07,20.51),turn=flow(22.16,22.87),write=flow(24.6,25.68)
  const cy=mix(752,604,k)-64*write,h=mix(406,606,k)+172*write,w=1302+278*write
  const s=(.76+.24*show)*(1+.023*ease(17.4,19.18)*(1-k))*(1+.016*ease(20.7,22.1)*(1-write))
  layer(gate(19.69,20.21,24.52,25.16),960,168-192*write,1,0,()=>{
    headline('Remember what you','learn.',0,0,99,out(19.52,20.48))
    box(-651,83,1302,9,5,'#304039')
    box(-651,83,434+434*ease(24.54,24.92),9,5,P.accent)
  })
  layer(show,960,cy+44*(1-show),s,0,()=>{
    if(turn>0&&turn<1){
      box(-620,-275,1240,565,40,'#101915','#365849')
      box(-632,-286,1264,565,40,gradient(-590,-295,125,330,'#30443b','#121d19'),'#4b685b')
      flipCard(turn)
    }else{
      sheet(-w/2,-h/2,w,h,39,gradient(-633,-317,601,362,'#19241f','#111a16'),'#527765')
      const wipe=flow(19.46,20.13)
      clip(-w/2,-h/2,w,h*(1-wipe),39,()=>insight(k))
      clip(-w/2,h/2-h*wipe,w,h*wipe,39,()=>{
        layer(1,0,0,.72+.28*k,0,()=>face(turn===1))
      })
      if(wipe>0&&wipe<1){
        const edge=h/2-h*wipe
        line(-w/2+43,edge,w/2-43,edge,gradient(-601,edge,601,edge,'#67bb9e00','#85ebc8','#67bb9e00'),3)
      }
    }
    const answer=time()>23
    let m=answer?out(23.95,24.57):out(21.65,22.27)
    cursor((answer?219:293)*(1-m)+24,310-86*m,answer?B.good:B.flip,answer?gate(23.97,24.2,24.57,24.74):gate(21.65,21.9,22.23,22.38))
  })
}
module.exports=deck
