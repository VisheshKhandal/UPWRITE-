const {g,B,P,time,mix,ease,flow,gate,out,layer,fade,txt,headline,icon,sheet,line,box,mark,width,gradient}=require('./stage.cjs')
const {mint,paper,sage,ink}=P
// Positions are optical centres. The front article migrates into the reader.
const scraps=[
  [145,518,-.13,.84,'BookOpen','Article','The Science of Memory','Why we lose the things we learn'],
  [1800,555,.15,.92,'StickyNote','Note','Try this after class.','Can I recall it without looking?'],
  [935,43,.04,.81,'Highlighter','Highlight','“Recall takes practice.”','How Memory Works'],
  [1000,1080,-.065,1.08,'StickyNote','Note','Close the book first.','A test for tomorrow'],
  [382,205,-.099,1.01,'Bookmark','Saved','Finding the Gaps','A different way to study'],
  [1561,855,-.103,1.06,'Highlighter','Highlight','“Start with one idea.”','The Art of Explanation'],
  [1610,211,.087,1.04,'Bookmark','Saved','Learning Out Loud','Why a listener changes things'],
  [336,879,.079,1.13,'Bookmark','Saved','How to Learn by Teaching','A simple exercise for deeper learning']
]
function opening(){
  const t=time(),gather=flow(B.collect,4.63),ask=flow(1.32,2.24),shift=flow(5.98,7.24)
  for(let i=0;i<scraps.length;i++){
    let [x,y,r,s,k,label,title,desc]=scraps[i]
    const enter=i===7||i===4?1:out([.18,.55,.72,.95,0,.38,.02,0][i], [.89,1.28,1.39,1.62,0,1.12,.78,0][i])
    const z=(i<4?.76:1)*(1-.68*ask)+.68*gather
    const dr=1+.15*ask+.018*t+.34*(1-enter),m=flow(B.collect+.03*(7-i),4.61+.028*(7-i))
    const sx=mix(960+(x-960)*dr,960+(i-3.5)*111,m)
    const sy=mix(540+(y-540)*dr,994+Math.abs(i-3.5)*14,m)
    layer(z*enter*(1-ease(4.55,4.98)),sx,sy,mix(s*(1+.018*t),.87,m),mix(r+.013*Math.sin(t+i),(i-3.5)*.041,m),()=>{
      sheet(-324,-113,648,226,25,gradient(-310,-110,248,130,i%3?'#203a30':'#304339','#111c18'),'#517260')
      fade(1-ease(3.61,4.22),()=>{
      icon(k,-274,-65,32);txt(label,-240,-55,26,500,mint)
      txt(title,-288,15,41,600,paper,'left',-1.6)
      txt(desc,-287,71,29,400,sage,'left',-.6)
      })
    })
  }
  const leave=flow(3.30,3.97)
  layer(1-leave,960,540-66*ask-185*leave,1+.022*t-.16*leave,0,()=>{
    headline('You save','so much.',0,49,141,1)
    headline('But how much','stays with you?',0,189,104,out(B.question,2.27))
  })
  const arrive=out(3.81,4.58)
  layer(arrive*(1-ease(6,6.55)),960,402+110*(1-arrive)-345*shift,.95+.05*arrive-.08*shift,0,()=>{
    mark(-491,-42,168)
    headline('Meet','Upwrite.',84,10,153,arrive)
    let p=out(4.21,4.96)
    fade(p,()=>txt('Turn what you read into what you know.',0,132+28*(1-p),47,400,paper,'center',-1.35))
  })
}
module.exports=opening
