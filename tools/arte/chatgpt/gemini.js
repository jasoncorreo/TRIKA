// Gemini (Antigravity, el programa oficial de Google: agy) como relevo de ChatGPT para las imágenes.
// DECISIÓN DEL USUARIO (28-dic-2026): con su cuenta de Google, sin API de pago, y solo cuando ChatGPT se queda sin cupo, hasta un tope diario. Aparte de eso, solo si lo pide (--motor gemini).
// Las imágenes tienen un cupo aparte, menor que el que da «agy usage»: el 29-dic-2026 se agotó con 6 en dos días (429, vuelve el 4-ene-2027). COSTE es solo una estimación. Máximo 1024 px. Instalar y entrar: LEEME.md.
// Estado: node tools/arte/chatgpt/comun.js estado
'use strict';
const fs=require('fs'),path=require('path'),cp=require('child_process'),os=require('os');
const S=path.join(__dirname,'../originales').replace(/\\/g,'/'),LIBRO=S+'/gemini.json',BRAIN=os.homedir()+'/.gemini/antigravity-cli/brain/';
const AGY=os.homedir()+'/AppData/Local/agy/bin/agy.exe';
const TOPE_DIARIO=3,COSTE=0.05;	// imágenes de relevo por día (lo fija el usuario) · parte del cupo semanal que gasta una

/** Lo hecho con Gemini ({t, que}: sirve también para saber qué imágenes son suyas) y hasta cuándo hay que esperar si dijo basta. */
function libro(){try{return JSON.parse(fs.readFileSync(LIBRO,'utf8'));}catch(e){return {hechas:[],hasta:0};}}
function anotar(cambio){const l=libro();cambio(l);fs.mkdirSync(S,{recursive:true});fs.writeFileSync(LIBRO,JSON.stringify(l,null,1));}
const hoy=()=>libro().hechas.filter(h=>new Date(h.t).toDateString()===new Date().toDateString()).length;

function agy(args,cwd,ms){return new Promise(ok=>{let o='',e='';const p=cp.spawn(AGY,args,{cwd,windowsHide:true,stdio:['ignore','pipe','pipe']});
	const t=setTimeout(()=>cp.spawnSync('taskkill',['/PID',String(p.pid),'/T','/F']),ms);
	p.stdout.on('data',d=>o+=d);p.stderr.on('data',d=>e+=d);p.on('error',x=>{clearTimeout(t);ok({o,e:String(x.message)});});p.on('close',()=>{clearTimeout(t);ok({o,e});});});}

let visto=null;
/** Lo que queda del cupo semanal: {queda: 0-1, vuelve: ms}, o {error}. Se consulta como mucho cada 5 minutos. */
async function cupo(){if(visto&&Date.now()-visto.t<3e5)return visto;
	const r=await agy(['usage','--json'],os.tmpdir(),60000);
	try{const b=[].concat(...JSON.parse(r.o).command.data.groups.map(g=>g.buckets)).sort((a,c)=>a.remaining_fraction-c.remaining_fraction)[0];visto={t:Date.now(),queda:b.remaining_fraction,vuelve:Date.parse(b.reset_time)};}
	catch(e){visto={t:Date.now(),error:(r.e+' '+r.o).trim().slice(0,160)||'sin respuesta'};}
	return visto;}

/** ¿Se puede pedir una imagen? {ok} o {ok:false, motivo, hasta}. margen = parte del cupo semanal que hay que dejar sin usar; forzar = lo pidió el usuario: no cuenta el tope diario. */
async function libre(margen,forzar){
	if(!fs.existsSync(AGY))return {ok:false,motivo:'Gemini no está instalado'};
	const l=libro();if(l.hasta>Date.now()&&!(forzar&&l.fallo))return {ok:false,motivo:l.fallo?'Gemini falló hace poco':'Gemini sin cupo',hasta:l.hasta};
	if(!forzar&&hoy()>=TOPE_DIARIO)return {ok:false,motivo:'tope diario de Gemini',hasta:new Date().setHours(24,0,0,0)};
	const c=await cupo();if(c.error)return {ok:false,motivo:'Gemini: '+c.error};
	return c.queda<COSTE+(margen||0)?{ok:false,motivo:'cupo semanal de Gemini',hasta:c.vuelve}:{ok:true,queda:c.queda};}

/** Una imagen, con la misma respuesta que comun.js: {img, pct}, {hasta, motivo} si no hay cupo, o {error}. refs: rutas completas. */
async function pintar(texto,refs,registro,op){op=op||{};
	const p=await libre(op.margen,op.forzar);if(!p.ok)return p.hasta?{hasta:p.hasta,motivo:p.motivo,pct:p.motivo}:{error:p.motivo,pct:'?'};
	if(!op.forzar&&hoy()>=TOPE_DIARIO)return {hasta:new Date().setHours(24,0,0,0),motivo:'tope diario de Gemini',pct:'?'};	// otro hilo pudo gastar la última mientras se miraba el cupo
	const t=Date.now()+Math.random();anotar(l=>l.hechas.push({t,que:registro}));const deshacer=()=>anotar(l=>{l.hechas=l.hechas.filter(h=>h.t!==t);});
	// Carpeta aparte y vacía: así no lee el repositorio (gastaría cupo) ni puede tocarlo.
	const dir=fs.mkdtempSync(os.tmpdir()+'/trika-gemini-').replace(/\\/g,'/'),copias=refs.map((r,i)=>{const c=dir+'/ref'+(i+1)+path.extname(r);fs.copyFileSync(r,c);return c;});
	const orden='Use your built-in image generation tool'+(copias.length?' and attach these reference images to the image request, in this order: '+copias.join(' , '):'')+'. Use the aspect ratio and the background (transparent or opaque) that the request asks for. Do not run terminal commands and do not write any other file. Generate the image exactly once, never repeat it to improve it, then stop and answer only with the absolute path of the generated file.\n\n'+texto.replace(/^\$imagegen /,'');
	const r=await agy(['-p',orden,'--output-format','json','--model','gemini-helium-low','--print-timeout','9m','--settings','{"permissions":{"deny":["command(*)"]}}'],dir,600000);
	fs.rmSync(dir,{recursive:true,force:true});visto=null;
	fs.mkdirSync(S+'/logs',{recursive:true});fs.writeFileSync(S+'/logs/'+registro+'_gemini.log',r.o+'\n'+r.e);
	let j={};try{j=JSON.parse(r.o);}catch(e){}
	const d=j.conversation_id&&BRAIN+j.conversation_id,im=d&&fs.existsSync(d)?fs.readdirSync(d).filter(f=>/\.(png|jpe?g|webp)$/i.test(f)).map(f=>d+'/'+f).sort((a,b)=>fs.statSync(b).mtimeMs-fs.statSync(a).mtimeMs)[0]:'';
	if(im){let png=im;if(!/\.png$/i.test(im)){png=im.replace(/\.\w+$/,'_png.png');cp.execFileSync('ffmpeg',['-y','-v','error','-i',im,png]);}	// las opacas llegan en JPEG
		const c=await cupo();return {img:png,pct:'Gemini, queda '+(c.error?'?':Math.round(c.queda*100)+'% de la semana')};}
	deshacer();const todo=r.o+' '+r.e;
	if(/RESOURCE_EXHAUSTED|QUOTA_EXHAUSTED|exhausted your capacity|quota reached|\b429\b/i.test(todo)){const m=todo.match(/resets? (?:after|in) (?:(\d+)h)?(?:(\d+)m)?/i),ms=m&&((+m[1]||0)*36e5+(+m[2]||0)*6e4),hasta=Date.now()+(ms||36e5)+60000;anotar(l=>{l.hasta=hasta;l.fallo=false;});return {hasta,motivo:'Gemini sin cupo',pct:'Gemini sin cupo'};}
	if(!op.forzar)anotar(l=>{l.hasta=Date.now()+36e5;l.fallo=true;});	// un fallo que no es de cupo: una hora de descanso, para que la cola no gaste la semana reintentando
	return {error:'Gemini: '+(j.error||j.response||todo).toString().trim().slice(-220).replace(/\s+/g,' '),pct:'?'};}

/** Una línea para comun.js estado. */
async function estado(){const p=await libre(0),c=fs.existsSync(AGY)?await cupo():{};return 'Gemini: '+(p.ok?'disponible':p.motivo+(p.hasta?' hasta '+new Date(p.hasta).toLocaleString('es-CR'):''))+' · hoy '+hoy()+' de '+TOPE_DIARIO+(c.queda===undefined?'':' · queda '+Math.round(c.queda*100)+'% de la semana');}
module.exports={TOPE_DIARIO,libre,pintar,estado};
