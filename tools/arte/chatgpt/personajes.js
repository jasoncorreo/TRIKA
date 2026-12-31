// Personajes de la Aventura con ChatGPT (Codex): seis expresiones por personaje en dos hojas de tres. Solo si el usuario lo pide (regla de Codex).
// Uso: node tools/arte/chatgpt/personajes.js [--ids tesa,milo] [--hilos 3] [--rehacer A|B|AB] [--cortar]   (--cortar: solo recorta las hojas que ya existen)
// Indicaciones: indicaciones_personajes.txt (id|altura relativa|descripción). Hojas: ../originales/personajes. Para revisar: ../originales/revisar_personajes/<id>_<expresión>.webp; los aprobados se copian a img/aventura/personajes (y npm run personajes)
// Diseños nuevos (26-dic-2026): --muestra pinta un solo retrato neutral por ficha de indicaciones_disenos.txt (id|persona o bestia|referencias|descripción|pose|mirada) en ../originales/muestras. Regla del usuario: todos miran a los ojos de quien juega.
// Las seis salen con el mismo lienzo y alineadas con la neutral, para cambiar de cara en el sitio con un fundido.
const fs=require('fs'),path=require('path'),cp=require('child_process'),os=require('os');
const RAIZ=path.join(__dirname,'../../..').replace(/\\/g,'/'),S=RAIZ+'/tools/arte/originales',ORI=S+'/personajes',SAL=S+'/revisar_personajes';
[ORI,SAL,S+'/logs',S+'/trabajo'].forEach(d=>fs.mkdirSync(d,{recursive:true}));
const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i<0?d:(process.argv[i+1]||true);};
const H=+arg('hilos',3),IDS=arg('ids','')&&String(arg('ids','')).split(','),REHACER=String(arg('rehacer','')),CORTAR=process.argv.includes('--cortar'),MUESTRA=process.argv.includes('--muestra');
const HOJAS={A:['neutral','alegre','enojo'],B:['sorpresa','tristeza','duda']};
const CARA={neutral:'NEUTRAL: a living person in the middle of a conversation with the viewer, attentive, with a hint of their own temperament in brows and mouth; never blank, never sad, never bored',
	alegre:'HAPPY: genuine joy, smile that reaches the eyes, raised cheeks, open friendly shoulders',
	enojo:'ANGRY: lowered knitted brows, hard stare, tight mouth, tense shoulders, arms crossed or one fist closed',
	sorpresa:'SURPRISED: wide eyes, raised brows, parted lips, shoulders slightly pulled back',
	tristeza:'SAD: inner brows raised, moist eyes still looking at the viewer, downturned mouth, dropped shoulders',
	duda:'SKEPTICAL: one eyebrow raised, narrowed eyes still fixed on the viewer, lips pressed to one side, head slightly tilted'};
const ALTO=1000;
/** Lo que faltaba en la primera tanda: adónde miran los ojos (el usuario, 26-dic-2026: «todos tienen la misma expresión viendo al vacío»). */
const MIRADA='GAZE (most important requirement): eye contact. Both pupils point exactly at the camera, at the person looking at the picture, converging on the viewer, even when the head or the body is turned; both irises fully visible, sharp, with a bright catchlight in each eye. Never looking sideways, past the viewer, up, down or into the distance; no glassy, vacant, sleepy or melancholic eyes.';
// Espíritus pequeños: se pintan de cuerpo entero.
const ENTEROS={fia:'floating, wings open',pyra:'standing on its four short legs, tail curled up',bolt:'standing on its two legs'};
const fichas=fs.readFileSync(__dirname+'/indicaciones_personajes.txt','utf8').trim().split('\n').map(l=>{const [id,alto,...d]=l.trim().split('|');return {id,alto:+alto,desc:d.join('|')};}).filter(f=>!IDS||IDS.includes(f.id));
const log=t=>{const l=new Date().toTimeString().slice(0,8)+' '+t;fs.appendFileSync(S+'/marcha_personajes.log',l+'\n');console.log(l);};
const espera=ms=>new Promise(r=>setTimeout(r,ms));
const hoja=(id,h)=>ORI+'/'+id+'_'+h+'.png';
// Aspecto ya aprobado de un personaje (opcional): ../originales/personajes/ref_<id>.png
const aspecto=id=>{const r=ORI+'/ref_'+id+'.png';return fs.existsSync(r)?r:'';};

function pedido(f,h){const entero=ENTEROS[f.id];
return `$imagegen Generate exactly ONE landscape image, 1536x1024, with a real transparent background. Do not read the repository and do not create, copy or edit any file: only generate the image, then stop.
WHAT IT IS: a visual novel character sheet with THREE figures of THE SAME character side by side in one row, one per equal column, for in-place expression swapping in a game.
REFERENCES: attached image 1 is the STYLE reference (an expression sheet): match its painting style exactly: semi-realistic hand-painted digital illustration with visible brushwork and fine dark contour lines, warm golden key light from the upper left, thin cool blue rim light on the right side, lively skin tones, large expressive readable eyes and eyebrows, slightly stylized but natural anatomy. Do not copy its paper background nor its bust crop.${f.id==='tesa'?' The character IS the young woman of image 1: keep her face, hair, goggles and clothes.':' Do not copy its character.'}${h==='A'&&aspecto(f.id)?' Attached image 2 shows this very character already approved: keep the same person, face, hair, build and clothes, painted in the style of image 1.':''}${h==='B'?' Attached image 2 is this same character already approved: keep exactly the same face, age, hair, body, clothes, colors, props, camera, scale and pose; only the expression and a slight shoulder or arm change.':''}
CHARACTER: ${f.desc}.
${entero?'':`FACE: clean skin; the soot smudge on the cheek in the style reference belongs only to that mechanic, so do not add dirt, soot or smudges to this face unless the character text asks for it. Give this character their own face shape, nose, eyes and age, clearly different from the woman in the style reference.`}
FRAMING OF EACH FIGURE: ${entero?'full body, '+entero:'from the top of the head down to mid-thigh, cut by the lower edge of the image; three-quarter view facing slightly to the left'}; the whole head visible with a small margin above; the three figures have exactly the same size, camera, pose and vertical position; each figure stays inside its own column with a clearly EMPTY transparent gap between figures (nothing touches or overlaps, no shared props, no shadows).
CONSISTENCY: every patch, stain, seam, buckle, tool and jewel stays in exactly the same place and size on the three figures (and as in the previous sheet, when attached); only the face, and slightly the shoulders and hands, change.
EXPRESSIONS, left to right: 1) ${CARA[HOJAS[h][0]]}. 2) ${CARA[HOJAS[h][1]]}. 3) ${CARA[HOJAS[h][2]]}. They must be clearly different from each other at a glance and fit the character's temperament.
${MIRADA}
BACKGROUND: real alpha transparency everywhere outside the figures, clean edges, no halo, no paper, no floor, no frame.
AVOID: any text, letters, numbers or runes, labels, watermark, signature, speech bubbles; anime, chibi, flat cartoon, 3D render, photograph; revealing clothes (everyone is fully and modestly dressed); gore; modern objects; extra fingers or malformed hands; resemblance to real people or to characters of existing games, films or other franchises.`;}

/* ---- muestras de los diseños nuevos ---- */
const MU=S+"/muestras",refMuestra=(id,r)=>r==="@estilo"?__dirname.replace(/\\/g,"/")+"/estilo_personajes.jpg":r==="@dorso"?RAIZ+"/img/card-back.png":r==="@actual"?S+"/trabajo/actual_"+id+".png":MU+"/"+r.slice(1)+".png";
function pedidoMuestra(f){const bestia=f.tipo==="bestia";
return `$imagegen Generate exactly ONE portrait image, 1024x1536, with a real transparent background. Do not read the repository and do not create, copy or edit any file: only generate the image, then stop.
WHAT IT IS: ${bestia?"the companion creature of a fantasy card game, shown very small on screen (about 100 pixels tall): the silhouette and the eyes must read at that size":"the main portrait of ONE character of a fantasy visual novel, who is talking face to face with the player"}.
REFERENCES: attached image 1 is ONLY a painting style reference: semi-realistic hand-painted digital illustration with visible brushwork, fine dark contour lines, golden key light and a thin cool rim light. Do NOT copy its character, face, pose, head angle, sideways gaze or brown palette.${f.refs.includes("@dorso")?" Attached image 2 is only for the golden three-pointed knot at its center.":""}${f.refs.includes("@actual")?" Attached image 2 is an older portrait of this character: keep them recognizable (same person, age, skin tone and general features), but replace the clothes, the pose, the proportions of the design and above all the absent gaze and the flat expression.":""}${f.refs.some(r=>r[0]==="=")?" Attached image 2 is the approved first form of this same creature.":""}
CHARACTER: ${f.desc}.
POSE: ${f.pose}.
EXPRESSION: ${f.mirada}.
${MIRADA}
DESIGN GOAL: someone would want to cosplay it, own the figure and use it as a wallpaper: a silhouette recognizable in solid black, one single unforgettable feature, everything else quiet around it, a clear color hierarchy.
FRAMING: ${bestia?"the whole creature, centered, filling about 85 percent of the height, nothing cropped":"from the top of the head (with a small margin above) down to the knees, cut by the lower edge of the image; the face is large, unobstructed and in sharp focus, about one sixth of the image height; the unforgettable feature stays inside the image, not cropped at the sides"}.
BACKGROUND: real alpha transparency everywhere outside the figure, clean edges, no halo, no glow cloud, no floor, no shadow on the ground, no scenery.
AVOID: any text, letters, numbers or runes, labels, watermark, signature; anime, chibi, flat cartoon, 3D render, photograph; revealing clothes; gore; modern objects; extra fingers, extra arms or malformed hands; crossed or misaligned eyes; resemblance to real people or to characters of existing games, films or other franchises.`;}

function codex(texto,refs){return new Promise(ok=>{
	const a=['exec','-C','"'+S+'/trabajo"','-s','workspace-write','--skip-git-repo-check'];refs.forEach(r=>a.push('-i','"'+r+'"'));a.push('-');
	const p=cp.spawn('codex',a,{shell:true,windowsHide:true});let o='';p.stdout.on('data',d=>o+=d);p.stderr.on('data',d=>o+=d);
	const t=setTimeout(()=>{cp.spawnSync('taskkill',['/PID',String(p.pid),'/T','/F']);},600000);
	p.on('close',cod=>{clearTimeout(t);ok({cod,o});});p.stdin.end(texto);});}
function uso(sid){try{const base=os.homedir()+'/.codex/sessions',d=new Date();let f;for(const dd of [d,new Date(d-864e5)]){const dir=path.join(base,String(dd.getFullYear()),String(dd.getMonth()+1).padStart(2,'0'),String(dd.getDate()).padStart(2,'0'));if(fs.existsSync(dir)){const x=fs.readdirSync(dir).find(n=>n.includes(sid));if(x){f=path.join(dir,x);break;}}}
	for(const l of fs.readFileSync(f,'utf8').trim().split('\n').reverse()){if(!l.includes('"token_count"'))continue;const r=JSON.parse(l).payload.rate_limits;if(r&&r.primary)return r;}}catch(e){}return null;}

/* ---- recorte ---- */
function leer(f){const [w,h]=cp.execFileSync('ffprobe',['-v','error','-show_entries','stream=width,height','-of','csv=p=0',f],{encoding:'utf8'}).trim().split(',').map(Number);
	return {w,h,b:cp.execFileSync('ffmpeg',['-v','error','-i',f,'-f','rawvideo','-pix_fmt','rgba','-'],{maxBuffer:1e9})};}
/** Figuras que se rozan: abre un hueco fino por el camino vertical con menos dibujo cerca de cada tercio. */
function separar({w,h,b},N=3){for(const t of [...Array(N-1)].map((_,i)=>(i+1)/N)){const x0=Math.round(w*(t-.07)),n=Math.round(w*.14),ant=[];let c=new Float64Array(n);
	for(let y=0;y<h;y++){const d=new Float64Array(n),de=new Int8Array(n);for(let i=0;i<n;i++){let m=c[i],k=0;if(i&&c[i-1]+.05<m){m=c[i-1]+.05;k=-1;}if(i<n-1&&c[i+1]+.05<m){m=c[i+1]+.05;k=1;}d[i]=m+b[(y*w+x0+i)*4+3]/255;de[i]=k;}c=d;ant.push(de);}
	let i=c.indexOf(Math.min(...c));if(c[i]>h*.45)throw new Error('dos figuras demasiado unidas');
	for(let y=h-1;y>=0;y--){for(let q=-3;q<=3;q++)b[(y*w+x0+i+q)*4+3]=0;i=Math.max(0,Math.min(n-1,i+ant[y][i]));}}}
/** Tres figuras: manchas unidas de alfa, repartidas por la columna de su centro. Las motas sueltas se borran. */
function figuras(im,cosida,N=3){const {w,h,b}=im,P=2,W=Math.ceil(w/P),A=Math.ceil(h/P),m=new Int32Array(W*A),man=[];
	const op=(x,y)=>b[(Math.min(h-1,y*P)*w+Math.min(w-1,x*P))*4+3]>40;
	for(let i=0;i<W*A;i++){if(m[i]||!op(i%W,(i/W)|0))continue;const n=man.length+1,pila=[i],r={n,area:0,x0:W,x1:0,y0:A,y1:0,sx:0};m[i]=n;
		while(pila.length){const k=pila.pop(),x=k%W,y=(k/W)|0;r.area++;r.sx+=x;if(x<r.x0)r.x0=x;if(x>r.x1)r.x1=x;if(y<r.y0)r.y0=y;if(y>r.y1)r.y1=y;
			for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=W||Y>=A)continue;const q=Y*W+X;if(!m[q]&&op(X,Y)){m[q]=n;pila.push(q);}}}
		man.push(r);}
	const gr=man.filter(r=>r.area>W*A*0.03).sort((a,c)=>a.sx/a.area-c.sx/c.area);if(gr.length!==N){if(cosida||gr.length>N)throw new Error('se ven '+gr.length+' figuras, no '+N);separar(im,N);return figuras(im,true,N);}
	const de={};gr.forEach((g,i)=>de[g.n]=i);man.filter(r=>r.area<=W*A*0.03&&r.area>60).forEach(r=>{const c=r.sx/r.area;let i=0,d=1e9;gr.forEach((g,k)=>{const e=c<g.x0?g.x0-c:c>g.x1?c-g.x1:0;if(e<d){d=e;i=k;}});if(d<12)de[r.n]=i;});
	return gr.map((g,i)=>{let x0=w,x1=0,y0=h,y1=0;const s=Buffer.alloc(w*h*4);
		for(let y=0;y<h;y++)for(let x=0;x<w;x++){const k=(y*w+x)*4;if(!b[k+3])continue;let n=m[((y/P)|0)*W+((x/P)|0)];
			if(!n){for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const X=((x/P)|0)+dx,Y=((y/P)|0)+dy;if(X>=0&&Y>=0&&X<W&&Y<A&&m[Y*W+X]){n=m[Y*W+X];break;}}}
			if(de[n]!==i)continue;s[k]=b[k];s[k+1]=b[k+1];s[k+2]=b[k+2];s[k+3]=b[k+3];if(b[k+3]>24){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}}
		const rw=x1-x0+1,rh=y1-y0+1,r=Buffer.alloc(rw*rh*4);for(let y=0;y<rh;y++)s.copy(r,y*rw*4,((y+y0)*w+x0)*4,((y+y0)*w+x0+rw)*4);return {w:rw,h:rh,b:r,corte:y1>=h-6};});}
/** Miniatura en grises con el fondo a medio tono: lo que se compara para encajar una expresión con la neutral. */
function mini(f,e,W,A,dx,dy){const o=new Float32Array(W*A).fill(-1);for(let y=0;y<A;y++)for(let x=0;x<W;x++){const X=Math.round((x-dx)/e),Y=Math.round((y-dy)/e);if(X<0||Y<0||X>=f.w||Y>=f.h)continue;const k=(Y*f.w+X)*4;if(f.b[k+3]>128)o[y*W+x]=f.b[k]*.3+f.b[k+1]*.59+f.b[k+2]*.11;}return o;}
function resta(a,b,W,A){let s=0,n=0;const y0=(A*.38)|0;for(let y=0;y<A;y++)for(let x=0;x<W;x++){const p=a[y*W+x],q=b[y*W+x];if(p<0&&q<0)continue;const g=y>=y0?2:1;n+=g;s+=g*(p<0||q<0?120:Math.abs(p-q));}return s/n;}
function encajar(base,f){let mejor={v:1e9,e:1,dx:0,dy:0};for(const [q,ran,pasos] of [[1/10,8,[.92,.94,.96,.98,1,1.02,1.04,1.06,1.08]],[1/4,4,[-.01,0,.01]]]){
		const W=Math.ceil(base.w*q*1.3),A=Math.ceil(base.h*q),ox=base.w*q*.15,a=mini(base,q,W,A,ox,0),c={...mejor},fino=q>.2;
		for(const p of pasos){const e=fino?c.e+p:p;const cx=fino?c.dx*q:(base.w-f.w*e)/2*q,cy=fino?c.dy*q:0;
			for(let i=-ran;i<=ran;i++)for(let j=-ran;j<=ran;j++){const v=resta(a,mini(f,q*e,W,A,ox+cx+i,cy+j),W,A);if(v<mejor.v||(fino&&mejor.q!==q&&i===-ran&&j===-ran&&p===pasos[0]))mejor={v,e,dx:(cx+i)/q,dy:(cy+j)/q,q};}}}
	return mejor;}
function recortar(f){const ims={};for(const h of ['A','B']){if(!fs.existsSync(hoja(f.id,h)))continue;const g=figuras(leer(hoja(f.id,h)));HOJAS[h].forEach((e,i)=>ims[e]=g[i]);}
	const base=ims.neutral;if(!base)throw new Error('falta la hoja A');const av=[],pos={neutral:{e:1,dx:0,dy:0,v:0}};
	for(const e in ims)if(e!=='neutral'){pos[e]=encajar(base,ims[e]);if(pos[e].v>42)av.push(e+' encaja regular ('+pos[e].v.toFixed(0)+')');}
	let x0=1e9,x1=-1e9,y0=1e9,y1=1e9;for(const e in ims){const p=pos[e],i=ims[e];x0=Math.min(x0,p.dx);x1=Math.max(x1,p.dx+i.w*p.e);y0=Math.min(y0,p.dy);y1=Math.min(y1,p.dy+i.h*p.e);if(!i.corte&&!ENTEROS[f.id])av.push(e+' no llega al borde inferior');}
	if(ENTEROS[f.id])y1=Math.max(...Object.keys(ims).map(e=>pos[e].dy+ims[e].h*pos[e].e));
	const esc=ALTO/(y1-y0),W=2*Math.ceil((x1-x0)*esc/2)+8;
	for(const e in ims){const p=pos[e],i=ims[e],k=p.e*esc,w=Math.round(i.w*k),h=Math.round(i.h*k),x=Math.round((p.dx-x0)*esc)+4,y=Math.round((p.dy-y0)*esc);
		cp.execFileSync('ffmpeg',['-y','-v','error','-f','rawvideo','-pix_fmt','rgba','-s',i.w+'x'+i.h,'-i','-','-vf',`premultiply=inplace=1,scale=${w}:${h}:flags=lanczos,pad=${Math.max(W,x+w)}:${Math.max(ALTO,y+h)}:${x}:${y}:color=black@0,crop=${W}:${ALTO}:0:0,unpremultiply=inplace=1,format=rgba`,'-frames:v','1','-c:v','libwebp','-quality','84',SAL+'/'+f.id+'_'+e+'.webp'],{input:i.b,maxBuffer:1e9});}
	return {W,av,n:Object.keys(ims).length};}

/* ---- cola ---- */
let pausa=0;const fallos={};
const cola=[];for(const f of fichas){const falta=h=>REHACER.includes(h)||!fs.existsSync(hoja(f.id,h));if(falta('A'))cola.push([f,'A']);else if(falta('B'))cola.push([f,'B']);}
async function hilo(){while(cola.length){while(Date.now()<pausa)await espera(10000);const it=cola.shift();if(!it)break;const [f,h]=it,t=Date.now(),clave=f.id+h;
	const r=await codex(pedido(f,h),[__dirname.replace(/\\/g,'/')+'/estilo_personajes.jpg'].concat(h==='B'?[hoja(f.id,'A')]:aspecto(f.id)?[aspecto(f.id)]:[]));fs.writeFileSync(S+'/logs/'+clave+'.log',r.o);
	const m=r.o.match(/session id: ([0-9a-f-]+)/i),u=m&&uso(m[1]),dir=m&&path.join(os.homedir(),'.codex/generated_images',m[1]);
	const im=dir&&fs.existsSync(dir)?fs.readdirSync(dir).filter(x=>/\.png$/i.test(x)).map(x=>path.join(dir,x)).sort((a,b)=>fs.statSync(b).mtimeMs-fs.statSync(a).mtimeMs):[];
	const pct=u?u.primary.used_percent+'%/'+(u.secondary?u.secondary.used_percent:'?')+'%':'?';
	if(!im.length){const lim=/usage limit|rate limit|limit reached|too many requests|\b429\b/i.test(r.o.slice(-3000));
		if(lim){cola.unshift(it);pausa=(r.o.slice(-9000).match(/resets_at\W+(\d{10})/)||[])[1]*1000+60000||(u&&u.primary.used_percent>=95?u.primary.resets_at*1000+60000:Date.now()+300000);log('LIMITE ('+pct+'): espero hasta '+new Date(pausa).toTimeString().slice(0,5));}
		else{fallos[clave]=(fallos[clave]||0)+1;if(fallos[clave]<2)cola.push(it);log('FALLO '+clave+' ('+pct+') '+r.o.trim().slice(-200).replace(/\s+/g,' '));}
		continue;}
	fs.copyFileSync(im[0],hoja(f.id,h));if(h==='A'&&(REHACER.includes('B')||!fs.existsSync(hoja(f.id,'B'))))cola.unshift([f,'B']);
	let nota;try{const q=recortar(f);nota=q.n+' expresiones, '+q.W+'x'+ALTO+(q.av.length?' AVISO '+q.av.join('; '):'');}catch(e){nota='AVISO al recortar: '+String(e.message).slice(0,160);}
	log('OK '+f.id+' hoja '+h+' '+Math.round((Date.now()-t)/1000)+'s uso '+pct+' · '+nota);
	if(u&&u.primary.used_percent>=98){pausa=u.primary.resets_at*1000+60000;log('Cupo casi agotado: espero hasta '+new Date(pausa).toTimeString().slice(0,5));}
}}
async function muestras(){fs.mkdirSync(MU,{recursive:true});const F=fs.readFileSync(__dirname+"/indicaciones_disenos.txt","utf8").trim().split("\n").map(l=>{const [id,tipo,refs,desc,pose,mirada]=l.trim().split("|");return {id,tipo,refs:refs.split(";"),desc,pose,mirada};}).filter(f=>!IDS||IDS.includes(f.id));
	const q=F.filter(f=>REHACER||!fs.existsSync(MU+"/"+f.id+".png")),listo=f=>f.refs.every(r=>r[0]!=="="||!q.some(x=>x.id===r.slice(1))&&fs.existsSync(refMuestra(f.id,r))),mal={};let vivos=0;log("INICIO "+q.length+" muestras");
	const uno=async()=>{for(;;){while(Date.now()<pausa)await espera(10000);const i=q.findIndex(f=>!f.va&&listo(f));if(i<0){if(!q.some(f=>f.va)||!q.some(f=>!f.va))return;await espera(3000);continue;}
		const f=q[i];f.va=true;const t=Date.now();if(f.refs.includes("@actual"))cp.execFileSync("ffmpeg",["-y","-v","error","-i",RAIZ+"/img/aventura/personajes/"+f.id+"_neutral.webp",refMuestra(f.id,"@actual")]);
		const r=await codex(pedidoMuestra(f),f.refs.map(x=>refMuestra(f.id,x)));fs.writeFileSync(S+"/logs/muestra_"+f.id+".log",r.o);
		const m=r.o.match(/session id: ([0-9a-f-]+)/i),u=m&&uso(m[1]),dir=m&&path.join(os.homedir(),".codex/generated_images",m[1]),im=dir&&fs.existsSync(dir)?fs.readdirSync(dir).filter(x=>/\.png$/i.test(x)).map(x=>path.join(dir,x)).sort((a,b)=>fs.statSync(b).mtimeMs-fs.statSync(a).mtimeMs):[],pct=u?u.primary.used_percent+"%":"?";
		if(im.length){if(fs.existsSync(MU+"/"+f.id+".png"))fs.renameSync(MU+"/"+f.id+".png",MU+"/"+f.id+"_antes_"+Date.now()+".png");fs.copyFileSync(im[0],MU+"/"+f.id+".png");q.splice(q.indexOf(f),1);log("OK muestra "+f.id+" "+Math.round((Date.now()-t)/1000)+"s uso "+pct);continue;}
		f.va=false;if(/usage limit|rate limit|limit reached|too many requests|\b429\b/i.test(r.o.slice(-3000))){pausa=(r.o.slice(-9000).match(/resets_at\W+(\d{10})/)||[])[1]*1000+60000||Date.now()+300000;log("LIMITE ("+pct+"): espero hasta "+new Date(pausa).toTimeString().slice(0,5));continue;}
		mal[f.id]=(mal[f.id]||0)+1;log("FALLO muestra "+f.id+" "+r.o.trim().slice(-200).replace(/\s+/g," "));if(mal[f.id]>1)q.splice(q.indexOf(f),1);}};
	await Promise.all([...Array(H)].map((_,k)=>espera(k*2500).then(uno)));log("FIN muestras"+(q.length?", sin hacer: "+q.map(f=>f.id).join(", "):""));}

// Lo que usa disenos.js (diseños nuevos, hojas de dos)
module.exports={leer,figuras,encajar,CARA,MIRADA};
if(require.main!==module)/* cargado por disenos.js */;
else{
if(!CORTAR)require('./comun.js').ocupar('personajes');
if(MUESTRA)muestras();
else if(CORTAR){for(const f of fichas)if(fs.existsSync(hoja(f.id,'A')))try{const q=recortar(f);log('recortado '+f.id+' '+q.n+' '+q.W+'x'+ALTO+(q.av.length?' AVISO '+q.av.join('; '):''));}catch(e){log('AVISO '+f.id+': '+e.message);}}
else{log('INICIO '+cola.length+' personajes, '+H+' hilos');Promise.all([...Array(H)].map((_,k)=>espera(k*2500).then(hilo))).then(()=>log('FIN'));}
}
