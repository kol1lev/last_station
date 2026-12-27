// Each installation owns its own double-buffered slot. Simultaneous writes from
// different devices cannot overwrite one another; vector clocks detect forks.
export interface StoragePort { keys():Promise<string[]>; get(keys:string[]):Promise<Record<string,string>>; set(key:string,value:string):Promise<void> }
type Clock=Record<string,number>;
type Head={v:1; epoch?:string; id:string; clock:Clock; bank:0|1; parts:number; bytes:number; date:number; codec:"gzip"|"raw"};
export type Choice={name:string; text:string|null; clock:Clock};
const P="ls2_", ID=/^[a-f0-9]{16}$/, PART=3000, MAX_PARTS=56, MAX_JSON=805000;
const RESET=P+"reset";
const gameKey=(k:string)=>/^ls2_[a-f0-9]{16}_(h|[01]_([0-9]|[1-9][0-9]))$/.test(k);
const randomId=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>v.toString(16).padStart(2,"0")).join("");
const key=(id:string)=>P+id+"_h";
const part=(h:Head,i:number)=>P+h.id+"_"+h.bank+"_"+i;
const merge=(...clocks:Clock[])=>Object.assign({},...clocks.flatMap(c=>Object.entries(c).map(([k])=>({[k]:Math.max(...clocks.map(a=>a[k]||0))})))) as Clock;
const ge=(a:Clock,b:Clock)=>Object.entries(b).every(([k,v])=>(a[k]||0)>=v);
const eq=(a:Clock,b:Clock)=>ge(a,b)&&ge(b,a);
function validClock(c:unknown):c is Clock{return !!c&&typeof c==="object"&&!Array.isArray(c)&&Object.keys(c).length<=64&&Object.entries(c).every(([k,v])=>ID.test(k)&&Number.isSafeInteger(v)&&v>0);}
function parseHead(s:string,k:string):Head {
  const h=JSON.parse(s) as Head;
  if(h.v!==1||!ID.test(h.id)||key(h.id)!==k||!validClock(h.clock)||!h.clock[h.id]||![0,1].includes(h.bank)||
    !Number.isInteger(h.parts)||h.parts<0||h.parts>MAX_PARTS||!Number.isSafeInteger(h.bytes)||h.bytes<0||h.bytes>PART*MAX_PARTS||
    h.parts!==Math.ceil(h.bytes/PART)||!["gzip","raw"].includes(h.codec)||!Number.isSafeInteger(h.date))throw Error("Сохранение VK повреждено. Локальная игра доступна.");
  return h;
}
async function encode(text:string|null){
  if(text===null)return {data:"",codec:"raw" as const};
  const raw=new TextEncoder().encode(text);
  if(raw.length>MAX_JSON)throw Error("Сохранение слишком большое для VK. На устройстве оно сохранено.");
  const zipped=typeof CompressionStream!=="undefined"&&typeof DecompressionStream!=="undefined";
  const bytes=zipped?new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer()):raw;
  let b="";for(let i=0;i<bytes.length;i+=8192)b+=String.fromCharCode(...bytes.subarray(i,i+8192));
  const data=btoa(b);
  if(data.length>PART*MAX_PARTS)throw Error("Сохранение слишком большое для VK. На устройстве оно сохранено.");
  return {data,codec:zipped?"gzip" as const:"raw" as const};
}
async function decode(s:string,codec:Head["codec"]){
  if(!s)return null;
  const bytes=Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  if(codec==="raw")return new TextDecoder().decode(bytes);
  const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  const chunks:Uint8Array<ArrayBuffer>[]=[];let size=0;
  for(;;){const r=await reader.read();if(r.done)break;size+=r.value.length;if(size>MAX_JSON){await reader.cancel();throw Error("Слишком большой файл сохранения.");}chunks.push(new Uint8Array(r.value));}
  return new Blob(chunks).text();
}
export class CloudSaves {
  private clock:Clock={}; private baseline:string|null=null; private id:string; private epoch:string;
  private readonly prefix="station.vk.sync.v2.";
  private port:StoragePort; private store:Storage; private validate:(s:string)=>boolean;
  constructor(port:StoragePort,store:Storage,validate:(s:string)=>boolean,scope:string){
    this.port=port;this.store=store;this.validate=validate;
    this.prefix+=scope+".";
    this.epoch=store.getItem(this.prefix+"epoch")||"";
    this.id=store.getItem(this.prefix+"device")||"";
    if(!ID.test(this.id)){this.id=randomId();store.setItem(this.prefix+"device",this.id);}
    const meta=JSON.parse(store.getItem(this.prefix+"base")||"null");
    if(meta&&validClock(meta.clock)&&(meta.text===null||typeof meta.text==="string")){this.clock=meta.clock;this.baseline=meta.text;}
  }
  private mark(text:string|null,c:Clock){this.store.setItem(this.prefix+"base",JSON.stringify({text,clock:c}));this.clock=c;this.baseline=text;}
  private async heads(){
    const names=(await this.port.keys()).filter(n=>/^ls2_[a-f0-9]{16}_h$/.test(n));
    if(names.length>64)throw Error("Превышен лимит устройств для облачного сохранения.");
    const entries:Head[]=[];
    for(let i=0;i<names.length;i+=10){
      const group=names.slice(i,i+10),records=await this.port.get(group);
      for(const k of group)if(records[k]){const h=parseHead(records[k],k);if((h.epoch||"")===this.epoch)entries.push(h);}
    }
    return entries;
  }
  private async read(h:Head){
    let data="";
    for(let i=0;i<h.parts;i+=10){const ks=Array.from({length:Math.min(10,h.parts-i)},(_,j)=>part(h,i+j));const r=await this.port.get(ks);data+=ks.map(k=>r[k]||"").join("");}
    const head=(await this.port.get([key(h.id)]))[key(h.id)];
    if(!head||!eq(parseHead(head,key(h.id)).clock,h.clock)||data.length!==h.bytes)throw Error("Сохранение обновилось. Повтори синхронизацию.");
    const text=await decode(data,h.codec);if(text!==null&&!this.validate(text))throw Error("Сохранение VK не прошло проверку. Локальная копия не изменена.");
    return text;
  }
  // Never resolves divergent progress based on wall clock or on phase number.
  async inspect(local:string|null):Promise<{choices:Choice[];adopt?:Choice;erased?:boolean}>{
    const epoch=(await this.port.get([RESET]))[RESET]||"";
    if(epoch&&!ID.test(epoch))throw Error("Очистка хранилища не завершена.");
    if(epoch!==this.epoch){
      this.store.removeItem(this.prefix+"base");this.clock={};this.baseline=null;
      // Caller clears local saves BEFORE acknowledging the new generation.
      return {choices:[],erased:true};
    }
    const all=await this.heads(),heads=all.filter(h=>!all.some(j=>j!==h&&ge(j.clock,h.clock)&&!eq(h.clock,j.clock)));
    if(!heads.length||heads.length===1&&ge(this.clock,heads[0].clock))return {choices:[]};
    const choices:Choice[]=[];
    for(const h of heads){const text=await this.read(h);choices.push({name:new Date(h.date).toLocaleString("ru-RU"),text,clock:h.clock});}
    if(choices.length===1&&(local===null&&!Object.keys(this.clock).length||local===choices[0].text||local===this.baseline&&ge(choices[0].clock,this.clock)))return {choices:[],adopt:choices[0]};
    return {choices};
  }
  async acknowledgeReset(){
    const epoch=(await this.port.get([RESET]))[RESET]||"";
    if(epoch&&!ID.test(epoch))throw Error("Очистка хранилища не завершена.");
    this.epoch=epoch;this.store.setItem(this.prefix+"epoch",epoch);
  }
  async erase(){
    // A non-player marker prevents previously offline devices from republishing deleted data.
    const next=randomId();await this.port.set(RESET,"deleting-"+next);
    const ks=(await this.port.keys()).filter(gameKey);
    for(const k of ks)await this.port.set(k,"");
    for(let i=0;i<ks.length;i+=10){const group=ks.slice(i,i+10),r=await this.port.get(group);if(group.some(k=>r[k]))throw Error("VK не подтвердил полное удаление.");}
    await this.port.set(RESET,next);
    if((await this.port.get([RESET]))[RESET]!==next)throw Error("VK не подтвердил удаление.");
    this.store.removeItem(this.prefix+"base");this.store.removeItem(this.prefix+"device");this.store.setItem(this.prefix+"epoch",next);
    this.clock={};this.baseline=null;this.epoch=next;
  }
  accept(s:Choice){this.mark(s.text,s.clock);}
  // The UI explicitly selected a branch after seeing every competing head.
  async publish(text:string|null,accepted:Clock[]=[]){
    if(((await this.port.get([RESET]))[RESET]||"")!==this.epoch)throw Error("Сохранения были удалены. Обнови меню.");
    if(text===this.baseline&&!accepted.length&&Object.keys(this.clock).length)return;
    if(text===null&&!accepted.length&&!Object.keys(this.clock).length)return;
    const all=await this.heads(),base=merge(this.clock,...accepted);
    if(all.some(h=>!ge(base,h.clock)))throw Error("На другом устройстве есть прогресс. Выбери сохранение в главном меню.");
    const old=all.find(h=>h.id===this.id),c=merge(base);c[this.id]=(c[this.id]||0)+1;
    const {data,codec}=await encode(text),h:Head={v:1,epoch:this.epoch,id:this.id,clock:c,bank:old?.bank===0?1:0,parts:Math.ceil(data.length/PART),bytes:data.length,date:Date.now(),codec};
    for(let i=0;i<h.parts;i++)await this.port.set(part(h,i),data.slice(i*PART,(i+1)*PART));
    if(((await this.port.get([RESET]))[RESET]||"")!==this.epoch)throw Error("Сохранения были удалены. Обнови меню.");
    await this.port.set(key(this.id),JSON.stringify(h));this.mark(text,c);
  }
}
