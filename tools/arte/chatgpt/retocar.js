// Retoques con ChatGPT (Codex) sobre láminas ya pintadas: cambia solo lo que se pide y deja lo demás igual. Solo si el usuario lo pide.
// Uso: node tools/arte/chatgpt/retocar.js [--ids tam_A,ulu_azul] [--hilos 2]   Indicaciones: indicaciones_retoques.txt (id|archivo dentro de ../originales[;referencias extra desde la raíz]|formato|qué cambia, en inglés)
// La lámina nueva sustituye al archivo; la anterior queda al lado como <nombre>_antes_retoque.png (y entonces ya no se repite, salvo con --rehacer).
'use strict';
const fs=require('fs'),C=require('./comun.js'),arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i<0?d:process.argv[i+1];};
const IDS=arg('ids','')&&arg('ids','').split(','),REHACER=process.argv.includes('--rehacer'),viejo=p=>p.f.replace(/\.png$/,'_antes_retoque.png');
const cola=fs.readFileSync(__dirname+'/indicaciones_retoques.txt','utf8').trim().split('\n').map(l=>{const [id,f,formato,...t]=l.trim().split('|');const [f0,...ex]=f.split(';');return {id,f:C.S+'/'+f0,ex:ex.map(x=>C.RAIZ+'/'+x),formato,t:t.join('|')};}).filter(p=>(!IDS||IDS.includes(p.id))&&fs.existsSync(p.f)&&(REHACER||!fs.existsSync(viejo(p))));
const log=t=>{const l=new Date().toTimeString().slice(0,8)+' '+t;fs.appendFileSync(C.S+'/marcha_retoques.log',l+'\n');console.log(l);};
const pedido=p=>'$imagegen Edit the FIRST attached image and generate exactly ONE image, '+p.formato+', with a real transparent background. Do not read the repository and do not create, copy or edit any file: only generate the image, then stop.\nCHANGE ONLY THIS: '+p.t+
	'\nKEEP EVERYTHING ELSE IDENTICAL to the first attached image: same figure or figures, same count, same position, size, camera, pose, faces, expressions, eyes, colors, light, brushwork and outlines. No objects or ornaments other than the ones asked for, no text.\nBACKGROUND: real alpha transparency everywhere outside the figures, clean edges, no halo, no floor, no shadow.';
let pausa=0;const mal={};async function hilo(){while(cola.length){while(Date.now()<pausa)await C.espera(10000);const p=cola.shift();if(!p)break;const t=Date.now(),r=await C.pintar(pedido(p),[fs.existsSync(viejo(p))?viejo(p):p.f].concat(p.ex),'retoque_'+p.id);
	if(r.img){if(!fs.existsSync(viejo(p)))fs.renameSync(p.f,viejo(p));fs.copyFileSync(r.img,p.f);log('OK '+p.id+' '+Math.round((Date.now()-t)/1000)+'s uso '+r.pct);}
	else if(r.hasta){cola.unshift(p);pausa=r.hasta;log('LIMITE ('+r.pct+'): espero hasta '+new Date(pausa).toTimeString().slice(0,5));}
	else{mal[p.id]=(mal[p.id]||0)+1;if(mal[p.id]<3)cola.push(p);log('FALLO '+p.id+' '+r.error);}}}
C.ocupar('retoques');log('INICIO '+cola.length+' retoques');Promise.all([...Array(+arg('hilos',2))].map((_,k)=>C.espera(k*2500).then(hilo))).then(()=>log('FIN retoques'));
