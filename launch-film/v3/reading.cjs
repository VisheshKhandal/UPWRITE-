const {g,P,PI,A,time,layer,fade,track,plane,camera,flow,ease,gate,q,out,mix,settle,
  sheet,clip,box,txt,width,line,lineIn,icon,mark,gradient,light,stroke,keys,arc,cursor,softPress}=require('./motion.cjs')
const {mint,white,sage,paper,ink}=P
const title='How to Learn by Teaching',quote='Explain it in simple words.',note='Could I teach this to Sam?'
const scraps=[
  ['StickyNote','Note','Read this after class.','Learning Out Loud',-45,563,-.12,.9,.15],
  ['Highlighter','Highlight','“Test yourself tomorrow.”','The Science of Memory',1580,856,-.08,1.06,0],
  ['Bookmark','Reading list','Finding the Gaps','Saved for later',383,197,-.103,1,0],
  ['BookOpen','Article','Why We Forget','A guide to active recall',1040,28,.048,.9,.61],
  ['StickyNote','Note','Try this with a friend.','Practice without a script',1933,476,.10,.91,1.16],
  ['Bookmark','Saved','Learning Out Loud','What a listener can teach us',1580,200,.09,1.1,.22],
  ['Highlighter','Highlight','“Start with one idea.”','Study Notes',1150,1123,.075,1.18,1.68]
]
function opening(){
  const b=time(),ask=flow(1.85,3.08),exit=flow(4.61,5.9)
  for(let i=0;i<scraps.length;i++){
    const [symbol,label,name,body,x,y,r,z,at]=scraps[i]
    const enter=at===0?1:settle(at,1.34)
    const p=flow(4.61+i*.088,6.66+i*.086)
    const radius=1+.10*ask+.22*(1-enter)+.025*Math.sin(b*1.04+i)
    const xx=mix(960+(x-960)*radius,1381-(6-i)*18,p)
    const yy=mix(540+(y-540)*radius,516-(6-i)*13,p)-Math.sin(PI*p)*(y<540?95:-100)
    layer(enter*(1-.65*ask*(1-p))*(1-ease(7,8.6)),xx,yy,mix(z,.99,p),mix(r+.014*Math.sin(b+i),-.024,p),()=>{
      sheet(-343,-111,686,222,27,gradient(-250,-128,243,170,'#243f35','#101d19'),'#436455',.77)
      fade(1-ease(4.92,6.15),()=>{
        icon(symbol,-290,-61,32);txt(label,-256,-51,28,500,mint)
        txt(name,-306,18,43,600,white,'left',-1.7)
        txt(body,-305,72,30,400,sage,'left',-.65)
      })
    })
  }
  layer(1-exit,960,546-77*ask-275*exit,1+.048*ease(0,5)-.11*exit,0,()=>{
    lineIn('You save so much.',0,43,132,1,'s',paper,'center')
    lineIn('But how much stays with you?',0,185,97,settle(A.question,1.12),'i',mint,'center')
  })
}
function introduce(){
  const p=settle(5.45,1.59),away=flow(8.61,10.1)
  layer(1-away,125-537*away,508,1,0,()=>{
    mark(76,-56+25*(1-p),Math.max(.1,152*p))
    lineIn('Upwrite',180,-9,151,settle(6.17,1.01),'s',paper)
    lineIn('Turn what you read',4,116,69,out(6.28,7.21),'s',paper)
    lineIn('into what you know.',4,201,69,out(6.34,7.46),'s',mint)
  })
}
function actions(){
  const b=time(),k=gate(13.42,13.82,14.5,14.73)+gate(14.92,15.25,16.03,16.36)
  const target=b<14.81
  layer(k,288,463+24*(1-k),.963+.037*k,0,()=>{
    sheet(0,0,774,88,21,'#1d2823','#698375',.62)
    box(target?10:202,10,182,68,14,'#295442')
    ;['Highlight','Add note','Ask AI','More'].forEach((v,i)=>{
      txt(v,[101,292,468,612][i],55,33,500,i===(target?0:1)?mint:white,'center',-1)
    })
    icon('X',718,44,32,sage)
  })
  const [x,y]=target?arc(13.62,14.5,914,625,408,510,-74):arc(14.83,16,408,510,594,509,64)
  cursor(x,y,target?A.highlight:A.note,gate(13.6,13.93,16.12,16.37))
}
function selected(){
  let k=ease(A.select,13.58),p=ease(A.highlight,15.09),w=width(quote,52,500,-1.55)
  stroke(278,575,(w+24),73,k,'#34556a',3)
  stroke(276,575,(w+31),73,p,'#347456')
  fade(gate(12.12,12.5,13.63,13.96),()=>{
    const x=284+k*(w+13)
    line(x,576,x,647,mint,2.8)
    for(let y of [576,647])line(x-6,y,x+6,y,mint,2)
  })
  txt(quote,290,630,52,500,white,'left',-1.55)
  if(p>0)line(290,645,290+w*p,645,mint,2.8)
  actions()
}
function article(){
  const b=time(),settled=flow(4.86,7.12),open=flow(8.67,10.81)
  const [x,y,r]=track([[0,423,877,.068],[3.8,398,914,.098],[4.8,355,925,.115],
    [7.12,1372,540,-.024],[8.67,1372,540,-.024],[10.81,960,540,0]])
  const w=758+106*settled+786*open,h=266+159*settled+521*open
  const left=-w/2+47+108*open,top=-h/2
  const positionY=y-231*Math.sin(PI*settled)
  const saved=1-ease(8.83,9.42)
  plane(x,positionY,r,.035*settled*(1-open),()=>{
    sheet(-w/2,top,w,h,34,gradient(-320,top,411,358,'#192c24','#0e1713'),'#527463',1.3)
    clip(-w/2,top,w,h,34,()=>{
      fade(saved,()=>{
        icon('Bookmark',left+18,top+56,35);txt('Saved',left+56,top+68,32,500,mint)
        line(left,h/2-95,w/2-48,h/2-95)
        txt('Learning',left,h/2-38,32,500,sage)
        icon('ArrowUpRight',w/2-73,h/2-55,42)
      })
      const appears=ease(9.86,10.63),dim=1-.86*flow(15.88,17.27)
      fade(dim,()=>{
        fade(appears,()=>{
          icon('ArrowLeft',-743,-404,38,sage);txt('Upwrite.',-689,-390,46,700,white,'left',-2.1)
          icon('Bookmark',464,-402,33);txt('Saved',497,-391,31,500,mint)
          icon('Share2',661,-402,35,sage);icon('Ellipsis',754,-402,40,sage)
          line(-824,-342,824,-342);line(-824,-342,-328+415*ease(11.21,13.25),-342,P.accent,4)
          txt('Learning',left,-251,34,600,mint)
        })
        const baseline=mix(top+145+22*settled,-161,open)
        txt(title,left,baseline,52+9*settled+27*open,600,white,'left',-2.25-open*1.59)
        fade(ease(6.22,7.16)*(1-.85*ease(12.7,13.4)),()=>txt('A simple exercise for deeper learning.',left,baseline+76,39+4*open,400,sage,'left',-1.15))
        fade(appears,()=>{
          fade(1-gate(13.27,13.47,16.31,16.56),()=>txt('Choose one idea. Close the book.',left,-4,52,400,paper,'left',-1.55))
          txt('Imagine a friend is listening.',left,184,52,400,paper,'left',-1.55)
          txt('Where do you pause? Start there.',left,278,52,400,paper,'left',-1.55)
        })
      })
      fade(appears*(1-.9*ease(16.46,17.44)),()=>{g.translate(-960,-540);selected()})
    })
  })
}
function reader(){
  const leave=flow(19.8,21.8)
  camera([[0,960,540,1],[8.8,960,540,1],[11,960,540,1],[12.97,702,611,1.55],
    [14.9,717,606,1.56],[16,717,606,1.56],[17.55,1131,561,.95],[19.8,1131,561,.95],
    [21.8,1990,540,.94]],()=>{
    fade(1-leave,article)
  })
}
// The quote and the typed note outlive their form, both become Synthesis sources.
function notebook(){
  const show=flow(15.95,17.45),move=flow(20.12,22.24),exit=flow(28,30)
  const [x,y,w,h,angle]=track([[15.95,1813,530,506,299,.042],[17.45,1230,540,1114,802,0],
    [20.12,1230,540,1114,802,0],[22.24,656,466,1085,426,-.042],
    [24.12,656,466,1085,426,-.042],[26,568,355,1004,407,-.062],[28,568,355,1004,407,-.062],
    [30,960,444,1320,288,0]])
  const keep=1-ease(28.21,29.54)
  layer(show*(1-exit),x,y,1,angle,()=>{
    sheet(-w/2,-h/2,w,h,34,gradient(-430,-320,400,130,'#1b2923','#111b17'),'#577364',1.33)
    clip(-w/2,-h/2,w,h,34,()=>{
      fade(1-ease(20.08,20.85),()=>{
        txt('Notebook',-480,-305,49,600,white,'left',-1.9);icon('X',465,-317,37,sage)
        icon('Lock',-462,-247,30);txt('Private workspace',-428,-237,31,400,sage)
        ;['Notes','AI','Study'].forEach((v,i)=>txt(v,(i-1)*316,-149,34,500,i?sage:white,'center'))
        line(-480,-116,480,-116);line(-480,-116,-164,-116,mint,4)
        txt('Write a note',-476,69,33,500,sage)
        box(-479,105,958,115,19,'#0c1612','#587263')
        layer(1,-350,302,1-.055*softPress(A.save),0,()=>{
          box(-130,-43,260,86,18,P.accent)
          txt('Save note',0,12,34,600,ink,'center',-1.1)
        })
        txt('Clear draft',-159,314,32,500,sage)
        const [x1,y1]=arc(19.03,19.99,-121,206,-315,314,-19)
        cursor(x1,y1,A.save,gate(19.09,19.38,20.07,20.27))
      })
      const info=ease(20.83,21.87)*keep
      const l=-w/2+78
      fade(info,()=>{
        box(l-39,-h/2+39,7,135,4,P.accent);icon('Highlighter',l+12,-h/2+69,31)
        txt('Highlight   ·   '+title,l+48,-h/2+79,31,500,sage,'left',-.7)
        line(l-36,0,w/2-47,0)
        icon('Lock',l+14,56,28);txt('Private note',l+48,66,31,500,sage)
        for(let i of [0,1]){
          const p=settle(A.left+.27*i,.55)
          box(w/2-103,i?39:-h/2+46,48,48,13,'#172720','#62947e',2)
          layer(p,w/2-79,i?63:-h/2+70,p,0,()=>icon('Check',0,0,37))
        }
      })
      fade(keep,()=>{
        const s=52+5*move,base=-23-25*move
        stroke(l-14,base-s*1.02,width(quote,s,500,-1.55)+31,s*1.36,1,'#254d3b')
        txt(quote,l,base,s,500,white,'left',-1.55)
        keys(note,l+23*(1-move),179-31*move,53,A.type,19.14,400,paper)
      })
    })
  })
}
module.exports={opening,introduce,reader,notebook,title,quote,note}
