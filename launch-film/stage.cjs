const {dep,resolve}=require('./tools.cjs')
const {createCanvas,loadImage,GlobalFonts}=dep('@napi-rs/canvas')
const {width:W,height:H,beats:B}=require('./timeline.cjs')
const PI=Math.PI,C=createCanvas(W,H),assets={}
let g=C.getContext('2d')
function target(canvas,fn){const old=g;g=canvas.getContext('2d');try{fn(g)}finally{g=old}}
exports.target=target
const P={paper:'#F6F4EC',white:'#f4f7f4',mint:'#86E7C4',sage:'#B3C7BE',muted:'#91a79f',ink:'#0a2019',
  edge:'#42564d',surface:'#141716',elevated:'#19211e',accent:'#45b28d',bg:'#08130f',rule:'#34453d'}
const {paper,white,mint,sage,ink}=P
async function preload(){
  for(const w of [400,500,600,700]){
    const file=resolve('@fontsource/inter/files/inter-latin-'+w+'-normal.woff2')
    if(!GlobalFonts.registerFromPath(file,'Inter'+w))throw Error(file)
  }
  if(!GlobalFonts.families.some(f=>f.family==='Georgia'))throw Error('Install Georgia regular and italic first')
  assets.logo=await loadImage(__dirname+'/mark.png')
  const react=dep('react'),dom=dep('react-dom/server'),lucide=dep('lucide-react')
  const groups=[
    [mint,'BookOpen Bookmark ArrowUpRight StickyNote Layers Highlighter Check Lock Sparkles Quote PenLine Files MoveUpRight Send'],
    [sage,'Share2 ArrowLeft Ellipsis Clock X Bookmark ArrowRight ChevronDown Globe'],
    [ink,'BookOpen ArrowRight Check Send Globe Bold Italic List Link2 ChevronDown Ellipsis Save Heading Underline Eye Quote Image ArrowUpRight'],
  ]
  for(const [color,names] of groups)for(const name of names.split(' ')){
    let svg=dom.renderToStaticMarkup(react.createElement(lucide[name],{color,size:144,strokeWidth:1.7}))
    assets[name+color]=await loadImage(Buffer.from(svg))
  }
}
let t=0
function seek(time){t=time;g.resetTransform();g.globalAlpha=1;g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high'}
const clamp=x=>Math.max(0,Math.min(1,x)),mix=(a,b,k)=>a+(b-a)*k
const q=(a,b)=>clamp((t-a)/(b-a)),ease=(a,b)=>{const x=q(a,b);return x*x*(3-2*x)}
const flow=(a,b)=>{let x=q(a,b);return x*x*x*(10+x*(6*x-15))}
const out=(a,b)=>1-(1-q(a,b))**4,gate=(a,b,c,d)=>ease(a,b)*(1-ease(c,d))
const press=(at,d=.22)=>Math.sin(PI*q(at-d*.5,at+d*.5))
function layer(alpha,x,y,s,r,fn){
  if(alpha<=0.0001||s<=0)return
  g.save();g.globalAlpha*=clamp(alpha);g.translate(x,y);g.rotate(r);g.scale(s,s);fn();g.restore()
}
const fade=(a,fn)=>layer(a,0,0,1,0,fn)
function rect(x,y,w,h,r){g.beginPath();g.roundRect(x,y,w,h,Math.max(0,Math.min(w/2,h/2,r)))}
function clip(x,y,w,h,r,fn){if(w<=0||h<=0)return;g.save();rect(x,y,w,h,r);g.clip();fn();g.restore()}
function box(x,y,w,h,r,c,b,l=1.6){
  if(w<=0||h<=0)return
  rect(x,y,w,h,r);g.fillStyle=c;g.fill()
  if(b){g.strokeStyle=b;g.lineWidth=l;g.stroke()}
}
function line(x,y,X,Y,c=P.rule,w=2){g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.strokeStyle=c;g.lineWidth=w;g.lineCap='round';g.stroke()}
function gradient(x,y,X,Y,...colors){let a=g.createLinearGradient(x,y,X,Y);colors.forEach((c,i)=>a.addColorStop(i/(colors.length-1),c));return a}
function sheet(x,y,w,h,r=34,c=P.surface,edge=P.edge,deep=1){
  // Feathered contact shadow with a thin edge facing the key light.
  for(let i=1;i<=9&&deep;i++){
    let d=i*i*.65*deep
    box(x-d,y+18*deep-d*.38,w+2*d,h+d*1.35,r+d,'#0007050a')
  }
  box(x,y,w,h,r,c,edge,2)
  box(x+1,y+1,w-2,h-2,r,gradient(x,y,x+w*.79,y+h,'#edfff609','#ffffff00','#0000000a'))
  line(x+r,y+1,x+w-r,y+1,gradient(x,y,x+w,y,'#dcfff443','#fafffa03'),1.6)
}
function font(size,face=500,tracking=0){
  g.font=(face==='i'?'italic ':'')+size+'px '+(typeof face==='string'?'Georgia':'Inter'+face)
  g.letterSpacing=tracking+'px';g.textBaseline='alphabetic'
}
function width(v,size,face,tracking=0){font(size,face,tracking);return g.measureText(v).width}
function txt(v,x,y,size,face=500,color=white,align='left',tracking=0){
  font(size,face,tracking);g.fillStyle=color;g.textAlign=align;g.fillText(v,x,y);return g.measureText(v).width
}
function headline(a,b,x,y,size,p=1,align='center',color=paper,accent=mint){
  let k=-size*.046,w=width(a,size,'s',k),u=width(b,size,'i',k),gap=b&&a?size*.24:0
  let left=x-(align==='center'?(w+u+gap)*.5:0)
  clip(left-size*.22,y-size*1.04,w+u+gap+size*.48,size*1.32,0,()=>{
    txt(a,left,y+size*1.35*(1-p),size,'s',color,'left',k)
    txt(b,left+w+gap,y+size*1.35*(1-p*p),size,'i',accent,'left',k)
  })
}
function icon(name,x,y,size,color=mint){
  const img=assets[name+color];if(!img)throw Error('missing icon '+name+color)
  g.drawImage(img,x-size/2,y-size/2,size,size)
}
function mark(x,y,size){
  clip(x-size/2,y-size/2,size,size,size*.226,()=>g.drawImage(assets.logo,x-size/2,y-size/2,size,size))
}
function cursor(x,y,at,a){
  layer(a,x,y,.95-press(at)*.14,-.13,()=>{
    g.beginPath();g.moveTo(0,0)
    for(let [u,v] of [[5,49],[17,37],[27,56],[37,51],[27,32],[44,30]])g.lineTo(u,v)
    g.closePath();g.lineJoin='round';g.lineWidth=5;g.strokeStyle='#0a1712';g.stroke();g.fillStyle=white;g.fill()
  })
}
function type(v,x,y,size,a,b,col=white,weight=400,track=-1){
  const p=q(a,b),n=Math.floor((p+.013*Math.sin(p*PI*6))*v.length)
  const w=txt(v.slice(0,n),x,y,size,weight,col,'left',track)
  if(t>=a&&t<b+.26)line(x+w+5,y-size*.82,x+w+5,y+size*.15,P.accent,3)
}
module.exports={C,g,W,H,B,P,PI,createCanvas,target,preload,seek,time:()=>t,clamp,mix,q,ease,flow,out,gate,press,layer,fade,clip,box,line,gradient,sheet,width,txt,headline,icon,mark,cursor,type}
