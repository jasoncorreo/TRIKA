// Piezas sueltas del juego con ChatGPT (Codex): dorso de las cartas, marcos, símbolos... Solo si el usuario lo pide.
// Uso: node tools/arte/chatgpt/piezas.js [--ids a,b] [--hilos 3] [--rehacer] [--archivo indicaciones_codice.txt] [--motor gemini] (máximo 1024 px, solo si el usuario lo pide)   Indicaciones: indicaciones_piezas.txt (id|formato|referencias separadas por ;|texto en inglés)
// Con --web no pinta: deja los pedidos listos para pegarlos a mano en la web de Gemini (gemini_web.js).
// Salida: ../originales/piezas/<id>.png (fuera de git). Nada pasa al juego hasta que el usuario elige.
'use strict';
const fs=require('fs'),C=require('./comun.js'),SAL=C.S+'/piezas';fs.mkdirSync(SAL,{recursive:true});
const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i<0?d:process.argv[i+1];},IDS=arg('ids','')&&arg('ids','').split(','),REHACER=process.argv.includes('--rehacer');
const cola=fs.readFileSync(__dirname+'/'+arg('archivo','indicaciones_piezas.txt'),'utf8').trim().split('\n').map(l=>{const [id,formato,refs,...t]=l.trim().split('|');return {id,formato,refs:refs.split(';').filter(Boolean),texto:t.join('|').replace(/\\n/g,'\n')};}).filter(p=>(!IDS||IDS.includes(p.id))&&(REHACER||!fs.existsSync(SAL+'/'+p.id+'.png')));
const log=t=>{const l=new Date().toTimeString().slice(0,8)+' '+t;fs.appendFileSync(C.S+'/marcha_piezas.log',l+'\n');console.log(l);};
const pedido=p=>`$imagegen Generate exactly ONE image, ${p.formato}. Do not read the repository and do not create, copy or edit any file: only generate the image, then stop.\n${p.texto}\nAVOID: any text, letters, numbers or runes, watermark, signature; flat vector look, plastic 3D render, photograph; childish or cartoon look; resemblance to designs of existing games, films or other franchises.`;
if(process.argv.includes('--web')){require('./gemini_web.js').pagina(cola.map(p=>({id:p.id,texto:pedido(p),refs:p.refs.map(x=>C.RAIZ+'/'+x)})));process.exit();}	// solo prepara la página: no pinta ni toma el turno
let pausa=0;const mal={};C.ocupar('piezas');
async function hilo(){while(cola.length){while(Date.now()<pausa)await C.espera(10000);const p=cola.shift();if(!p)break;
	const r=await(arg('motor','')==='gemini'?(...a)=>C.gemini.pintar(...a,{forzar:true}):C.pintar)(pedido(p),p.refs.map(x=>C.RAIZ+'/'+x),'pieza_'+p.id);
	if(r.img){const d=SAL+'/'+p.id+'.png';if(fs.existsSync(d))fs.renameSync(d,SAL+'/'+p.id+'_antes_'+Date.now()+'.png');fs.copyFileSync(r.img,d);log('OK '+p.id+' uso '+r.pct);}
	else if(r.hasta){cola.unshift(p);pausa=r.hasta;log('LIMITE ('+r.pct+'): espero hasta '+new Date(pausa).toTimeString().slice(0,5));}
	else{mal[p.id]=(mal[p.id]||0)+1;if(mal[p.id]<2)cola.push(p);log('FALLO '+p.id+' '+r.error);}}}
log('INICIO '+cola.length+' piezas');Promise.all([...Array(+arg('hilos',3))].map((_,k)=>C.espera(k*2500).then(hilo))).then(()=>{log('FIN piezas');});
