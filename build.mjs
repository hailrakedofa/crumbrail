import {readFileSync,writeFileSync} from 'node:fs';
const root=new URL('.',import.meta.url);
let html=readFileSync(new URL('src/template.html',root),'utf8');
for(const [token,file] of Object.entries({CSS:'style.css',CORE:'core.js',EXAMPLES:'examples.js',APP:'app.js'})) {
  const marker='/*__'+token+'__*/';
  if (html.split(marker).length!==2) throw Error('Missing or duplicated marker: '+marker);
  html=html.replace(marker,()=>readFileSync(new URL('src/'+file,root),'utf8'));
}
writeFileSync(new URL('Crumbrail.html',root),html);
