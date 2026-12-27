import "./style.css";
import { createGame } from "./game/config";
import bridge from "@vkontakte/vk-bridge";

// VK waits for this handshake. Keep the normal browser and offline
// entry independent of the host response, so a delayed bridge never
// prevents the game from opening.
if (bridge.isEmbedded()) {
  void bridge.send("VKWebAppInit").catch(() => {});
}

// Vite's stylesheet link may finish after the module fetch. Wait for the
// rules to exist, then explicitly load the two local FontFace objects before
// any Phaser text measures glyphs. The document's inline offline stylesheet
// already supplies them. A failed stylesheet/font retains the system fallback.
async function start(){
  try{
    if(document.fonts){
      const link=document.querySelector<HTMLLinkElement>('link[rel="stylesheet"]');
      if(link&&!link.sheet)await new Promise<void>(resolve=>{
        let timeout=0;
        const done=()=>{window.clearTimeout(timeout);link.removeEventListener("load",done);link.removeEventListener("error",done);resolve();};
        link.addEventListener("load",done,{once:true});link.addEventListener("error",done,{once:true});
        timeout=window.setTimeout(done,2400);
        if(link.sheet)done();
      });
      const probe="Последний вокзал · 0123456789 ₽ ∞";
      const faces=[...document.fonts].filter(f=>f.family.replace(/['"]/g,"")==="Nunito");
      await Promise.allSettled([...faces.map(f=>f.load()),document.fonts.load("400 14px Nunito",probe),document.fonts.load("700 14px Nunito",probe)]);
      await document.fonts.ready;
    }
  }catch{}
  createGame("game");
}
void start();
