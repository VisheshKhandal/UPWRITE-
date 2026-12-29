const {g,P,PI,A,time,layer,fade,track,plane,flow,ease,gate,q,out,mix,settle,sheet,clip,box,
  txt,width,line,lineIn,icon,mark,gradient,light,stroke,keys,arc,cursor,softPress,contact,reveal}=require('./motion.cjs')
const {mint,paper,sage,ink,white}=P
const {url}=require('./timeline.cjs')
const title='What Teaching Sam Taught Me'
const first='I thought I knew it. Then Sam asked why.'
const body='That pause showed me what to study next.'
const muted='#476456',green='#216447',rule='#ccd5cd'
function tools(){
  const list=['Heading','Bold','Italic','Underline','List','Quote','Link2']
  list.forEach((v,i)=>icon(v,-681+i*86,-323,37,ink))
  txt('Insert',-107,-310,33,500,ink);icon('ChevronDown',9,-322,27,ink)
  icon('Ellipsis',115,-322,34,ink);txt('More',153,-310,33,500,ink)
  line(-703,-246,703,-246,rule);line(-703,238,703,238,rule)
  icon('Globe',-673,325,38,ink);txt('Public',-632,338,35,500,ink);icon('ChevronDown',-486,325,30,ink)
  box(44,274,339,102,19,'#f9faf7',rule,2)
  icon('Save',95,325,33,ink);txt('Save to drafts',137,336,32,500,ink,'left',-1.23)
}
function button(p,display){
  const [x,y]=track([[44,1519,865],[51.42,1519,865],[51.96,1689,786],[52.96,1689,223],[53.83,1455,260],[56.25,1455,260]])
  const end=flow(56.25,58),w=290+64*p
  layer(display*(1-ease(55.96,56.73)),x,y,1-.06*softPress(A.publish)-.21*gate(51.42,51.99,53,53.8),0,()=>{
    box(-w/2,-52,w,104,21+31*p,green)
    fade(1-p,()=>{
      icon('Send',-86,0,37);txt('Publish',24,14,39,600,paper,'center',-1.3)
    })
    layer(p,0,0,.93+.07*p,0,()=>{
      icon('Check',-116,0,43);txt('Published',26,14,39,600,paper,'center',-1.33)
    })
    const [u,v]=arc(49.69,50.99,-266,-191,49,11,-35)
    cursor(u,v,A.publish,gate(49.69,50.1,51.07,51.32))
  })
}
function portfolio(){
  const p=flow(51.54,53.8)
  layer(p,960,540+142*(1-p),.91+.09*p,-.022*(1-p),()=>{
    sheet(-811,-423,1622,846,42,'#f6f6ee','#ebf2e9',.82)
    txt('LIVING KNOWLEDGE PORTFOLIO',-711,-296,29,600,green,'left',4.6)
    txt('Selected focus & public evidence',-715,-181,74,'s',ink,'left',-2.9)
    txt('How we learn, remember and teach.',-711,-96,40,400,muted,'left',-1.36)
    line(-711,-34,711,-34,rule)
    txt('RECENT PUBLIC WORK',-709,42,29,600,muted,'left',3.24)
  })
}
function writing(){
  const b=time(),open=flow(43.12,44.93),writing=flow(44.1,45.76)
  const published=settle(51.06,.71),fold=flow(51.6,53.93),reduce=flow(56,58.14)
  const [x,y,w,h]=track([[43,1153,531,1270,654],[44.73,960,540,1660,838],[51.6,960,540,1660,838],[53.93,960,767,1424,287]])
  // Follow the title from the enlarged editor into the public work row.
  const camera=1+.077*gate(44.84,47,49.31,50.85)
  layer(1,960,540,camera,-.008*gate(44.85,47,49.18,50.92),()=>{
    g.translate(-960,-540)
    layer(1-reduce,960,540,1-.28*reduce,.035*reduce,()=>{
      g.translate(-960,-540)
      clip(0,0,1920,1080,0,()=>{
        if(b>51)portfolio()
      })
    })
    // A folded page sweeps from the review button across the reverse face.
    layer(open>0?1:0,mix(x,960,reduce),mix(y,322,reduce),1,0,()=>{
      if(open<1){
        let edge=660-1320*open
        g.beginPath();g.moveTo(-963,edge+148)
        g.bezierCurveTo(-329,edge+216,396,edge+10,963,edge-237)
        g.lineTo(963,580);g.lineTo(-963,580);g.closePath();g.clip()
      }
      const ww=mix(w,190,reduce),hh=mix(h,190,reduce)
      sheet(-ww/2,-hh/2,ww,hh,42-17*fold+19*reduce,'#fffef9','#e7e9df',.82-.74*fold)
      clip(-ww/2,-hh/2,ww,hh,32,()=>{
        fade(1-ease(51.62,52.33),tools)
        fade(ease(52.89,53.78)*(1-ease(56,56.73)),()=>{
          icon('BookOpen',-628,-72,36,ink);txt('Article',-591,-61,34,500,green)
          icon('ArrowUpRight',606,-65,44,ink)
        })
        const left=mix(-700,-645,fold),size=mix(90,61,fold),ty=mix(-90,24,fold)
        fade(1-ease(56.02,57.06),()=>{
          lineIn(title,left,ty,size,settle(44.25,1.65),600,ink,'left',-.048)
          reveal(left-8,4,1397,99,settle(45.16,1.45),()=>{
            txt(first,left,mix(57,98,fold),mix(59,39,fold),400,ink,'left',mix(-1.95,-1.23,fold))
          })
          fade(1-ease(51.6,52.39),()=>keys(body,left,157,59,A.compose,49.26,400,ink,-1.95))
        })
        fade(ease(56.88,57.74),()=>{
          box(-ww/2,-hh/2,ww,hh,40,'#060b0e');mark(0,0,hh)
        })
      })
    })
    button(published,ease(43.48,44.16))
  })
}
function signature(){
  const k=flow(58.15,59.67),tag=settle(58.78,1.51),cta=settle(60.55,1.45)
  const {paper,mint,ink}=P
  layer(1,960,0,1,0,()=>{
    mark(-266*k,322-60*k,190-10*k)
    const text=settle(58.58,1.24)
    reveal(-149,143,582,230,settle(59.11,1.03),()=>{
      txt('Upwrite',-147+107*(1-text),313,162,'s',paper,'left',-7.6)
    })
    lineIn('Knowledge worth keeping.',0,568,133,tag,'s',paper,'center',-.053)
    const u=settle(59.7,1.36)
    layer(u,0,687+27*(1-u),1,0,()=>{
      txt('Read. Understand. Remember. Create.',0,0,49,400,mint,'center',-1.27)
    })
    layer(cta,0,862+61*(1-cta),1,0,()=>{
      box(-540,-61,500,122,61,mint)
      txt('Experience Upwrite',-323,15,41,600,ink,'center',-1.7)
      icon('ArrowRight',-111,0,48,ink)
      txt(url,35,16,47,500,paper,'left',-1.37)
    })
  })
}
module.exports={writing,signature}
