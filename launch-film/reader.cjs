const {g,B,P,time,mix,q,ease,flow,gate,out,press,layer,fade,clip,txt,headline,icon,sheet,line,box,width,gradient,cursor,type}=require('./stage.cjs')
const {mint,paper,sage,ink,white}=P
const passage='Explain it in simple words.'
const title='How to Learn by Teaching'
function toolbar(){
  const show=gate(9.12,9.38,9.53,9.68)+gate(9.78,9.99,10.18,10.38)
  layer(show,166,432+14*(1-show),1,0,()=>{
    sheet(0,0,783,84,21,'#202b27','#576e63',.45)
    const active=time()<9.72
    box(active?10:205,10,active?189:185,64,15,'#2c5143')
    for(let [v,x] of [['Highlight',104],['Add note',298],['Ask AI',480],['More',623]]){
      txt(v,x,54,33,500,(active?'Highlight':'Add note')===v?mint:white,'center',-.8)
    }
    icon('X',733,43,30,sage)
  })
  let k=flow(9.32,9.55),m=flow(9.68,10.16)
  cursor(698-414*k+194*m,593-112*k-40*Math.sin(Math.PI*m),time()<9.72?B.highlight:B.note,gate(9.18,9.35,10.2,10.4))
}
function notebook(p){
  layer(p,1366+550*(1-p),634,.95,0,()=>{
    sheet(-482,-348,964,696,34,'#161e1b','#536d60',1.3)
    txt('Notebook',-421,-261,44,600,white,'left',-1.6);icon('X',410,-275,35,sage)
    icon('Lock',-401,-202,29);txt('Private workspace',-370,-191,30,400,sage)
    ;['Notes','AI','Study'].forEach((s,i)=>txt(s,(i-1)*284,-100,32,500,i?sage:white,'center'))
    line(-426,-67,426,-67);line(-426,-67,-143,-67,mint,4)
    txt('Write a note',-420,4,33,500)
    box(-423,35,846,138,18,'#101613','#4e685c')
    type('Could I teach this to Sam?',-391,119,48,10.67,11.93,white,400,-1.2)
    const hit=press(B.save)
    layer(1,-294,256,1-.04*hit,0,()=>{
      box(-130,-42,260,84,17,P.accent)
      txt('Save note',0,12,33,600,ink,'center',-.9)
    })
    txt('Clear draft',-113,268,31,500,sage)
    let move=out(11.91,12.36)
    cursor(-66-205*move,166+101*move,B.save,gate(11.93,12.1,12.38,12.53))
  })
}
function reader(){
  const arrive=flow(4.27,5.46),rise=flow(5.98,7.27),zoom=flow(B.zoom,9.12)
  const note=flow(B.note,10.86),leave=flow(12.46,13.56)
  const scale=.79+.21*rise+.34*zoom-.14*note
  const x=960-810*scale+208*zoom-302*note,y=1220-444*arrive-547*rise-435*zoom-186*note
  layer(gate(6.5,6.94,7.95,8.65),960,148-160*zoom,1,0,()=>headline('Read with','intention.',0,0,105,out(6.48,7.12)))
  layer(out(4.38,4.85)*(1-leave),x-192*leave,y-190*leave,scale,0,()=>{
    sheet(0,0,1620,1150,37,'#101713','#455f54')
    icon('ArrowLeft',72,67,40,sage);txt('Upwrite.',123,82,46,700,white,'left',-2.2)
    icon('Bookmark',1210,65,35,sage);txt('Save',1243,77,32,500,sage)
    icon('Share2',1398,67,34,sage);icon('Ellipsis',1527,67,41,sage)
    line(0,130,1620,130);line(1,130,476+364*zoom,130,P.accent,4)
    fade((1-.68*note)*(1-ease(12.46,12.93)),()=>{
      fade(1-note,()=>{
        txt('Learning',166,222,32,600,mint)
        txt(title,161,327,87,600,white,'left',-4.3)
      })
      txt('A simple exercise for deeper learning.',166,401,42,400,sage,'left',-1.3)
      txt('Choose one idea. Close the book.',166,503,49,400,white,'left',-1.45)
      txt('Imagine a friend is listening. Where do you pause?',166,687,49,400,white,'left',-1.45)
      txt('That’s the part to revisit.',166,778,49,400,white,'left',-1.45)
    })
    const sel=ease(B.select,9.29),w=width(passage,49,400,-1.45)
    if(time()>=12.46)return
    box(157,543,(w+21)*sel,70,8,time()<9.55?'#285947':'#255342')
    fade(gate(8.61,8.76,9.25,9.4),()=>line(158+(w+20)*sel,541,158+(w+20)*sel,616,mint,3))
    txt(passage,166,595,49,400,white,'left',-1.45)
    if(time()>9.53)line(166,607,166+w*ease(9.54,9.81),607,mint,2.6)
    toolbar()
  })
  // The quote continues as an independent object after the notebook is saved.
  notebook(note*(1-ease(12.36,12.91)))
}
module.exports={reader,passage,title}
