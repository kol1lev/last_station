import "./style.css";
import {createGame} from "./game/config";
import {verifyVKLaunch} from "./vk-auth";
import {enableVerifiedVK,handshake,vkLaunchEntry,acceptTerms} from "./vk-platform";
handshake();
function failure(message:string){
  window.clearTimeout((window as typeof window&{stationBootTimer?:number}).stationBootTimer);
  document.getElementById("boot")!.hidden=false;
  document.getElementById("bootProgress")!.hidden=true;
  document.getElementById("bootMessage")!.textContent=message;
  document.getElementById("bootRetry")!.hidden=false;
}
async function start(){
  const vk=vkLaunchEntry();
  if(vk){
    const timer=(window as typeof window&{stationBootTimer?:number});clearTimeout(timer.stationBootTimer);
    const box=document.getElementById("bootLegal")!,agree=document.getElementById("bootConsent") as HTMLInputElement,
      button=document.getElementById("bootContinue") as HTMLButtonElement;
    box.hidden=false;document.getElementById("bootProgress")!.hidden=true;document.getElementById("bootMessage")!.textContent="Вход через VK";
    agree.addEventListener("change",()=>button.disabled=!agree.checked);
    await new Promise<void>(resolve=>{button.onclick=e=>{if(e.isTrusted&&agree.checked){button.onclick=null;button.disabled=true;resolve();}};});
    box.hidden=true;document.getElementById("bootProgress")!.hidden=false;document.getElementById("bootMessage")!.textContent="Проверяем запуск в VK…";
    timer.stationBootTimer=setTimeout(()=>{if(!document.getElementById("boot")!.hidden)failure("Загрузка не завершилась. Проверь соединение или попробуй снова.");},20000);
  }
  const check=await verifyVKLaunch();
  if(!check.ok){failure("Не удалось подтвердить запуск в VK. Открой «Последний вокзал» заново из каталога VK Игр или повтори проверку.");return;}
  if(check.reason==="verified"){if(!vk){failure("Не удалось подтвердить согласие на запуск.");return;}await enableVerifiedVK();acceptTerms();}
  else if(check.reason!=="standalone"){failure("Не удалось проверить способ запуска игры.");return;}
  try{
    if(document.fonts){
      const link=document.querySelector<HTMLLinkElement>('link[rel="stylesheet"]');
      if(link&&!link.sheet)await new Promise<void>(resolve=>{
        const done=()=>{clearTimeout(timer);link.removeEventListener("load",done);link.removeEventListener("error",done);resolve();};
        const timer=setTimeout(done,2400);link.addEventListener("load",done,{once:true});link.addEventListener("error",done,{once:true});if(link.sheet)done();
      });
      const probe="Последний вокзал · 0123456789 ₽ ∞";
      await Promise.race([Promise.allSettled([document.fonts.load("400 14px Nunito",probe),document.fonts.load("700 14px Nunito",probe),document.fonts.ready]),new Promise(r=>setTimeout(r,2500))]);
    }
  }catch{/* A blocked font uses the system font. */}
  createGame("game");
}
void start().catch(()=>failure("Не удалось запустить игру. Проверь подключение и повтори загрузку."));
