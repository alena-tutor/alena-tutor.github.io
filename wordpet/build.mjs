import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
const root=path.dirname(fileURLToPath(import.meta.url));
const read=name=>fs.readFile(path.join(root,name),'utf8');
const config=process.env.WORDPET_CONFIG_JSON?JSON.parse(process.env.WORDPET_CONFIG_JSON):JSON.parse(await read('deployment.example.json'));
if(!/^[a-zA-Z0-9_-]+$/.test(config.spreadsheetId)||!/^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec$/.test(config.webAppUrl)) throw Error('Invalid deployment configuration');
const core=await read('src/Core.js'),archive=await read('src/Archive.js'),speech=await read('src/Speech.js');
const petLibrary={};
const moodSource=JSON.parse(await read('src/pet-moods.json'));
for(const id of ['fox','cat','dog','dragon','pig']){
  const calm=(await read(`src/${id}-room.base64`)).trim();
  const moods={calm,sad:moodSource[id]?.sad,happy:moodSource[id]?.happy};
  if(Object.values(moods).some(value=>typeof value!=='string'||! /^[A-Za-z0-9+/=]+$/.test(value)))throw Error('Invalid pet artwork: '+id);
  petLibrary[id]=Object.fromEntries(Object.entries(moods).map(([mood,value])=>[mood,'data:image/jpeg;base64,'+value]));
}
// Only the login portrait ships in the initial document. Other art is fetched on demand.
const petArt={fox:petLibrary.fox.calm},moodArt={};
const pronunciation=await read('src/Pronunciation.js'),activity=await read('src/Activity.js');
const html=(await read('src/App.html')).replace('/*__CORE__*/',()=>core).replace('/*__PRONUNCIATION__*/',()=>pronunciation).replace('/*__ACTIVITY__*/',()=>activity).replace('/*__DEMO__*/','').replace('/*__PET_ART__*/',()=>JSON.stringify(petArt)).replace('/*__PET_MOODS__*/',()=>JSON.stringify(moodArt));
const server=(await read('src/Server.js')).replace('__DATABASE_ID__',()=>config.spreadsheetId).replace("webAppUrl: ''",()=>`webAppUrl: ${JSON.stringify(config.webAppUrl)}`);
const code=core.replace(/if \(typeof module[^\n]+\n?/,'')+'\n'+server+'\n'+archive+'\n'+speech+'\nconst PET_ART_LIBRARY_ = '+JSON.stringify(petLibrary)+';\nconst WORD_EXAMPLES_ = '+JSON.stringify(JSON.parse(await read('src/examples.json')))+';\nconst APP_HTML_ = '+JSON.stringify(html)+';\n';
new vm.Script(code);
await fs.mkdir(path.join(root,'output'),{recursive:true});
await fs.writeFile(path.join(root,'output/Code.gs'),code);
await fs.writeFile(path.join(root,'output/App.html'),html);
await fs.writeFile(path.join(root,'output/appsscript.json'),JSON.stringify({timeZone:'Asia/Irkutsk',runtimeVersion:'V8',exceptionLogging:'STACKDRIVER',webapp:{access:'ANYONE_ANONYMOUS',executeAs:'USER_DEPLOYING'},oauthScopes:['https://www.googleapis.com/auth/spreadsheets','https://www.googleapis.com/auth/drive','https://www.googleapis.com/auth/script.scriptapp','https://www.googleapis.com/auth/userinfo.email']},null,2));
console.log('WordPet production build ready. Student data is read from the private Google spreadsheet.');



