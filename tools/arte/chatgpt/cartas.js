// Ilustraciones de cartas con ChatGPT (Codex), una imagen por llamada. Solo si el usuario lo pide (regla de Codex). Pasos: LEEME.md.
// Uso: node tools/arte/chatgpt/cartas.js --ids 759,761 [--hilos 3]     o     --n 50 (las siguientes con indicación y sin imagen)
// Indicaciones: indicaciones_cartas.txt (id|escena / frame of material). Original: ../originales/cartas; 256 px por revisar: ../originales/revisar.
const fs=require('fs'),path=require('path'),cp=require('child_process'),os=require('os'),vm=require('vm');
const RAIZ=path.join(__dirname,'../../..').replace(/\\/g,'/'),S=RAIZ+'/tools/arte/originales',ORI=S+'/cartas';[ORI,S+'/revisar',S+'/logs',S+'/trabajo'].forEach(d=>fs.mkdirSync(d,{recursive:true}));
const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i<0?d:process.argv[i+1];};
const N=+arg('n',9999),H=+arg('hilos',3),IDS=arg('ids','')&&arg('ids','').split(',').map(Number);
const ideas={};fs.readFileSync(__dirname+'/indicaciones_cartas.txt','utf8').trim().split('\n').forEach(l=>{const i=l.indexOf('|');ideas[+l.slice(0,i)]=l.slice(i+1).trim();});
const EL=['neutral (no elemental effects; natural palette)','Fire (ember reds and oranges)','Water (deep blues and teals)','Earth (ochres, stone browns)','Lightning (cold violet-blue light, sparks)','Ice (pale blues, frost)','Wind (airy greys, pale turquoise)','Poison (sickly greens and purples)','Forest (mossy greens)'];
const GR=['','a humble minor creature','a small but distinct creature','a formidable creature','a powerful, imposing creature','a legendary, awe-inspiring being'];
const REF={2:'133-',3:'123-',4:'107-',5:'133-',6:'141-',7:'11-',8:'15-',9:'144-',10:'133-',11:'344-',12:'121-',13:'141-',14:'146-',15:'11-'};
const cartas=fs.readdirSync(RAIZ+'/img/cards');const ref=p=>'img/cards/'+cartas.find(f=>f.startsWith(p));
const archivo=c=>c.id+'-'+c.nombre.replace(/[\\/:*?"<>|]/g,'')+'.png';
const log=t=>{const l=new Date().toTimeString().slice(0,8)+' '+t;fs.appendFileSync(S+'/marcha.log',l+'\n');console.log(l);};
const caja={Game:{}};vm.runInNewContext(fs.readFileSync(RAIZ+'/js/datos/criaturas.js','utf8'),caja);
let cola=caja.Game.CRIATURAS.filter(c=>ideas[c.id]);
if(IDS)cola=cola.filter(c=>IDS.includes(c.id));
else cola=cola.filter(c=>!fs.existsSync(S+'/revisar/'+archivo(c))&&!cartas.some(f=>f.startsWith(c.id+'-')));
cola=cola.slice(0,N);
let pausa=0,fallos={},hechas=0,parar=false;
const espera=ms=>new Promise(r=>setTimeout(r,ms));
function pedido(c){const [v,m]=ideas[c.id].split(' / frame of ');
return `$imagegen Generate exactly ONE square image, 1024x1024, with a real transparent background. Do not read the repository and do not create, copy or edit any file: only generate the image, then stop.
The two attached images are ONLY references for painting style and format (circular medallion with an organic frame). Do not copy their creatures, scenes or frames.
FORMAT: one perfectly circular medallion, centered and complete, almost touching the four sides of the square, nothing cropped; real alpha transparency everywhere outside the frame; opaque painted scene inside. The frame is a relatively narrow carved organic ring made of: ${m}.
CREATURE: "${c.nombre}", ${GR[c.nivel]}. Meaning (Spanish): ${c.descrip}
DEPICTION: ${v}.
ELEMENT / MOOD: ${EL[c.elemento]}.
STYLE: hand-painted fantasy trading card illustration, detailed, adult, solemn and slightly dark, crisp outlines, clearly separated masses of value; very readable silhouette because it is shown at 256 px and smaller. Full body or clear main figure, centered, three-quarter view, slightly inside the ring.
AVOID: any text, letters, numbers, runes or writing, watermark, signature, explicit gore, nudity (all humanoid figures are fully and modestly clothed), childish or cartoon look, resemblance to real actors or to designs of existing games, films or other franchises.`;}
function codex(texto,refs){return new Promise(ok=>{
	const a=['exec','-C','"'+S+'/trabajo"','-s','workspace-write','--skip-git-repo-check'];refs.forEach(r=>a.push('-i','"'+RAIZ+'/'+r+'"'));a.push('-');
	const p=cp.spawn('codex',a,{shell:true,windowsHide:true});let o='';p.stdout.on('data',d=>o+=d);p.stderr.on('data',d=>o+=d);
	const t=setTimeout(()=>{cp.spawnSync('taskkill',['/PID',String(p.pid),'/T','/F']);},600000);
	p.on('close',cod=>{clearTimeout(t);ok({cod,o});});p.stdin.end(texto);});}
function uso(sid){try{const base=os.homedir()+'/.codex/sessions';const d=new Date();let f;for(const dd of [d,new Date(d-864e5)]){const dir=path.join(base,String(dd.getFullYear()),String(dd.getMonth()+1).padStart(2,'0'),String(dd.getDate()).padStart(2,'0'));if(fs.existsSync(dir)){const x=fs.readdirSync(dir).find(n=>n.includes(sid));if(x){f=path.join(dir,x);break;}}}
	const L=fs.readFileSync(f,'utf8').trim().split('\n').reverse();for(const l of L){if(!l.includes('"token_count"'))continue;const r=JSON.parse(l).payload.rate_limits;if(r&&r.primary)return r;}}catch(e){}return null;}
function leer(f){const s=cp.execFileSync('ffprobe',['-v','error','-show_entries','stream=width,height','-of','csv=p=0',f],{encoding:'utf8'}).trim().split(',').map(Number);
	const b=cp.execFileSync('ffmpeg',['-v','error','-i',f,'-f','rawvideo','-pix_fmt','rgba','-'],{maxBuffer:1e9});return {w:s[0],h:s[1],b};}
function preparar(orig,dest){const {w,h,b}=leer(orig);let x0=w,y0=h,x1=-1,y1=-1,op=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const a=b[(y*w+x)*4+3];if(a>24){op++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}}
	const bw=x1-x0+1,bh=y1-y0+1,lado=Math.max(bw,bh),llena=op/(bw*bh);const av=[];
	if(llena>0.93)av.push('sin transparencia');if(llena<0.70)av.push('poco lleno '+llena.toFixed(2));if(Math.min(bw,bh)/lado<0.93)av.push('no es circular '+bw+'x'+bh);
	const cx=x0+bw/2,cy=y0+bh/2;const m=Math.round(lado*0.004),L=lado+2*m;const ox=Math.round(cx-L/2),oy=Math.round(cy-L/2);
	const pad=Math.max(0,-ox,-oy,ox+L-w,oy+L-h);
	cp.execFileSync('ffmpeg',['-y','-v','error','-i',orig,'-vf',`format=rgba,pad=${w+2*pad}:${h+2*pad}:${pad}:${pad}:color=black@0,crop=${L}:${L}:${ox+pad}:${oy+pad},premultiply=inplace=1,scale=256:256:flags=lanczos,unpremultiply=inplace=1,format=rgba`,'-frames:v','1',dest]);return av;}
async function hilo(k){while(cola.length&&!parar){while(Date.now()<pausa)await espera(15000);const c=cola.shift();if(!c)break;const t=Date.now();
	const r=await codex(pedido(c),[ 'img/cards/772-Aatxe.png',ref(REF[c.tipo]||'133-')]);fs.writeFileSync(S+'/logs/'+c.id+'.log',r.o);
	const m=r.o.match(/session id: ([0-9a-f-]+)/i),u=m&&uso(m[1]);const dir=m&&path.join(os.homedir(),'.codex/generated_images',m[1]);
	const im=dir&&fs.existsSync(dir)?fs.readdirSync(dir).filter(f=>/\.png$/i.test(f)).map(f=>path.join(dir,f)).sort((a,b)=>fs.statSync(b).mtimeMs-fs.statSync(a).mtimeMs):[];
	const pct=u?u.primary.used_percent+'%/'+(u.secondary?u.secondary.used_percent:'?')+'%':'?';
	if(!im.length){fallos[c.id]=(fallos[c.id]||0)+1;const lim=/usage limit|rate limit|limit reached|too many requests|\b429\b/i.test(r.o.slice(-3000));
		if(lim){cola.unshift(c);fallos[c.id]--;const re=u&&u.primary.used_percent>=95&&u.primary.resets_at*1000+60000;pausa=(r.o.slice(-9000).match(/resets_at\W+(\d{10})/)||[])[1]*1000+60000||re||Date.now()+900000;log('LIMITE de uso ('+pct+'): espero hasta '+new Date(pausa).toTimeString().slice(0,5));}
		else{if(fallos[c.id]<2)cola.push(c);log('FALLO '+c.id+' '+c.nombre+' ('+pct+') '+r.o.trim().slice(-220).replace(/\s+/g,' '));}
		continue;}
	try{const ori=ORI+'/'+archivo(c);fs.copyFileSync(im[0],ori);const av=preparar(ori,S+'/revisar/'+archivo(c));hechas++;log('OK '+c.id+' '+c.nombre+' '+Math.round((Date.now()-t)/1000)+'s uso '+pct+(av.length?' AVISO '+av.join('; '):''));}
	catch(e){log('FALLO al preparar '+c.id+' '+String(e.message).slice(0,200));}
	if(u&&u.primary.used_percent>=98){pausa=u.primary.resets_at*1000+60000;log('Cupo casi agotado: espero hasta '+new Date(pausa).toTimeString().slice(0,5));}
}}
log('INICIO '+cola.length+' pendientes, '+H+' hilos');Promise.all([...Array(H)].map((_,k)=>espera(k*2500).then(()=>hilo(k)))).then(()=>log('FIN '+hechas+' hechas, '+cola.length+' en cola'));
