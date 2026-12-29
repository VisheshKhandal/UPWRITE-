const {cues:A,beat,rate}=require('./timeline.cjs')
const {bus,hz,tau}=require('./studio.cjs')
const {exp,sin,cos,PI}=Math
function design(fx){
  const {pluck,event,noise}=fx
  function click(at,n,gain=.106,pan=.08){
    let v=0
    event(at,.085,gain,pan,t=>{
      v+=.64*(noise()-v)
      return .8*v*exp(-198*t)+sin(tau*hz(n)*t+.61*exp(-t*145))*exp(-88*t)+.4*sin(tau*hz(n+19)*t)*exp(-135*t)
    })
  }
  function brush(at,len,amp,pan,direction=1){
    let lp=0,hp=0
    event(at,len,amp*.32,pan,t=>{
      const k=t/len
      const cutoff=.024+.2*(direction===1?k:1-k)
      lp+=cutoff*(noise()-lp);hp+=.025*(lp-hp)
      return (lp-hp)*sin(PI*k)**1.4
    })
  }
  function glide(at,sec,n,m,amp,pan){
    const a=hz(n),d=hz(m)-a
    event(at,sec,amp,pan,t=>sin(tau*(a*t+d*t*t/(2*sec))+.3*sin(t*832))*sin(PI*t/sec)**1.5)
  }
  // Just the leading edge of the sonic signature recurs during the film.
  function sign(at,base,gain){
    for(const [delay,interval,pan,decay] of [[0,0,-.25,.35],[.375,7,.27,.27],[1,14,0,.84]]){
      pluck(at+delay,base+interval,gain,pan,decay,1.18)
      pluck(at+delay+.013,base+interval-12,gain*.47,-pan,decay+.18,.53)
    }
  }
  return [
    ['01-Saved-pages',0,()=>{
      for(let [at,p] of [[.19,.55],[.61,-.61],[1.16,.59],[1.68,-.32]]){
        brush(at,.179,.13,p);click(at+.22,65,.061,p)
      }
    }],
    ['02-Collect',A.gather,()=>{brush(5,.43,.12,-.37);brush(5.34,.46,.13,.45,-1);glide(5.35,.31,44,56,.055,.1)}],
    ['03-Upwrite',A.logo,()=>{pluck(6,61,.094,-.24,.32,1.01);pluck(6.375,68,.072,.18,.25,.87)}],
    ['04-Open-reader',A.book,()=>{glide(9,.39,49,61,.045,.16);brush(9,.55,.154,.28)}],
    ['05-Selection',A.select,()=>{click(12.5,73,.093,-.27);brush(12.5,.57,.082,-.17)}],
    ['06-Highlight',A.highlight,()=>{click(14.5,75,.155);glide(14.5,.29,68,76,.054,-.22);pluck(15,76,.042,.17,.18,.46)}],
    ['07-Open-notebook',A.note,()=>{click(16,68,.141);brush(16,.23,.095,.48,-1)}],
    ['08-Note-keys',A.type,()=>{for(let i=0;i<9;i++)click(A.type+i*.2+noise()*.052,65+noise()*4,.049,.34+noise()*.09)}],
    ['09-Save-note',A.save,()=>{click(20,79,.133);pluck(20.08,73,.068,.19,.21,.54)}],
    ['10-Excerpt-lift',A.hinge,()=>{glide(21,.28,49,56,.063,-.47);brush(21,.5,.1,-.51,-1)}],
    ['11-Select-sources',A.left,()=>{click(23,68,.141,-.48);click(23.27,73,.12,-.44);pluck(23.27,66,.064,-.42,.2,.87)}],
    ['12-Second-source',A.right,()=>{click(26,76,.148,.38);pluck(26.1,69,.073,.41,.26,.72)}],
    ['13-Generate',A.draft,()=>{click(28,61,.138,-.48);brush(28.12,.27,.103,-.26)}],
    ['14-Convergence',A.merge,()=>{
      for(let i=0;i<4;i++)pluck(29+i*.5,[59,64,68,71][i],.064+i*.012,[.46,-.27,.16,-.08][i],.39,.78)
      brush(29.63,.69,.116,0)
    }],
    ['15-Understanding',A.insight,()=>{pluck(31,76,.105,.12,.78,.61);pluck(31.02,68,.099,-.2,.8,.93);pluck(31.25,71,.063,.41,.49,.41)}],
    ['16-Practice',A.recall-1.5,()=>{brush(34.5,.57,.13,.26,-1);click(36,64,.095,.3)}],
    ['17-Rotation',A.flip-.16,()=>{click(38.84,68,.112);brush(38.92,.32,.151,.47);brush(39.29,.34,.166,-.43,-1);glide(39.08,.28,53,43,.056,.18);click(40,63,.121)}],
    ['18-Good',A.good,()=>{click(43,71,.131,.25);pluck(43.04,71,.08,.29,.31,.79)}],
    ['19-Editor',A.write-.65,()=>{brush(43.35,.71,.104,.22);glide(43.6,.29,52,64,.055,-.1)}],
    ['20-Writing',A.compose,()=>{for(let i=0;i<12;i++)click(A.compose+i*.162+noise()*.043,62+noise()*7,.038,noise()*.26)}],
    ['21-Publish',A.publish,()=>{click(51,76,.146,.48);pluck(51.04,68,.11,.14,.34,.91);pluck(51.4,76,.11,.32,.56,.69)}],
    ['22-Portfolio',A.portfolio,()=>{glide(53,.255,47,52,.053,0);pluck(53.06,63,.078,.06,.63,.51)}],
    ['23-Brand',A.sign,()=>sign(58,61,.143)]
  ]
}
module.exports=()=>{
  const sum=bus(902),cueSheet=[]
  for(const [name,at,draw] of design(sum)){
    draw();cueSheet.push({name,beat:at,frame:Math.round(at*32),sample:Math.round(at*rate*beat)})
  }
  sum.delay(.074,.17,.21);sum.delay(beat*.375,.09,.18)
  return {sum,cueSheet}
}
module.exports.design=design
