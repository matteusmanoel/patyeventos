import { supabase } from './lib';

const BUCKET = 'product-photos';
const TYPES: Record<string,string> = {'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
const signed = new Map<string,{url:string;expires:number}>();

export function validateProductPhoto(file: Pick<File,'type'|'size'>) {
  if(!TYPES[file.type]) throw new Error('Escolha uma foto JPG, PNG ou WebP.');
  if(file.size > 5*1024*1024) throw new Error('A foto deve ter até 5 MB.');
  if(!file.size) throw new Error('A foto está vazia. Escolha outro arquivo.');
}

export async function uploadProductPhoto(file: File): Promise<string> {
  validateProductPhoto(file);
  if(!supabase) throw new Error('Conexão indisponível.');
  const path = `products/${crypto.randomUUID()}.${TYPES[file.type]}`;
  const {error}=await supabase.storage.from(BUCKET).upload(path,file,{contentType:file.type,upsert:false});
  if(error) throw error;
  return path;
}

export async function getProductPhotoUrl(path: string): Promise<string> {
  if(!supabase) throw new Error('Conexão indisponível.');
  const cached=signed.get(path);
  if(cached && cached.expires>Date.now()) return cached.url;
  const {data,error}=await supabase.storage.from(BUCKET).createSignedUrl(path,3600);
  if(error) throw error;
  signed.set(path,{url:data.signedUrl,expires:Date.now()+50*60*1000});
  return data.signedUrl;
}

export async function withProductPhotos(backup: unknown) {
  if(!supabase) throw new Error('Conexão indisponível.');
  const data=backup as {catalog_items?:{photo_path?:string|null}[];[key:string]:unknown};
  const paths=[...new Set((data.catalog_items||[]).map(i=>i.photo_path).filter((p):p is string=>!!p))];
  const photo_assets:{path:string;content_type:string;base64:string}[]=[];
  for(const path of paths) {
    const result=await supabase.storage.from(BUCKET).download(path);
    if(result.error) throw new Error('Não foi possível incluir todas as fotos no backup. Tente novamente.');
    const base64=await new Promise<string>((resolve,reject)=>{
      const reader=new FileReader();reader.onerror=()=>reject(new Error('Erro ao preparar foto para backup.'));
      reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.readAsDataURL(result.data);
    });
    photo_assets.push({path,content_type:result.data.type,base64});
  }
  return {...data,photo_assets};
}
