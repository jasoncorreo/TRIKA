// Pasa al juego los escenarios ya revisados: copia ../originales/revisar_escenarios/<id>.webp a img/aventura y pone su ruta en los datos.
// Uso: node tools/arte/chatgpt/conectar_escenarios.js costa,arena,mapa_umbra   (después: npm run escenas)
const fs=require('fs'),path=require('path'),RAIZ=path.join(__dirname,'../../..'),de=id=>path.join(RAIZ,'tools/arte/originales/revisar_escenarios',id+'.webp');
let extras=fs.readFileSync(RAIZ+'/aventura/extras.json','utf8'),mapas=fs.readFileSync(RAIZ+'/js/datos/aventura.js','utf8'),n=0;
for(const id of String(process.argv[2]||'').split(',').filter(Boolean)){
	if(!fs.existsSync(de(id))){console.log('NO EXISTE '+id);continue;}
	const m=/^mapa_(\w+)$/.exec(id),ruta=m?'img/aventura/mapas/'+m[1]+'.webp':'img/aventura/fondos/'+id+'.webp';
	if(m){const nombre=m[1][0].toUpperCase()+m[1].slice(1),r=new RegExp('(nombre: "'+nombre+'", ANCHO:.*IMAGEN: ")[^"]*');if(!r.test(mapas)){console.log('SIN REGIÓN '+id);continue;}mapas=mapas.replace(r,'$1'+ruta);}
	else{const r=new RegExp('("'+id+'"\\s*:\\s*\\[(?:\\s*"[^"]*"\\s*,){4}\\s*")[^"]*');if(!r.test(extras)){console.log('SIN FONDO '+id);continue;}extras=extras.replace(r,'$1'+ruta);}
	fs.mkdirSync(path.dirname(RAIZ+'/'+ruta),{recursive:true});fs.copyFileSync(de(id),RAIZ+'/'+ruta);n++;}
JSON.parse(extras);fs.writeFileSync(RAIZ+'/aventura/extras.json',extras);fs.writeFileSync(RAIZ+'/js/datos/aventura.js',mapas);console.log('conectados '+n);
