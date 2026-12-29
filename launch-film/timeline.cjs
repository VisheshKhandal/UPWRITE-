const fps=60, width=1920, height=1080
// Editorial time in seconds. All deliveries sample the same camera and cue sheet.
const beats={
  problem:0, question:1.55, collect:3.48, meet:4, read:7, zoom:8.1,
  select:8.65, highlight:9.55, note:10.18, save:12.32,
  connect:13, sourceA:14.12, sourceB:15.15, generate:15.95, insight:16.85,
  recall:20, flip:22.23, good:24.54, create:25, publish:29.78,
  portfolio:30.35, brand:32.9, lock:34.68, end:38
}
const films={
  film:{name:'Upwrite-Launch-38s',edits:[[38,0,38]]},
  cut:{name:'Upwrite-Launch-15s',edits:[[2.1,4.31,6.16],[2.25,8.25,10.22],[3.35,14.48,19.18],
    [2.1,20.72,24.62],[2.1,27.98,31.85],[3.1,33.85,37.99]]},
  bumper:{name:'Upwrite-Launch-6s',edits:[[1.3,8.65,9.59],[1.85,16.53,19.18],[2.85,33.95,37.99]]}
}
function edit(key){
  let offset=0
  const {name,edits}=films[key], clips=edits.map(([len,start,end])=>{
    const at=offset
    offset+=Math.round(len*fps)
    return {at,start,end,until:offset,rate:(end-start)/len}
  })
  return {key,name,frames:offset,duration:offset/fps,
    time(frame){const c=clips.find(c=>frame<c.until);return c.start+(frame-c.at)*c.rate/fps},
    cue(second){const c=clips.find(c=>second>=c.start&&second<c.end)
      return c?(c.at/fps+(second-c.start)/c.rate):null}}
}
module.exports={fps,width,height,beats,edit,films,url:'upwrite-eta.vercel.app'}
