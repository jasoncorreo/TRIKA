// Ilustraciones de cartas con ChatGPT (Codex), una imagen por llamada. Solo si el usuario lo pide (regla de Codex). Pasos: LEEME.md.
// Uso: node tools/arte/chatgpt/cartas.js --ids 759,761 [--hilos 3]     o     --n 50 [--ver] (las siguientes sin imagen: primero las que tienen indicación y luego mazo a mazo, empezando por los más completos)
// CEDE EL PASO (el usuario, 26-dic-2026): espera mientras haya recursos en marcha o el turno esté reservado, y deja sin usar parte del cupo para ellos (comun.js).
// RELEVO: cuando a ChatGPT no le queda cupo para cartas, sigue Gemini hasta su tope diario (gemini.js). Con --motor gemini las pinta todas él (solo si el usuario lo pide).
// Indicaciones: indicaciones_cartas.txt (id|escena / frame of material). Original: ../originales/cartas; 256 px por revisar: ../originales/revisar.
const fs=require('fs'),path=require('path'),cp=require('child_process'),vm=require('vm');
const RAIZ=path.join(__dirname,'../../..').replace(/\\/g,'/'),S=RAIZ+'/tools/arte/originales',ORI=S+'/cartas';[ORI,S+'/revisar',S+'/logs',S+'/trabajo'].forEach(d=>fs.mkdirSync(d,{recursive:true}));
const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i<0?d:process.argv[i+1];};
const C=require('./comun.js'),MARGEN_DIARIO=40,MARGEN_VENTANA=85,MARGEN_GEMINI=0.25;	// de Gemini se deja un cuarto de la semana para lo que pida el usuario
const MOTOR=arg('motor','');if(MOTOR&&MOTOR!=='gemini'){console.log('--motor solo admite gemini');process.exit(1);}
const N=+arg('n',9999),H=+arg('hilos',3),IDS=arg('ids','')&&arg('ids','').split(',').map(Number);
const ideas={};fs.readFileSync(__dirname+'/indicaciones_cartas.txt','utf8').trim().split('\n').forEach(l=>{const i=l.indexOf('|');ideas[+l.slice(0,i)]=l.slice(i+1).trim();});
// Las que Yei no quiere como están (28-dic-2026): no se pintan solas; con --ids se rehacen desde cero, sin la indicación antigua.
const fuera=new Set(Object.values(JSON.parse(fs.readFileSync(__dirname+'/excluidas.json','utf8'))).filter(Array.isArray).flat());fuera.forEach(i=>delete ideas[i]);
const EL=['neutral (no elemental effects; natural palette)','Fire (ember reds and oranges)','Water (deep blues and teals)','Earth (ochres, stone browns)','Lightning (cold violet-blue light, sparks)','Ice (pale blues, frost)','Wind (airy greys, pale turquoise)','Poison (sickly greens and purples)','Forest (mossy greens)'];
const GR=['','a humble minor creature','a small but distinct creature','a formidable creature','a powerful, imposing creature','a legendary, awe-inspiring being'];
const REF={2:'133-',3:'123-',4:'107-',5:'133-',6:'141-',7:'11-',8:'15-',9:'144-',10:'133-',11:'344-',12:'121-',13:'141-',14:'146-',15:'11-'};
const cartas=fs.readdirSync(RAIZ+'/img/cards');const ref=p=>'img/cards/'+cartas.find(f=>f.startsWith(p));
const archivo=c=>c.id+'-'+c.nombre.replace(/[\\/:*?"<>|]/g,'')+'.png';
const log=t=>{const l=new Date().toTimeString().slice(0,8)+' '+t;fs.appendFileSync(S+'/marcha.log',l+'\n');console.log(l);};
const caja={Game:{}};vm.runInNewContext(fs.readFileSync(RAIZ+'/js/datos/criaturas.js','utf8'),caja);
vm.runInNewContext(fs.readFileSync(RAIZ+'/js/datos/cartas.js','utf8'),caja);
// Orden: las que tienen indicación escrita; después, las del mazo hecho al que menos le falta; al final, las que no completan ningún mazo.
const conImagen=new Set(cartas.map(f=>parseInt(f,10))),falta={},mazo=c=>{const k=caja.Game.CARTAS[c.carta-1];return k&&k.mazo?k.set:0;};
caja.Game.CRIATURAS.forEach(c=>{const m=mazo(c);if(m)falta[m]=(falta[m]||caja.Game.CARTAS.filter(k=>k.mazo&&k.set===m).length)-(conImagen.has(c.id)?1:0);});
const conCriatura={};caja.Game.CRIATURAS.forEach(c=>conCriatura[mazo(c)]=(conCriatura[mazo(c)]||0)+1);
const entero=c=>mazo(c)&&conCriatura[mazo(c)]>=caja.Game.CARTAS.filter(k=>k.mazo&&k.set===mazo(c)).length;
const peso={};caja.Game.CRIATURAS.forEach(c=>{const m=mazo(c);if(!(m in peso))peso[m]=entero(c)?falta[m]*1000+m:1e9;});const orden=c=>(ideas[c.id]?0:2e9)+peso[mazo(c)];
let cola=caja.Game.CRIATURAS.slice().sort((a,b)=>orden(a)-orden(b)||a.id-b.id);
if(IDS)cola=cola.filter(c=>IDS.includes(c.id));
else cola=cola.filter(c=>!fuera.has(c.id)&&!fs.existsSync(S+'/revisar/'+archivo(c))&&!cartas.some(f=>f.startsWith(c.id+'-')));
cola=cola.slice(0,N);
let fallos={},hechas=0,parar=false;
const espera=ms=>new Promise(r=>setTimeout(r,ms));
// Sin indicación escrita, ChatGPT decide la escena a partir del nombre y la descripción de la base; la pose, el lugar de la cámara y la luz salen del id para que no se repitan.
const POSES=['charging out of the frame toward the viewer','rearing or rising at full height, seen slightly from below','turning its head back over its shoulder, caught by surprise','crouched and stalking, about to pounce','guarding something precious, still and watchful','in the middle of its most famous deed from the legend','emerging from its hiding place, half revealed by the light','in full motion across the scene, on a strong diagonal','towering over the scene, eyes locked on the viewer','calling, roaring or singing, body arched','confronting an unseen rival at the edge of the scene','unleashing its supernatural power'];
const LUCES=['cold moonlight from behind','low golden sunset light from one side','a single warm light source inside the scene','stormy light breaking through dark clouds','pale misty dawn','dappled light through a canopy or an opening above','light reflected from below','deep dusk with a thin bright rim'];
const MARCOS=['carved wood, roots or bark','stone, brick or ore','bones, horns, shells or scales','forged metal, chain or rivets','woven reeds, rope, cloth or leather','ice, crystal, glass or coral','leaves, thorns, fungi or flowers','ceramic, lacquer or mosaic from its culture'];
const propia=c=>'design it yourself as a fantastic creature: take from its legend (its name and its meaning above) the most supernatural trait and make it dominate the whole silhouette, with the correct number of heads, eyes, limbs and wings. Moment: '+POSES[c.id*7%12]+'. Light: '+LUCES[(c.id*5+3)%8]+'. Place: the real habitat or setting of its legend, never an empty background / frame of one material that belongs to that creature and its place, preferably '+MARCOS[c.id*3%8];
// Criterio de Yei (28-dic-2026): criaturas de bestiario, no personas, santos ni animales corrientes.
const BESTIARIO=`MOST IMPORTANT RULE - this is a plate from a bestiary of fantastic beasts and monsters for a fantasy role-playing world. At first glance, even as a thumbnail, it must read as an extraordinary creature that a player would be thrilled to put on the table. It is never a normal person, never a normal animal, never a landscape.
- If the legend describes a human-looking being, show its true, inhuman form: at least two unmistakable non-human features visible in the silhouette (beast head, horns, extra eyes or limbs, claws, tail, body made of bark, water, bone, smoke or stone, impossible proportions). A person in a costume, a robe or with only pointed ears or odd skin is wrong. The face must be inhuman too: never an attractive or realistic human face on a scaled or animal body.
- If it is an animal, make it a fantastic beast: colossal or impossible anatomy, elemental or magical body parts, fused species, armored plates, extra eyes, horns or tails. An ordinary animal, even a big one, is wrong. Bigger horns or a few plates on a normal body are not enough: the head and the body must both be monstrous.
- Show power, menace or wonder. No domestic or everyday scenes (eating, washing, sewing, sitting, praying).
- No religious imagery: no saints, halos, angels in robes, Christ-like figures, icons, stained glass or scenes of worship.`;
function pedido(c){const [v,m]=(ideas[c.id]||propia(c)).split(' / frame of ');
return `$imagegen Generate exactly ONE square image, 1024x1024, with a real transparent background. Do not read the repository and do not create, copy or edit any file: only generate the image, then stop.
The two attached images are ONLY references for painting style and format (circular medallion with an organic frame). Do not copy their creatures, scenes or frames.
FORMAT: one perfectly circular medallion, centered and complete, almost touching the four sides of the square, nothing cropped; real alpha transparency everywhere outside the frame; opaque painted scene inside. The frame is a relatively narrow carved organic ring made of: ${m}.
CREATURE: "${c.nombre}", ${GR[c.nivel]}. Meaning (Spanish): ${c.descrip}
DEPICTION: ${v}.
${BESTIARIO}
ELEMENT / MOOD: ${EL[c.elemento]}.
STYLE: hand-painted fantasy trading card illustration, detailed, adult, solemn and slightly dark, crisp outlines, clearly separated masses of value; very readable silhouette because it is shown at 256 px and smaller. Full body or clear main figure, centered, three-quarter view, slightly inside the ring.
AVOID: any text, letters, numbers, runes or writing, watermark, signature, explicit gore, nudity (humanoid monsters are adult and covered by hide, scales, armor or rags), childish or cartoon look, resemblance to any real person, celebrity, singer or actor, or to designs of existing games, films or other franchises.`;}
function leer(f){const s=cp.execFileSync('ffprobe',['-v','error','-show_entries','stream=width,height','-of','csv=p=0',f],{encoding:'utf8'}).trim().split(',').map(Number);
	const b=cp.execFileSync('ffmpeg',['-v','error','-i',f,'-f','rawvideo','-pix_fmt','rgba','-'],{maxBuffer:1e9});return {w:s[0],h:s[1],b};}
function preparar(orig,dest){const {w,h,b}=leer(orig);let x0=w,y0=h,x1=-1,y1=-1,op=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const a=b[(y*w+x)*4+3];if(a>24){op++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}}
	const bw=x1-x0+1,bh=y1-y0+1,lado=Math.max(bw,bh),llena=op/(bw*bh);const av=[];
	if(llena>0.93)av.push('sin transparencia');if(llena<0.70)av.push('poco lleno '+llena.toFixed(2));if(Math.min(bw,bh)/lado<0.93)av.push('no es circular '+bw+'x'+bh);
	const cx=x0+bw/2,cy=y0+bh/2;const m=Math.round(lado*0.004),L=lado+2*m;const ox=Math.round(cx-L/2),oy=Math.round(cy-L/2);
	const pad=Math.max(0,-ox,-oy,ox+L-w,oy+L-h);
	cp.execFileSync('ffmpeg',['-y','-v','error','-i',orig,'-vf',`format=rgba,pad=${w+2*pad}:${h+2*pad}:${pad}:${pad}:color=black@0,crop=${L}:${L}:${ox+pad}:${oy+pad},premultiply=inplace=1,scale=256:256:flags=lanczos,unpremultiply=inplace=1,format=rgba`,'-frames:v','1',dest]);return av;}
// Solo para Gemini: tiende a figuras más pequeñas y trazo más suave que ChatGPT (visto en la 994).
const LLENAR='\nFRAMING: the creature is large and fills the circle: it spans about 85% of the inner diameter and may overlap the inner edge of the ring; the setting is secondary and stays behind it. Bold, firm, dark outlines and strong contrast between the figure and the background, as in the reference images.';
let motivo='',margen=0;const hora=t=>new Date(t).toTimeString().slice(0,5);
/** A quién le toca la siguiente carta: "" = ChatGPT, cuando está libre de recursos y queda cupo por encima del margen; "gemini" = su relevo, solo si a ChatGPT no le queda cupo para cartas (decisión del usuario, 28-dic-2026). */
async function turno(){for(;;){const sin=C.sinChatgpt(),cupo=sin?'ChatGPT sin cupo hasta '+hora(sin):C.hechasHoy()>=C.TOPE_DIARIO-MARGEN_DIARIO?'margen diario':Date.now()<margen?'margen de la ventana de 5 h':'';
	if(cupo&&(await C.gemini.libre(MARGEN_GEMINI)).ok)return 'gemini';
	const q=cupo||C.ocupado();if(q!==motivo){motivo=q;log(q?'CEDO EL PASO: '+q:'turno libre, sigo');}if(!q)return '';await espera(20000);}}
async function hilo(k){while(cola.length&&!parar){const quien=MOTOR||await turno();const c=cola.shift();if(!c)break;const t=Date.now(),refs=['img/cards/772-Aatxe.png',ref(REF[c.tipo]||'133-')].map(x=>RAIZ+'/'+x);
	const r=await(quien==='gemini'?C.gemini.pintar(pedido(c)+LLENAR,refs,String(c.id),MOTOR?{forzar:true}:{margen:MARGEN_GEMINI}):C.pintar(pedido(c),refs,String(c.id))),u=r.u,pct=r.pct;
	if(!r.img){if(r.hasta){cola.unshift(c);log('LIMITE de uso ('+pct+'): hasta '+new Date(r.hasta).toLocaleString('es-CR'));if(MOTOR)parar=true;}
		else{fallos[c.id]=(fallos[c.id]||0)+1;if(fallos[c.id]<2)cola.push(c);log('FALLO '+c.id+' '+c.nombre+' ('+pct+') '+r.error);}
		continue;}
	try{const ori=ORI+'/'+archivo(c);fs.copyFileSync(r.img,ori);const av=preparar(ori,S+'/revisar/'+archivo(c));hechas++;log('OK '+c.id+' '+c.nombre+' '+Math.round((Date.now()-t)/1000)+'s uso '+pct+(av.length?' AVISO '+av.join('; '):''));}
	catch(e){log('FALLO al preparar '+c.id+' '+String(e.message).slice(0,200));}
	if(u&&u.primary.used_percent>=MARGEN_VENTANA)margen=u.primary.resets_at*1000+60000;
}}
if(process.argv.includes('--ver')){console.log(cola.length+' en cola: '+cola.slice(0,400).map(c=>c.id+(ideas[c.id]?'*':'')+'/'+mazo(c)).join(' '));const c=cola.find(x=>!ideas[x.id]);if(c)console.log(pedido(c));process.exit();}
log('INICIO '+cola.length+' pendientes, '+H+' hilos');Promise.all([...Array(H)].map((_,k)=>espera(k*2500).then(()=>hilo(k)))).then(()=>log('FIN '+hechas+' hechas, '+cola.length+' en cola'));
