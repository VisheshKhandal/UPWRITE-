const {g,P,time,createCanvas,flow,ease,layer,fade,gradient,box}=require('./stage.cjs')
// A raking light across layered sheets. Render the large still set once,
// then move the camera separately from the objects in the foreground.
let set
function paint(){
  set=createCanvas(2320,1440)
  const c=set.getContext('2d')
  c.fillStyle='#07110f';c.fillRect(0,0,2320,1440)
  function pool(x,y,r,color){
    const d=c.createRadialGradient(x,y,0,x,y,r)
    d.addColorStop(0,color);d.addColorStop(1,color+'00')
    c.fillStyle=d;c.fillRect(0,0,2320,1440)
  }
  pool(1150,-130,1390,'#234b3d');pool(2220,380,980,'#135242');pool(210,1270,1060,'#1d483c')
  for(let side of [0,1]){
    c.save()
    if(side){c.translate(2320,1440);c.rotate(Math.PI)}
    for(let i=0;i<6;i++){
      let d=i*58
      const fill=c.createLinearGradient(1690+d*.5,40,2160+d*.5,540)
      ;['#8be1bd22','#478d7440','#12362ceb','#071610ee','#020b09'].forEach((v,j)=>fill.addColorStop(j*.25,v))
      c.beginPath();c.moveTo(910+d,-160)
      c.bezierCurveTo(1770+d,96,1840+d,430,2440,1140-d*1.4)
      c.lineTo(2460,-200);c.closePath()
      c.fillStyle=fill;c.fill();c.lineWidth=1.3;c.strokeStyle='#95d5b334';c.stroke()
    }
    c.restore()
  }
  pool(1180,785,885,'#06130f')
  let data=c.getImageData(0,0,2320,1440),seed=73
  for(let i=0;i<data.data.length;i+=4){
    seed=seed*16807%2147483647
    const v=(seed/2147483647-.5)*7
    for(let j=0;j<3;j++)data.data[i+j]+=v
  }
  c.putImageData(data,0,0)
}
function world(){
  if(!set)paint()
  const t=time(),x=flow(3,8)-flow(11,15)+flow(18,22)-flow(31,36)
  layer(1,960+74*Math.sin(t*.32),540+40*Math.cos(t*.34),.97+.13*x,.035*Math.sin(t*.43),()=>g.drawImage(set,-1160,-720))
  fade(.38*(1-ease(2.6,5))+.29*ease(7.5,10)*(1-ease(12.5,14)),()=>box(0,0,1920,1080,0,'#030a09'))
  fade(.28*ease(15.4,17.8)*(1-ease(19,21))+.22*ease(32,34.7),()=>{
    box(0,0,1920,1080,0,gradient(0,0,1450,850,'#387a5c','#356b5500','#327d6211'))
  })
}
module.exports=world
