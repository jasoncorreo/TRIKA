// Mapas de región, fondos e ilustraciones de la Aventura con ChatGPT (Codex). Solo si el usuario lo pide (regla de Codex).
// Uso: node tools/arte/chatgpt/escenarios.js [--ids costa,arena] [--hilos 3] [--rehacer]   (sin --rehacer, salta los que ya existen)
//      node tools/arte/chatgpt/escenarios.js --ids mapa_ferrum --corregir "qué cambiar, en inglés"   (repite la misma imagen cambiando solo eso; guarda la anterior como <id>_antes.png)
// Indicaciones: indicaciones_escenarios.txt (id|referencias|escena; una referencia es otro id de la lista, molino_interior, @personaje o #carta).
// Originales: ../originales/escenarios/<id>.png. Para revisar: ../originales/revisar_escenarios/<id>.webp; los aprobados se copian a img/aventura/{mapas,fondos}.
const fs=require('fs'),path=require('path'),cp=require('child_process'),os=require('os');
const AQUI=__dirname.replace(/\\/g,'/'),RAIZ=path.join(__dirname,'../../..').replace(/\\/g,'/'),S=RAIZ+'/tools/arte/originales',ORI=S+'/escenarios',REV=S+'/revisar_escenarios';
[ORI,REV,S+'/logs',S+'/trabajo'].forEach(d=>fs.mkdirSync(d,{recursive:true}));
const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i<0?d:(process.argv[i+1]||true);};
const H=+arg('hilos',3),IDS=arg('ids','')?String(arg('ids','')).split(','):null,CORREGIR=String(arg('corregir','')),REHACER=process.argv.includes('--rehacer')||!!CORREGIR;
const orig=id=>ORI+'/'+id+'.png',MAPA=RAIZ+'/img/aventura/mapas/mundo.jpg',MOLINO=RAIZ+'/img/aventura/fondos/molino_interior.jpg';
const rutaRef=r=>r==='molino_interior'?MOLINO:r[0]==='#'?(d=>d&&RAIZ+'/img/cards/'+d)(fs.readdirSync(RAIZ+'/img/cards').find(n=>n.startsWith(r.slice(1)+'-'))):r[0]==='@'?S+'/personajes/'+r.slice(1)+'_A.png':orig(r);
const todas=fs.readFileSync(AQUI+'/indicaciones_escenarios.txt','utf8').trim().split('\n').map(l=>{const [id,refs,...d]=l.trim().split('|');return {id,refs:refs?refs.split(','):[],p:d.join('|')};});
const cola=todas.filter(x=>IDS?IDS.includes(x.id)&&(REHACER||!fs.existsSync(orig(x.id))):!fs.existsSync(orig(x.id)));
const log=t=>{const l=new Date().toTimeString().slice(0,8)+' '+t;fs.appendFileSync(S+'/marcha_escenarios.log',l+'\n');console.log(l);};
const espera=ms=>new Promise(r=>setTimeout(r,ms));
const ESTILO=`STYLE: attached image 1 was painted for this same game and is already approved: match its hand, richness of materials, level of detail and finish. Semi-realistic hand-painted fantasy digital painting for a collectible card game, visible painterly brushwork, believable materials (weathered bronze, carved wood, pale stone), gentle storybook solemnity, suitable for all ages.`;
const EVITA=`AVOID: any text, letters, numbers, numerals or runes, logos, watermark, signature, user interface, frames or borders; anime, flat cartoon, 3D render look, photograph; modern objects; gore; resemblance to locations or characters of existing games or films.`;
function pedido(x){if(CORREGIR)return `$imagegen Edit the attached image and return exactly ONE landscape image, 1536x1024, opaque. Do not read the repository and do not create, copy or edit any file: only generate the image, then stop.
Keep the attached picture as it is: same composition, positions, camera, colours, light, brushwork and details. Change ONLY this: ${CORREGIR}.
${EVITA}`;
	const cab='$imagegen Generate exactly ONE landscape image, 1536x1024, opaque. Do not read the repository and do not create, copy or edit any file: only generate the image, then stop.\n';
	if(/^mapa_/.test(x.id))return cab+`WHAT IT IS: a painted region map for a fantasy adventure game; the game draws its own markers and routes on top.
${x.p}.
COMPOSITION: tilted bird's-eye view that fills the whole frame. Each place must sit exactly at its given position, small enough to leave calm uncluttered ground around it, and clearly recognizable. Do not draw roads, dotted lines, markers, compass, labels or a legend.
${ESTILO} Same parchment texture, same height of view and same ink-and-paint treatment as attached image 1, which is the world map this region belongs to.
${EVITA}`;
	if(/^ILLUSTRATION\. /.test(x.p))return cab+`WHAT IT IS: a full-screen story illustration for a visual novel.
SCENE: ${x.p.replace(/^ILLUSTRATION\. /,'')}.
COMPOSITION: cinematic, one clear focal point near the horizontal center and in the upper two thirds, so it also works when only the central vertical strip is visible on a phone; the lower third simple and dark, because a dialogue box covers it.
${ESTILO} Attached image 1 is only a style reference unless the scene says otherwise.
${EVITA}`;
	return cab+`WHAT IT IS: a full-screen background for a visual novel; character sprites stand in front of it and a dialogue box covers the bottom.
SCENE: ${x.p}.
COMPOSITION: wide eye-level view. The interesting shapes at the left and right sides and along the top; open calm space at left, center and right for standing characters; the lower third simple, empty ground that falls into darkness. It must also work when only the central vertical strip is visible on a phone. No people, no creatures, no animals.
${ESTILO} Attached image 1 is only a style reference: do not copy its place or its objects.
${EVITA}`;}
function codex(texto,refs){return new Promise(ok=>{const a=['exec','-C','"'+S+'/trabajo"','-s','workspace-write','--skip-git-repo-check'];refs.forEach(r=>a.push('-i','"'+r+'"'));a.push('-');
	const p=cp.spawn('codex',a,{shell:true,windowsHide:true});let o='';p.stdout.on('data',d=>o+=d);p.stderr.on('data',d=>o+=d);
	const t=setTimeout(()=>{cp.spawnSync('taskkill',['/PID',String(p.pid),'/T','/F']);},600000);p.on('close',cod=>{clearTimeout(t);ok({cod,o});});p.stdin.end(texto);});}
function uso(sid){try{const d=new Date();for(const dd of [d,new Date(d-864e5)]){const dir=path.join(os.homedir(),'.codex/sessions',String(dd.getFullYear()),String(dd.getMonth()+1).padStart(2,'0'),String(dd.getDate()).padStart(2,'0'));
	const f=fs.existsSync(dir)&&fs.readdirSync(dir).find(x=>x.includes(sid));if(!f)continue;for(const l of fs.readFileSync(path.join(dir,f),'utf8').trim().split('\n').reverse()){if(!l.includes('"token_count"'))continue;const r=JSON.parse(l).payload.rate_limits;if(r&&r.primary)return r;}}}catch(e){}return null;}
let pausa=0,vivos=0;const fallos={};
async function hilo(){while(cola.length||vivos){while(Date.now()<pausa)await espera(10000);
	const i=cola.findIndex(x=>x.refs.every(r=>fs.existsSync(rutaRef(r))));if(i<0){if(!vivos){cola.splice(0).forEach(x=>log('SIN REFERENCIA '+x.id+': '+x.refs.filter(r=>!fs.existsSync(rutaRef(r))).join(', ')));break;}await espera(5000);continue;}
	const x=cola.splice(i,1)[0],t=Date.now();vivos++;
	const antes=ORI+'/'+x.id+'_antes.png';if(CORREGIR)fs.copyFileSync(orig(x.id),antes);
	const r=await codex(pedido(x),CORREGIR?[antes]:[/^mapa_/.test(x.id)?MAPA:MOLINO].concat(x.refs.filter(q=>q!=='molino_interior').map(rutaRef)));fs.writeFileSync(S+'/logs/escenario_'+x.id+'.log',r.o);
	const m=r.o.match(/session id: ([0-9a-f-]+)/i),u=m&&uso(m[1]),dir=m&&path.join(os.homedir(),'.codex/generated_images',m[1]);
	const im=dir&&fs.existsSync(dir)?fs.readdirSync(dir).filter(f=>/\.png$/i.test(f)).map(f=>path.join(dir,f)).sort((a,b)=>fs.statSync(b).mtimeMs-fs.statSync(a).mtimeMs):[],pct=u?u.primary.used_percent+'%/'+(u.secondary?u.secondary.used_percent:'?')+'%':'?';
	if(!im.length){if(/usage limit|rate limit|limit reached|too many requests|\b429\b/i.test(r.o.slice(-3000))){cola.unshift(x);pausa=(r.o.slice(-9000).match(/resets_at\W+(\d{10})/)||[])[1]*1000+60000||(u&&u.primary.used_percent>=95?u.primary.resets_at*1000+60000:Date.now()+300000);log('LIMITE ('+pct+'): espero hasta '+new Date(pausa).toTimeString().slice(0,5));}
		else{fallos[x.id]=(fallos[x.id]||0)+1;if(fallos[x.id]<2)cola.push(x);log('FALLO '+x.id+' ('+pct+') '+r.o.trim().slice(-200).replace(/\s+/g,' '));}}
	else{fs.copyFileSync(im[0],orig(x.id));let nota='';try{cp.execFileSync('ffmpeg',['-y','-v','error','-i',orig(x.id),'-vf','scale=1536:-2:flags=lanczos','-c:v','libwebp','-quality','84','-compression_level','6',REV+'/'+x.id+'.webp']);const cb=fs.readFileSync(orig(x.id)).subarray(16,24),pr=cb.readUInt32BE(0)/cb.readUInt32BE(4);nota=(Math.abs(pr-1.5)>0.03?'AVISO formato '+cb.readUInt32BE(0)+'x'+cb.readUInt32BE(4)+' (rehacer) · ':'')+Math.round(fs.statSync(REV+'/'+x.id+'.webp').size/1024)+' KB';}catch(e){nota='AVISO al convertir: '+String(e.message).slice(0,160);}
		log('OK '+x.id+' '+Math.round((Date.now()-t)/1000)+'s uso '+pct+' · '+nota);
		if(u&&u.primary.used_percent>=98){pausa=u.primary.resets_at*1000+60000;log('Cupo casi agotado: espero hasta '+new Date(pausa).toTimeString().slice(0,5));}}
	vivos--;}}
if(require.main!==module)module.exports={todas,pedido,rutaRef};
else{require('./comun.js').ocupar('escenarios');log('INICIO '+cola.length+' escenarios, '+H+' hilos');Promise.all([...Array(H)].map((_,k)=>espera(k*2500).then(hilo))).then(()=>log('FIN'));}
