import bridge from "@vkontakte/vk-bridge";
import {CloudSaves,type StoragePort} from "./vk-cloud.ts";
import {restoreSession,scopeShift,readLocalText,replaceLocalText,eraseLocalCopies} from "./game/save.ts";
export const platform={verified:false,hidden:false,scope:"web",cloudReady:false,cloudBusy:false,applying:false,adBusy:false};
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const localNotice=(str:string)=>{$("cloudStatus").textContent=str};
const deadline=<T>(p:Promise<T>,ms=4500)=>new Promise<T>((resolve,reject)=>{
  const id=setTimeout(()=>reject(Error("VK не ответил. Сохранение на устройстве не изменено.")),ms);
  p.then(resolve,reject).finally(()=>clearTimeout(id));
});
const port:StoragePort={
  async keys(){const keys:string[]=[];for(let i=0;i<1000;i+=100){const r=await deadline(bridge.send("VKWebAppStorageGetKeys",{count:100,offset:i}));keys.push(...r.keys);if(r.keys.length<100)return keys;}throw Error("Хранилище VK переполнено.");},
  async get(keys){const r=await deadline(bridge.send("VKWebAppStorageGet",{keys}));return Object.fromEntries(r.keys.map(x=>[x.key,x.value]));},
  async set(key,value){if((await deadline(bridge.send("VKWebAppStorageSet",{key,value}))).result!==true)throw Error("VK не подтвердил запись.");}
};
let cloud:CloudSaves|undefined,consentInMemory=false,syncPaused=false,nextWrite=0;
let serial=Promise.resolve<void>(undefined);
const guarded=async<T>(f:()=>Promise<T>)=>navigator.locks?navigator.locks.request("station-cloud-"+platform.scope,f):f();
const legalKey=()=>"station.legal.2026-12-27."+platform.scope;
export function termsAccepted(){if(consentInMemory)return true;try{return localStorage.getItem(legalKey())==="1";}catch{return false;}}
export function acceptTerms(){consentInMemory=true;try{localStorage.setItem(legalKey(),"1");}catch{}}
export function vkLaunchEntry(){
  if(bridge.isWebView()||[...new URLSearchParams(location.search).keys()].some(k=>k==="sign"||k.startsWith("vk_")))return true;
  if(bridge.isIframe()){if(!document.referrer)return true;try{return /(^|\.)(vk\.com|vk\.ru|vk\.me)$/.test(new URL(document.referrer).hostname);}catch{return false;}}
  return false;
}
export function handshake(){
  // Native initialization must not wait for fonts, legal acceptance or the API server.
  if(bridge.isEmbedded()&&[...new URLSearchParams(location.search).keys()].some(k=>k.startsWith("vk_")))void deadline(bridge.send("VKWebAppInit")).catch(()=>{});
  bridge.subscribe(({detail})=>{
    if(!bridge.isEmbedded()||!vkLaunchEntry())return;
    if(detail.type==="VKWebAppViewHide"||detail.type==="VKWebAppViewRestore"){platform.hidden=detail.type==="VKWebAppViewHide";dispatchEvent(new Event("station:view"));}
    if(detail.type==="VKWebAppUpdateInsets"||detail.type==="VKWebAppUpdateConfig"){
      const data=detail.data;if(data&&"insets" in data&&data.insets)for(const k of ["left","right","top","bottom"] as const){
        const n=data.insets[k];if(Number.isFinite(n)&&n>=0&&n<=Math.max(innerHeight,innerWidth)/2)document.documentElement.style.setProperty("--vk-"+k,n+"px");
      }
    }
  });
}
export async function enableVerifiedVK(){
  const id=new URLSearchParams(location.search).get("vk_user_id");
  if(!id||!/^\d{1,20}$/.test(id))throw Error("Не удалось определить профиль для сохранения. Открой игру из VK.");
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("last-station/vk-slot/v1:"+id));
  platform.scope=Array.from(new Uint8Array(digest).slice(0,16),b=>b.toString(16).padStart(2,"0")).join("");scopeShift(platform.scope);
  platform.verified=true;
}
function available(){return platform.verified&&termsAccepted();}
export function scheduleCloud(force=false){
  if(!available()||!cloud||!platform.cloudReady||syncPaused)return;
  if(!force&&Date.now()<nextWrite)return;nextWrite=Date.now()+30000;
  // Read the save inside the serialized callback, not before a queued write.
  serial=serial.then(()=>guarded(async()=>{
    if(!cloud||syncPaused||!platform.cloudReady)return;
    const text=readLocalText();await cloud.publish(text);localNotice("Прогресс синхронизирован с VK.");
  })).catch(()=>{platform.cloudReady=false;syncPaused=true;localNotice("Облако не обновилось. Локальная копия сохранена. Нажми «Проверить сохранения VK» в меню.");});
}
const describe=(t:string|null)=>{const m=t&&restoreSession(t)?.shift;return m?"фаза "+m.phase+", пассажиров: "+m.served+", "+Math.floor(m.age/60)+" мин":"без активной смены";};
export async function refreshCloud(onAdopt:()=>void){
  if(!available()||platform.cloudBusy)return;
  platform.cloudBusy=true;syncPaused=true;platform.cloudReady=false;
  $("cloudChoices").replaceChildren();localNotice("Проверяем сохранения VK…");
  $<HTMLButtonElement>("introStart").disabled=true;$("localStart").hidden=false;
  try{
    await serial;
    await guarded(async()=>{
      cloud=new CloudSaves(port,localStorage,s=>!!restoreSession(s),platform.scope);
      let local=readLocalText(),r=await cloud.inspect(local);
      // Do not replace a running scene; the caller may abandon sync while VK is slow.
      if($("app").dataset.entry!=="intro"||readLocalText()!==local){localNotice("Продолжай на устройстве. Сверим прогресс в главном меню.");return;}
      if(r.erased){eraseLocalCopies();await cloud.acknowledgeReset();onAdopt();local=null;r=await cloud.inspect(null);}
      if(r.choices.length){
        localNotice("Найдены разные сохранения. Выбери смену, которую продолжить на всех устройствах.");
        const choices=[{name:"На этом устройстве",text:local},...r.choices];
        for(const [i,c] of choices.entries()){const b=document.createElement("button");b.type="button";b.textContent=c.name+" · "+describe(c.text);b.onclick=async()=>{
          if(platform.cloudBusy||$("app").dataset.entry!=="intro")return;
          platform.cloudBusy=true;platform.applying=true;
          try{await guarded(async()=>{
            if(readLocalText()!==local)throw Error("Сохранение изменилось. Проверь сохранения ещё раз.");
            // Confirm upload first; do not change the local game if VK rejects the choice.
            await cloud!.publish(c.text,r.choices.map(x=>x.clock));
            if(i>0)replaceLocalText(c.text,true);
            onAdopt();$("cloudChoices").replaceChildren();localNotice("Выбранная смена сохранена в VK.");platform.cloudReady=true;syncPaused=false;
          });}catch{localNotice("Не удалось подтвердить синхронизацию. Проверь сохранения ещё раз.");}
          finally{platform.cloudBusy=false;platform.applying=false;}
        };$("cloudChoices").append(b);}
        return;
      }
      if(r.adopt){replaceLocalText(r.adopt.text,true);cloud.accept(r.adopt);onAdopt();}
      syncPaused=false;platform.cloudReady=true;localNotice("Сохранения VK проверены.");scheduleCloud(true);
    });
  }catch{localNotice("Облако VK недоступно. Можно играть с сохранением на этом устройстве.");}
  finally{platform.cloudBusy=false;$("localStart").hidden=true;$<HTMLButtonElement>("introStart").disabled=!termsAccepted();}
}
export const AD_REWARD_COINS=10;
let nativeAdPending=false,adTicket=0;
export function cancelReward(){if(platform.adBusy){adTicket++;platform.adBusy=false;}}
export async function rewardAvailable():Promise<"ready"|"empty"|"pending"|"error">{
  if(!available())return "error";
  if(nativeAdPending)return "pending";
  try{return (await deadline(bridge.send("VKWebAppCheckNativeAds",{ad_format:"reward"}))).result===true?"ready":"empty";}
  catch{return "error";}
}
export async function showReward():Promise<boolean>{
  if(!available()||nativeAdPending)return false;
  const ticket=++adTicket;nativeAdPending=platform.adBusy=true;
  try{return (await deadline(bridge.send("VKWebAppShowNativeAds",{ad_format:"reward"}),150000)).result===true&&ticket===adTicket;}
  catch{return false;}
  finally{nativeAdPending=false;if(ticket===adTicket)platform.adBusy=false;}
}

export async function eraseProgress(){
  if(platform.cloudBusy||platform.applying)throw Error("Дождись проверки сохранений, затем повтори удаление.");
  platform.applying=platform.cloudBusy=true;syncPaused=true;platform.cloudReady=false;
  try{
    if(platform.verified){
      if(!available())throw Error("Сначала прими правила игры.");
      await serial;await guarded(async()=>{cloud=new CloudSaves(port,localStorage,s=>!!restoreSession(s),platform.scope);await cloud.erase();});
    }
    eraseLocalCopies();$("cloudChoices").replaceChildren();localNotice(platform.verified?"Сохранения удалены из VK и с этого устройства.":"Сохранения удалены с этого устройства.");
  }finally{platform.applying=platform.cloudBusy=false;}
}
