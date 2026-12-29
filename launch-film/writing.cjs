const {g,B,P,PI,time,mix,ease,flow,out,gate,press,layer,fade,clip,txt,headline,icon,sheet,line,box,width,gradient,cursor,type}=require('./stage.cjs')
const {mint,paper,sage,ink,white}=P
const title='What Teaching Sam Taught Me',first='I thought I knew it. Then Sam asked why.'
const second='That pause told me what to study next.'
const rule='#c9d7cf',muted='#476456',green='#246b53'
function controls(){
  const tools=['Heading','Bold','Italic','Underline','List','Quote','Link2']
  tools.forEach((tool,i)=>icon(tool,-679+i*89,-276,38,ink))
  txt('Insert',-89,-264,32,500,ink);icon('ChevronDown',24,-274,30,ink)
  icon('Ellipsis',136,-273,34,ink);txt('More',172,-263,32,500,ink)
  line(-700,-210,700,-210,rule);line(-700,202,700,202,rule)
  icon('Globe',-670,284,36,ink);txt('Public',-629,296,33,500,ink);icon('ChevronDown',-499,285,30,ink)
  box(43,235,348,99,19,'#f9faf7',rule,2)
  icon('Save',98,284,36,ink);txt('Save to drafts',143,296,32,500,ink,'left',-1.2)
  const k=press(B.publish)
  layer(1,557,284,1-.044*k,0,()=>{
    box(-142,-50,284,100,19,green)
    icon('Send',-85,0,35);txt('Publish',22,13,37,600,white,'center',-1.1)
  })
  const move=flow(29.16,29.79)
  cursor(260+320*move,114+182*move-34*Math.sin(PI*move),B.publish,gate(29.18,29.38,29.83,30.03))
}
function portfolio(k){
  layer(k,960,300-39*k,1,0,()=>{
    icon('Check',-245,-109,51)
    txt('Published',-193,-88,76,'s',paper,'left',-3.2)
    sheet(-790,0,1580,712,40,'#f3f6f1','#e8f4ec')
    txt('LIVING KNOWLEDGE PORTFOLIO',-697,95,28,600,green,'left',4.3)
    txt('Selected focus & public evidence',-700,186,68,'s',ink,'left',-2.45)
    txt('How we learn, remember and teach.',-695,257,38,400,muted,'left',-1.15)
    line(-699,314,699,314,rule)
    txt('RECENT PUBLIC WORK',-697,388,27,600,muted,'left',3.35)
  })
}
function writing(){
  const open=flow(24.6,25.68),day=flow(24.89,25.58),pull=flow(29.92,30.99),end=flow(32.16,33.38)
  const cy=mix(604,540,open)+77*flow(25.15,25.95)
  const zoom=1+.052*ease(26,29.5)
  layer(gate(25.49,26.04,29.74,30.32),960,147-121*pull,1,0,()=>{
    headline('Create something of','your own.',0,0,96,out(25.51,26.1))
  })
  layer(1-end,960,540-495*end,1-.12*end,-.023*end,()=>{
    g.translate(-960,-540)
    portfolio(flow(30.01,30.93))
    const w=mix(1302+278*open,1410,pull),h=mix(606+172*open,236,pull)
    const s=mix(zoom,1,pull)
    layer(day>0?1:0,960,mix(cy,814,pull),s,0,()=>{
      // Light paper unfurls up the retained card. Keep both surfaces opaque.
      if(day<1){
        const edge=620-1240*day
        g.beginPath();g.moveTo(-990,edge-180);g.quadraticCurveTo(0,edge-140,990,edge+170)
        g.lineTo(990,700);g.lineTo(-990,700);g.closePath();g.clip()
      }
      sheet(-w/2,-h/2,w,h,39-14*pull,'#fcfcf8','#d4e1d7',.85*(1-pull))
      fade(1-ease(29.87,30.32),controls)
      fade(ease(30.5,30.98),()=>{
        icon('BookOpen',-621,-65,28,ink)
        txt('Article',-590,-55,30,500,green)
        icon('ArrowUpRight',619,-47,39,ink)
      })
      const x=mix(-695,-635,pull)
      fade(out(25.28,25.81),()=>{
        txt(title,x,mix(-67,21,pull),mix(83,56,pull),600,ink,'left',mix(-3.85,-2.3,pull))
        txt(first,x,mix(43,81,pull),mix(54,36,pull),400,pull>.95?muted:ink,'left',mix(-1.68,-1,pull))
        fade(1-ease(29.87,30.29),()=>type(second,x,127,54,26.48,28.78,ink,400,-1.68))
      })
    })
  })
}
module.exports=writing
