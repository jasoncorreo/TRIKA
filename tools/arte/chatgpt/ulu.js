// Pasa a img/ulu los gestos de Ulu pintados por disenos.js y pone en js/interfaz/trika.js dónde va cada uno (marco de 100 x 112). Uso: node tools/arte/chatgpt/ulu.js
'use strict';
const fs=require('fs'),cp=require('child_process'),C=require('./comun.js'),P=require('./personajes.js'),O=C.S+'/disenos/',D=C.RAIZ+'/img/ulu/',T=C.RAIZ+'/js/interfaz/trika.js';
const r1=x=>Math.round(x*10)/10;let tabla='';
for(const [color,id] of [['azul','ulu_azul'],['violeta','ulu_violeta']]){
	const base=P.figuras(P.leer(C.S+'/muestras/'+id+'.png'),false,1)[0],im={habla:base};
	for(const [h,q] of [['A',['celebra','duda']],['B',['parpadea','canta']]])if(fs.existsSync(O+id+'_'+h+'.png')){const g=P.figuras(P.leer(O+id+'_'+h+'.png'),false,2);q.forEach((e,i)=>im[e]=g[i]);}
	const esc=112/base.h,filas=[];let tam=0;
	for(const e of ['habla','canta','parpadea','celebra','duda'])if(im[e]){const f=im[e];let k=esc,x,y;
		if(e==='habla'){x=(100-f.w*k)/2;y=0;}
		else if(e==='canta'||e==='parpadea'){k=112/f.h;const w=base.w*esc;x=(100-w)/2;y=0;filas.push(`\t\t\t${e}: ["img/ulu/${color}_${e}.webp", ${r1(x)}, 0, ${r1(w)}, 112]`);guarda(f,color+'_'+e);continue;}
		else{const cuerpo=ancho(f)/ancho(base);k=esc/cuerpo;x=50-centro(f)*k;y=112-f.h*k;}   // mismo ancho de cuerpo, patas en el mismo suelo
		filas.push(`\t\t\t${e}: ["img/ulu/${color}_${e}.webp", ${r1(x)}, ${r1(y)}, ${r1(f.w*k)}, ${r1(f.h*k)}]`);guarda(f,color+'_'+e);}
	tabla+=(tabla?',\n':'')+`\t\t${color}: {\n${filas.join(',\n')}\n\t\t}`;console.log(color,Object.keys(im).join(' '));}
/** Ancho del cuerpo justo encima de las patas (lo que no cambia con las alas) y su centro. */
function franja(f){let a=f.w,b=0;for(let y=Math.round(f.h*.86);y<f.h*.92;y++)for(let x=0;x<f.w;x++)if(f.b[(y*f.w+x)*4+3]>128){if(x<a)a=x;if(x>b)b=x;}return [a,b];}
function ancho(f){const [a,b]=franja(f);return b-a;}function centro(f){const [a,b]=franja(f);return (a+b)/2;}
function guarda(f,n){cp.execFileSync('ffmpeg',['-y','-v','error','-f','rawvideo','-pix_fmt','rgba','-s',f.w+'x'+f.h,'-i','-','-vf','premultiply=inplace=1,scale=-2:340:flags=lanczos,unpremultiply=inplace=1,format=rgba','-frames:v','1','-c:v','libwebp','-quality','82','-compression_level','6',D+n+'.webp'],{input:f.b,maxBuffer:1e9});}
let s=fs.readFileSync(T,'utf8');const i=s.indexOf('\tARTE: {\n')+9,j=s.indexOf('\n\t},',i);if(i<9||j<0)throw new Error('trika.js: no encuentro ARTE');fs.writeFileSync(T,s.slice(0,i)+tabla+s.slice(j));
