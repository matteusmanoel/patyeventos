// Administrative companion to restore-backup.mjs. Never run in the browser.
import {readFile} from 'node:fs/promises';
import {createClient} from '@supabase/supabase-js';
const url=process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const key=process.env.SUPABASE_SECRET_KEY;
if(!url||!key||!process.argv[2]) throw new Error('Defina URL, SUPABASE_SECRET_KEY e informe backup.json.');
const backup=JSON.parse(await readFile(process.argv[2],'utf8'));
if(backup.format!=='paty-eventos-v1') throw new Error('Backup inválido.');
const s=createClient(url,key,{auth:{persistSession:false}});
let count=0;
for(const asset of backup.photo_assets || []) {
 if(!/^products\/[0-9a-f-]+\.(jpg|png|webp)$/.test(asset.path)||!['image/jpeg','image/png','image/webp'].includes(asset.content_type)) throw new Error('Foto inválida no backup.');
 const bytes=Buffer.from(asset.base64,'base64');
 if(bytes.length>5242880)throw new Error('Foto excede limite.');
 const {error}=await s.storage.from('product-photos').upload(asset.path,bytes,{contentType:asset.content_type,upsert:true});
 if(error)throw error;
 count++;
}
console.log(`${count} fotos restauradas.`);
