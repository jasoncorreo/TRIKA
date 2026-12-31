// node tools/arte/chatgpt/hoja.js salida.png lado columnas archivos... -> hoja de contacto con el nombre debajo (ffmpeg)
const cp=require('child_process'),path=require('path');
const [sal,lado,cols,...fs_]=process.argv.slice(2);const L=+lado,C=+cols,F=Math.ceil(fs_.length/C);
const ent=[],fil=[];fs_.forEach((f,i)=>{ent.push('-i',f);const t=path.basename(f).replace(/\.png$/i,'').replace(/[^\w .-]/g,'').slice(0,26);
fil.push(`[${i}:v]format=rgba,scale=${L}:${L}:flags=lanczos[s${i}];color=c=0x4a4050:s=${L}x${L+16}[b${i}];[b${i}][s${i}]overlay=0:0:shortest=1,drawtext=fontfile='C\\:/Windows/Fonts/arial.ttf':text='${t}':x=3:y=${L+1}:fontsize=12:fontcolor=white,trim=end_frame=1,setpts=0[t${i}]`);});
const pos=fs_.map((_,i)=>`${(i%C)*L}_${Math.floor(i/C)*(L+16)}`).join('|');
fil.push(fs_.map((_,i)=>`[t${i}]`).join('')+(fs_.length>1?`xstack=inputs=${fs_.length}:layout=${pos}:fill=0x4a4050[o]`:'null[o]'));
// el filtro va en un archivo: con muchas cartas la orden no cabe en Windows
const guion=path.resolve(sal)+'.filtro.txt';require('fs').writeFileSync(guion,fil.join(';'));
const r=cp.spawnSync('ffmpeg',['-y','-v','error',...ent,'-/filter_complex',guion,'-map','[o]','-frames:v','1',sal],{encoding:'utf8'});
require('fs').unlinkSync(guion);
if(r.error||r.status!==0){console.log('ERROR',String(r.error||r.stderr).slice(0,800));process.exitCode=1;}else console.log('ok',fs_.length);
