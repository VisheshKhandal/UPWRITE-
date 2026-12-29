const {P,time,mix,flow,out,gate,ease,layer,fade,txt,headline,icon,mark,width,line,box}=require('./stage.cjs')
const {url}=require('./timeline.cjs')
const {mint,ink,paper,sage}=P
function brand(){
  const arrive=flow(32.28,33.28),spread=flow(32.97,33.97),tag=out(33.32,34.23),action=out(33.94,34.68)
  layer(1,960,540,1,0,()=>{
    mark(-241*spread,928*(1-arrive)-281*spread,221-53*spread)
    layer(ease(33.55,33.98),111+177*(1-spread),-236+23*(1-spread),1,0,()=>txt('Upwrite',0,0,151,'s',paper,'center',-7.5))
    headline('Knowledge worth','keeping.',0,8,120,tag)
    fade(out(33.73,34.48),()=>txt('Read. Understand. Remember. Create.',0,123,44,400,sage,'center',-.95))
    layer(action,0,303+41*(1-action),1,0,()=>{
      box(-577,-63,590,126,63,mint)
      txt('Start your learning journey',-311,13,36,600,ink,'center',-1.18)
      icon('ArrowRight',-53,0,46,ink)
      txt(url,76,14,45,500,paper,'left',-.8)
    })
  })
}
module.exports=brand
