const path=require('node:path'),fs=require('node:fs')
// Use the existing ad and app installs in the project, or a local npm install.
const roots=[__dirname,path.resolve(__dirname,'../tmp/upwrite-ad/runtime'),path.resolve(__dirname,'../client')]
const resolve=name=>require.resolve(name,{paths:roots})
function binary(name){
  if(process.env[name.toUpperCase()])return process.env[name.toUpperCase()]
  try{return resolve('@'+name+'-installer/win32-x64/'+name+'.exe')}catch{return name}
}
const output=path.resolve(__dirname,'../output/Launch'),scratch=path.resolve(__dirname,'../tmp/launch-review')
for(const dir of [output,scratch])fs.mkdirSync(dir,{recursive:true})
module.exports={resolve,dep:name=>require(resolve(name)),binary,output,scratch}
