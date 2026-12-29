// Recreate the exact same source events in the same order and with the
// same seeded noise stream. Export tails separately for independent editing.
const fs=require('node:fs'),path=require('node:path')
const {output,rate,beat}=require('./timeline.cjs')
const {bus,wave,size}=require('./studio.cjs')
const {design}=require('./effects.cjs')
fs.mkdirSync(path.join(output,'Effects'),{recursive:true})
const fx=bus(902)
for(const [name,at,draw] of design(fx)){
  fx.l.fill(0);fx.r.fill(0)
  draw()
  fx.delay(.074,.17,.21);fx.delay(beat*.375,.09,.18)
  const start=Math.round(at*beat*rate)
  let n=start,peak=0
  for(let i=start;i<size;i++){
    const v=Math.max(Math.abs(fx.l[i]),Math.abs(fx.r[i]))
    if(v>peak)peak=v
    if(v>1e-6)n=i
  }
  const end=Math.min(n+Math.round(.05*rate),size)
  for(let i=start;i<end;i++){
    fx.l[i]*=.5/peak;fx.r[i]*=.5/peak
  }
  wave('Effects/'+name,fx.l,fx.r,start,end)
}
