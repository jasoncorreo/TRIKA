// Pasa a img/ulu los gestos de Ulu pintados por disenos.js y pone en js/interfaz/trika.js dónde va cada uno (marco de 100 x 112). Uso: node tools/arte/chatgpt/ulu.js [azul|violeta] (sin color, los dos)
'use strict';
const fs=require('fs'),cp=require('child_process'),C=require('./comun.js'),P=require('./personajes.js'),O=C.S+'/disenos/',D=C.RAIZ+'/img/ulu/',T=C.RAIZ+'/js/interfaz/trika.js';
const r1=x=>Math.round(x*10)/10,SOLO=process.argv[2]||'';let tabla='';
for(const [color,id] of [['azul','ulu_azul'],['violeta','ulu_violeta']].filter(x=>!SOLO||x[0]===SOLO)){
	let base=P.figuras(P.leer(C.S+'/muestras/'+id+'.png'),false,1)[0];const im={habla:base};
	for(const [h,q] of [['A',['celebra','duda']],['B',['parpadea','canta']]])if(fs.existsSync(O+id+'_'+h+'.png')){const g=P.figuras(P.leer(O+id+'_'+h+'.png'),false,2);q.forEach((e,i)=>im[e]=g[i]);}
	if(im.parpadea&&im.canta){Object.assign(im,caras(im.parpadea,im.canta));base=im.habla;}
	const esc=112/base.h,filas=[];let tam=0;
	for(const e of ['habla','canta','parpadea','celebra','duda'])if(im[e]){const f=im[e];let k=esc,x,y;
		if(e==='habla'){x=(100-f.w*k)/2;y=0;}
		else if(e==='canta'||e==='parpadea'){k=112/f.h;const w=base.w*esc;x=(100-w)/2;y=0;filas.push(`\t\t\t${e}: ["img/ulu/${color}_${e}.webp", ${r1(x)}, 0, ${r1(w)}, 112]`);guarda(f,color+'_'+e);continue;}
		else{const cuerpo=ancho(f)/ancho(base);k=esc/cuerpo;x=50-centro(f)*k;y=112-f.h*k;}   // mismo ancho de cuerpo, patas en el mismo suelo
		filas.push(`\t\t\t${e}: ["img/ulu/${color}_${e}.webp", ${r1(x)}, ${r1(y)}, ${r1(f.w*k)}, ${r1(f.h*k)}]`);guarda(f,color+'_'+e);}
	tabla+=(tabla?',\n':'')+`\t\t${color}: {\n${filas.join(',\n')}\n\t\t}`;console.log(color,Object.keys(im).join(' '));}
/** Ancho de las dos patas en el suelo (lo que no cambia con las alas) y su centro. */
function franja(f){let a=f.w,b=0;for(let y=Math.round(f.h*.93);y<f.h*.985;y++)for(let x=0;x<f.w;x++)if(f.b[(y*f.w+x)*4+3]>128){if(x<a)a=x;if(x>b)b=x;}return [a,b];}
function ancho(f){const [a,b]=franja(f);return b-a;}function centro(f){const [a,b]=franja(f);return (a+b)/2;}
/** Las tres caras de «habla» salen de la misma lámina y del mismo cuerpo (el que parpadea): así no tiembla nada al hablar. Los ojos abiertos y el pico abierto vienen de la que habla, encajada al píxel. */
function caras(cerrada,abierta){const {w,h}=cerrada,A=abierta,val=(f,x,y)=>x<0||y<0||x>=f.w||y>=f.h?0:f.b[(y*f.w+x)*4+1]*f.b[(y*f.w+x)*4+3]/255;let mejor=[1e18,0,0];
	for(let dx=-6;dx<=6;dx++)for(let dy=-6;dy<=6;dy++){let t=0;for(let y=Math.round(h*.4);y<h*.9;y+=5)for(let x=Math.round(w*.2);x<w*.8;x+=5)t+=Math.abs(val(cerrada,x,y)-val(A,x+dx,y+dy));if(t<mejor[0])mejor=[t,dx,dy];}
	const [,dx,dy]=mejor,pon=zonas=>{const b=Buffer.from(cerrada.b);for(let y=0;y<h*.4;y++)for(let x=0;x<w;x++){let m=0;for(const [cx,cy,rx,ry] of zonas)m=Math.max(m,Math.min(1,(1-Math.hypot((x/w-cx)/rx,(y/h-cy)/ry))/.22));const X=x+dx,Y=y+dy;if(m<=0||X<0||Y<0||X>=A.w||Y>=A.h)continue;const p=(y*w+x)*4,q=(Y*A.w+X)*4;for(let k=0;k<4;k++)b[p+k]=Math.round(b[p+k]*(1-m)+A.b[q+k]*m);}return {w,h,b};};
	console.log('encaje',dx,dy,'de',w+'x'+h,A.w+'x'+A.h);const ojos=[[.37,.205,.17,.062],[.63,.205,.17,.062]];return {habla:pon(ojos),canta:pon(ojos.concat([[.5,.285,.17,.07]])),parpadea:cerrada};}
function guarda(f,n){cp.execFileSync('ffmpeg',['-y','-v','error','-f','rawvideo','-pix_fmt','rgba','-s',f.w+'x'+f.h,'-i','-','-vf','premultiply=inplace=1,scale=-2:340:flags=lanczos,unpremultiply=inplace=1,format=rgba','-frames:v','1','-c:v','libwebp','-quality','82','-compression_level','6',D+n+'.webp'],{input:f.b,maxBuffer:1e9});}
let s=fs.readFileSync(T,'utf8');const i=s.indexOf('\tARTE: {\n')+9,j=s.indexOf('\n\t},',i);if(i<9||j<0)throw new Error('trika.js: no encuentro ARTE');if(SOLO){const a=s.indexOf('\t\t'+SOLO+': {',i),b=s.indexOf('\n\t\t}',a)+4;if(a<0||a>j)throw new Error('trika.js: no encuentro '+SOLO);fs.writeFileSync(T,s.slice(0,a)+tabla+s.slice(b));}
else fs.writeFileSync(T,s.slice(0,i)+tabla+s.slice(j));
