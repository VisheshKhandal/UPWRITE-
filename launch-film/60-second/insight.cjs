const {g,P,layer,box,line,txt,width,gradient,light,clip}=require('../v3/motion.cjs')
const {title}=require('../v3/reading.cjs')

function ease(b,a,z) {
  const p=Math.max(0,Math.min(1,(b-a)/(z-a)))
  return p*p*(3-2*p)
}

function trace(x,y,u,v,direction,progress,alpha){
  if(progress<=0 || alpha<=0)return
  layer(alpha,0,0,1,0,()=>{
    g.beginPath()
    g.moveTo(x,y)
    g.bezierCurveTo(x,y-39,u+direction*92,v+43,u,v)
    g.lineWidth=1.7
    g.strokeStyle=gradient(x,y,u,v,'#b5e7c0','#61caa97a','#61caa91a')
    g.setLineDash([progress*385,1000])
    g.stroke()
  })
}
// The long edit gives the two source passages a dedicated moment of
// comparison. This is editorial artwork inside the film, not a new UI.
function insight(source) {
  const up=ease(source,31.12,31.86)
  const away=ease(source,33.7,34.35)
  if(up<=0 || away>=1)return

  const alpha=up*(1-away)
  layer(alpha,0,0,1,0,()=>{
    clip(169,648,1582,272,30,()=>{
      box(170,676,1580,244,26,gradient(170,687,1725,930,'#152c23','#10231c','#101d18'))
      light(961,728,755,167,'#3a6c56',.26)
      const foot=ease(source,31.45,32.22)
      const rules=ease(source,31.71,32.65)
      trace(528,747,777,674,-1,rules,.67)
      trace(1392,747,1143,674,1,rules,.67)
      layer(foot,0,37*(1-foot),1,0,()=>{
        const records=[[528,'Explain it in simple words.',title],[1392,'Notice where you get stuck.','Finding the Gaps']]
        for(const [x,excerpt,sourceTitle] of records){
          line(x-274,747,x+274,747,'#5b826c',1.6)
          txt(excerpt,x,811,40,500,P.paper,'center',-1.45)
          txt(sourceTitle,x,871,31,400,P.sage,'center',-.7)
        }
      })
    })
  })
}
module.exports=insight
