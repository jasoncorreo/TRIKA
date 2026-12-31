// Lo compartido por los generadores de imágenes con ChatGPT (Codex): turno, cupo y llamada.
// REGLA DEL USUARIO (26-dic-2026): ChatGPT no debe quedar ocioso, pero los recursos del juego (personajes, fondos, piezas) van antes que las cartas.
// Uso a mano mientras se trabaja con recursos: node tools/arte/chatgpt/comun.js reservar | liberar | estado
'use strict';
const fs=require('fs'),path=require('path'),cp=require('child_process'),os=require('os');
const RAIZ=path.join(__dirname,'../../..').replace(/\\/g,'/'),S=RAIZ+'/tools/arte/originales',USO=S+'/en_uso',VENTANA=S+'/cupo_diario.json',LIMITE=S+'/limite_chatgpt.json',gemini=require('./gemini.js');
fs.mkdirSync(USO,{recursive:true});fs.mkdirSync(S+'/logs',{recursive:true});fs.mkdirSync(S+'/trabajo',{recursive:true});
const DIA=864e5,TOPE_DIARIO=313;	// imágenes por día que dejó hacer ChatGPT el 25-dic-2026
const espera=ms=>new Promise(r=>setTimeout(r,ms));
/** Marca que un generador de recursos está en marcha; se borra sola al terminar el proceso. */
function ocupar(nombre){const f=USO+'/'+process.pid+'.txt';fs.writeFileSync(f,nombre);process.on('exit',()=>{try{fs.unlinkSync(f);}catch(e){}});for(const s of ['SIGINT','SIGTERM'])process.on(s,()=>process.exit(1));}
/** Quién tiene el turno, o "" si está libre. Las marcas de procesos ya cerrados se ignoran y se borran. */
function ocupado(){for(const n of fs.readdirSync(USO)){if(n==='reservado.txt')return 'reservado';const pid=parseInt(n,10);try{process.kill(pid,0);return fs.readFileSync(USO+'/'+n,'utf8');}catch(e){if(e.code==='EPERM')return n;try{fs.unlinkSync(USO+'/'+n);}catch(x){}}}return '';}
const GEN=os.homedir()+'/.codex/generated_images';
function fechas(){const r=[];if(fs.existsSync(GEN))for(const d of fs.readdirSync(GEN)){let L;try{L=fs.readdirSync(GEN+'/'+d);}catch(e){continue;}for(const f of L)if(/\.png$/i.test(f))r.push(fs.statSync(GEN+'/'+d+'/'+f).mtimeMs);}return r.sort((a,b)=>a-b);}
/** Imágenes hechas en la ventana diaria actual. La ventana se abre con la primera imagen y dura 24 h; un aviso de tope la corrige. */
function hechasHoy(){let desde=0;try{desde=JSON.parse(fs.readFileSync(VENTANA,'utf8')).desde;}catch(e){}const F=fechas();if(!desde&&F.length)desde=F[0];
	while(Date.now()-desde>=DIA){const sig=F.find(t=>t>=desde+DIA);if(!sig)return 0;desde=sig;}return F.filter(t=>t>=desde).length;}
function codex(texto,refs){return new Promise(ok=>{const a=['exec','-C','"'+S+'/trabajo"','-s','workspace-write','--skip-git-repo-check'];refs.forEach(r=>a.push('-i','"'+r+'"'));a.push('-');
	const p=cp.spawn('codex',a,{shell:true,windowsHide:true});let o='';p.stdout.on('data',d=>o+=d);p.stderr.on('data',d=>o+=d);
	const t=setTimeout(()=>{cp.spawnSync('taskkill',['/PID',String(p.pid),'/T','/F']);},600000);p.on('close',cod=>{clearTimeout(t);ok({cod,o});});p.stdin.end(texto);});}
function uso(sid){try{const d=new Date();let f;for(const dd of [d,new Date(d-DIA)]){const dir=path.join(os.homedir(),'.codex/sessions',String(dd.getFullYear()),String(dd.getMonth()+1).padStart(2,'0'),String(dd.getDate()).padStart(2,'0'));if(fs.existsSync(dir)){const x=fs.readdirSync(dir).find(n=>n.includes(sid));if(x){f=path.join(dir,x);break;}}}
	for(const l of fs.readFileSync(f,'utf8').trim().split('\n').reverse()){if(!l.includes('"token_count"'))continue;const r=JSON.parse(l).payload.rate_limits;if(r&&r.primary)return r;}}catch(e){}return null;}
/** Hasta cuándo dijo ChatGPT que no hay cupo (ms), o 0. Lo comparten todos los generadores: con esto la cola de cartas pasa a Gemini (gemini.js). */
function sinChatgpt(){try{const h=JSON.parse(fs.readFileSync(LIMITE,'utf8')).hasta;return h>Date.now()?h:0;}catch(e){return 0;}}
/** Una imagen: {img} con la ruta del original, {hasta} si hay que esperar por el cupo, o {error}. */
async function pintar(texto,refs,registro){const r=await codex(texto,refs);fs.writeFileSync(S+'/logs/'+registro+'.log',r.o);
	const m=r.o.match(/session id: ([0-9a-f-]+)/i),u=m&&uso(m[1]),dir=m&&GEN+'/'+m[1],pct=u?u.primary.used_percent+'%':'?';
	const im=dir&&fs.existsSync(dir)?fs.readdirSync(dir).filter(x=>/\.png$/i.test(x)).map(x=>dir+'/'+x).sort((a,b)=>fs.statSync(b).mtimeMs-fs.statSync(a).mtimeMs):[];
	if(im.length){fs.rmSync(LIMITE,{force:true});return {img:im[0],u,pct};}
	if(/usage limit|rate limit|limit reached|too many requests|\b429\b/i.test(r.o.slice(-3000))){const av=r.o.slice(-3000).match(/try again at (\w+ \d+)\w*, (\d{4}) (\d+:\d+ [AP]M)/),re=+(r.o.slice(-9000).match(/resets_at\W+(\d{10})/)||[])[1]*1000||(av?Date.parse(av[1]+', '+av[2]+' '+av[3]):0);
		if(re&&re-Date.now()>5.2*36e5)fs.writeFileSync(VENTANA,JSON.stringify({desde:re-DIA}));
		const hasta=re?re+60000:u&&u.primary.used_percent>=95?u.primary.resets_at*1000+60000:Date.now()+9e5;fs.writeFileSync(LIMITE,JSON.stringify({hasta}));return {hasta,u,pct};}
	return {error:r.o.trim().slice(-220).replace(/\s+/g,' '),u,pct};}
module.exports={RAIZ,S,TOPE_DIARIO,espera,ocupar,ocupado,hechasHoy,sinChatgpt,pintar,gemini};
if(require.main===module){const q=process.argv[2];if(q==='reservar')fs.writeFileSync(USO+'/reservado.txt','trabajo con recursos');if(q==='liberar'&&fs.existsSync(USO+'/reservado.txt'))fs.unlinkSync(USO+'/reservado.txt');console.log('turno: '+(ocupado()||'libre')+' · imágenes hoy: '+hechasHoy()+' de unas '+TOPE_DIARIO+(sinChatgpt()?' · ChatGPT sin cupo hasta '+new Date(sinChatgpt()).toLocaleString('es-CR'):''));gemini.estado().then(t=>console.log(t));}
