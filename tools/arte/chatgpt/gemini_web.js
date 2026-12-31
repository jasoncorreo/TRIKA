// Imágenes con la web de Gemini, a mano: el programa prepara los pedidos y recoge las descargas; en la web escribe el usuario.
// NO AUTOMATIZAR LA WEB (29-dic-2026): gemini.google.com/robots.txt prohíbe /app/ a los programas y las condiciones de Google, usar medios automáticos contra ese archivo. El riesgo sería su cuenta de Google.
// 1) node tools/arte/chatgpt/piezas.js --web --ids a,b --archivo indicaciones_web.txt [--rehacer]   -> ../originales/gemini_web/pedidos.html, que abre el usuario
// 2) node tools/arte/chatgpt/gemini_web.js recoger   -> pasa lo pegado en la página (Descargas/gemini_<id>.png) a ../originales/gemini_web/<id>.png · recoger <id> "<archivo>" para una bajada con el botón de Gemini, después de mirarla
'use strict';
const fs=require('fs'),path=require('path'),cp=require('child_process'),os=require('os');
const D=path.join(__dirname,'../originales/gemini_web').replace(/\\/g,'/'),ORDEN=D+'/orden.json',BAJADAS=os.homedir()+'/Downloads';
const html=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/** El mismo pedido de ChatGPT, sin lo que solo entiende Codex. La web rechazó un pedido por «third-party content providers» (29-dic-2026): los suyos no hablan de franquicias y describen el diseño propio (indicaciones_web.txt). */
const limpio=t=>t.replace(/^\$imagegen /,'').replace(/ ?Do not read the repository[^\n]*?then stop\./,'').replace(/; resemblance to designs of existing games, films or other franchises\.$/,'.').trim();

/** Escribe la página. items: [{id, texto, refs}] con las rutas completas de las referencias. */
function pagina(items){fs.mkdirSync(D,{recursive:true});
	const tipo=f=>/\.jpe?g$/i.test(f)?'jpeg':/\.webp$/i.test(f)?'webp':'png';
	const tarjeta=(p,i)=>`<section><h2>${i+1}. ${html(p.id)}</h2><div class="fila">${p.refs.map((r,k)=>`<figure><img alt="Referencia ${k+1}" src="data:image/${tipo(r)};base64,${fs.readFileSync(r).toString('base64')}"><button data-ref>Copiar imagen ${k+1}</button></figure>`).join('')}<div class="texto"><button data-texto>Copiar pedido</button><textarea readonly>${html(limpio(p.texto))}</textarea></div></div><div class="pegar" tabindex="0" data-id="${html(p.id)}">Haz clic aquí y pega el resultado (Ctrl+V)</div></section>`;
	fs.writeFileSync(D+'/pedidos.html',`<!DOCTYPE html><html lang="es"><meta charset="utf-8"><title>Pedidos para Gemini</title><style>
body{margin:0 auto;max-width:980px;padding:24px;background:#17191d;color:#e9e4d8;font:16px/1.5 system-ui,sans-serif}h1{font-size:24px}h2{font-size:19px;margin:0 0 12px}a{color:#e0b860}
section{background:#22252b;border-radius:10px;padding:18px;margin:18px 0}.fila{display:flex;flex-wrap:wrap;gap:18px}figure{margin:0;width:170px}img{width:170px;height:170px;object-fit:contain;background:#3a6ea5;border-radius:6px}
.texto{flex:1 1 380px}textarea{box-sizing:border-box;width:100%;height:170px;margin-top:8px;background:#17191d;color:#bdb8ac;border:1px solid #444;border-radius:6px;padding:8px;font-size:13px}
button{width:100%;margin-top:8px;padding:9px;border:0;border-radius:6px;background:#e0b860;color:#17191d;font:600 15px system-ui,sans-serif;cursor:pointer}.texto button{margin-top:0}button.hecho{background:#7fb58a}
.pegar{margin-top:16px;padding:22px;border:2px dashed #6d6a60;border-radius:8px;text-align:center;cursor:pointer}.pegar:focus{border-color:#e0b860;outline:0}.pegar.hecho{border-style:solid;border-color:#7fb58a}.pegar img{display:block;margin:0 auto 8px;width:260px;height:260px}</style>
<h1>Pedidos para Gemini</h1><p>Estas imágenes <b>todavía no existen</b>: Gemini las crea cuando le envías el pedido.</p><ol><li>Abre <a href="https://gemini.google.com/app" target="_blank" rel="noopener">Gemini</a> y empieza un <b>chat nuevo para cada imagen</b>.</li><li>Si el pedido trae imagen de referencia, cópiala y pégala en el chat (Ctrl+V). Después copia y pega el pedido, <b>envíalo</b> y espera a que aparezca la imagen.</li><li>Cuando salga la imagen, haz clic derecho sobre ella y elige <b>Copiar imagen</b>.</li><li>Vuelve aquí, haz clic en el recuadro de puntos de ese pedido y pulsa <b>Ctrl+V</b>. La página la guarda sola en Descargas con su nombre.</li><li>Cuando termines, dile a Claude «ya las descargué».</li></ol>
${items.map(tarjeta).join('\n')}
<script>
function listo(b,ok,aviso){var t=b.dataset.t||(b.dataset.t=b.textContent);b.textContent=ok?'Copiado':aviso||'No se pudo copiar';b.classList.toggle('hecho',ok);setTimeout(function(){b.textContent=t;},ok?1500:4000);}
function aPng(img){return new Promise(function(ok){var c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;c.getContext('2d').drawImage(img,0,0);c.toBlob(ok,'image/png');});}
function guardar(z,f){var u=URL.createObjectURL(f),a=document.createElement('a'),i=new Image();a.href=u;a.download='gemini_'+z.getAttribute('data-id')+'.'+(f.type==='image/jpeg'?'jpg':f.type==='image/webp'?'webp':'png');document.body.appendChild(a);a.click();a.remove();
i.onload=function(){z.textContent='';z.appendChild(i);z.appendChild(document.createTextNode('Guardada en Descargas: '+a.download+' ('+i.naturalWidth+'x'+i.naturalHeight+')'));z.classList.add('hecho');};i.src=u;}
function imagenDe(l){for(var i=0;i<l.length;i++)if(/^image\\/(png|jpeg|webp)$/.test(l[i].type))return l[i];return null;}
document.addEventListener('paste',function(e){var z=document.activeElement&&document.activeElement.closest('.pegar'),f=imagenDe(e.clipboardData.files);if(!z)return;e.preventDefault();if(f)guardar(z,f);else z.textContent='Lo copiado no es una imagen: en Gemini, clic derecho sobre la imagen y «Copiar imagen»';});
document.addEventListener('dragover',function(e){if(e.target.closest('.pegar'))e.preventDefault();});
document.addEventListener('drop',function(e){var z=e.target.closest('.pegar'),f;if(!z)return;e.preventDefault();f=imagenDe(e.dataTransfer.files);if(f)guardar(z,f);else z.textContent='No llegó como imagen: usa «Copiar imagen» y Ctrl+V';});
document.addEventListener('click',function(e){var b=e.target;
if(b.hasAttribute('data-ref'))Promise.resolve().then(function(){return navigator.clipboard.write([new ClipboardItem({'image/png':aPng(b.parentNode.querySelector('img'))})]);}).then(function(){listo(b,true);},function(){listo(b,false,'Usa clic derecho, «Copiar imagen»');});
if(b.hasAttribute('data-texto')){var t=b.parentNode.querySelector('textarea');Promise.resolve().then(function(){return navigator.clipboard.writeText(t.value);}).then(function(){listo(b,true);},function(){t.select();listo(b,document.execCommand('copy'));});}});
</script></html>`);
	fs.writeFileSync(ORDEN,JSON.stringify({desde:Date.now(),ids:items.map(p=>p.id),usadas:[]}));
	console.log(items.length+' pedidos en '+D+'/pedidos.html');}

/** Tamaño y parte transparente de una imagen. */
function medir(f){const [w,h]=cp.execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=p=0',f],{encoding:'utf8'}).trim().split(',').map(Number);
	const b=cp.execFileSync('ffmpeg',['-v','error','-i',f,'-frames:v','1','-vf','scale=64:64,format=rgba','-f','rawvideo','-']);let z=0;for(let i=3;i<b.length;i+=4)if(b[i]<8)z++;return w+'x'+h+', '+Math.round(z/40.96)+'% transparente'+(z<200?' AVISO: sin fondo transparente':'');}

/** Solo recoge lo pegado en la página, que lleva su id en el nombre. Una descarga con el nombre de Gemini puede ser otra cosa del usuario (el 29-dic-2026 eran emblemas): se mira antes y se indica con su archivo. */
function recoger(id,archivo){const o=JSON.parse(fs.readFileSync(ORDEN,'utf8')),pares={};
	const nuevas=fs.readdirSync(BAJADAS).filter(f=>/\.(png|jpe?g|webp)$/i.test(f)&&!o.usadas.includes(f)).map(f=>({f,ruta:BAJADAS+'/'+f,t:fs.statSync(BAJADAS+'/'+f).mtimeMs})).filter(x=>x.t>o.desde).sort((a,b)=>a.t-b.t);
	const suya=x=>o.ids.find(i=>new RegExp('^gemini_'+i+'( \\(\\d+\\))?\\.').test(x.f));
	if(id&&!o.ids.includes(id))return console.log('«'+id+'» no está en la página: '+o.ids.join(', '));
	if(id&&(!archivo||!fs.existsSync(archivo)))return console.log('Falta el archivo: recoger '+id+' "<ruta de la imagen>"');
	if(id)pares[id]={f:path.basename(archivo),ruta:archivo};else nuevas.forEach(x=>{const i=suya(x);if(i){pares[i]=x;o.usadas.push(x.f);}});	// pegada dos veces: vale la última
	for(const i of Object.keys(pares)){const d=D+'/'+i+'.png';if(fs.existsSync(d))fs.renameSync(d,D+'/'+i+'_antes_'+Date.now()+'.png');
		cp.execFileSync('ffmpeg',['-y','-v','error','-i',pares[i].ruta,'-frames:v','1',d]);console.log(i+' <- '+pares[i].f+' ('+medir(d)+')');}
	fs.writeFileSync(ORDEN,JSON.stringify(o));
	const faltan=o.ids.filter(i=>!fs.existsSync(D+'/'+i+'.png')||fs.statSync(D+'/'+i+'.png').mtimeMs<o.desde),otras=nuevas.filter(x=>/^gemini_generated/i.test(x.f));
	if(faltan.length)console.log('Faltan: '+faltan.join(', '));
	if(!id&&otras.length)console.log('Sin tocar, mirarlas antes: '+otras.map(x=>x.f).join(', '));}
module.exports={pagina};
if(require.main===module){if(process.argv[2]==='recoger')recoger(process.argv[3],process.argv[4]);else console.log('Uso: node tools/arte/chatgpt/gemini_web.js recoger [id "archivo"]   (la página la hace piezas.js --web)');}
