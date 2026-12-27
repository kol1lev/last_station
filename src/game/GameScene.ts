import {
  hitInfo,
  nextStep,
  infoFor,
  feedbackFor,
  materialName,
  type InfoChoice,
  type ResourceInfo,
} from "./clarity.ts";
import { threatIndicators } from "./threat-indicators.ts";
import { B } from "./balance.ts";
import { WORLD, SPAWN, POINTS, ARCHER_TOWER } from "./layout.ts";
import { taskDisplay, actionDisplay,compactHudQuantity } from "./hud.ts";
import { FloatingStick } from "./joystick.ts";
import { metricsForPage } from "../analytics.ts";
import { readShiftSession, persist, clearShift, capturePhaseCheckpoint, repeatPhase, replaceLocalText, previousLocalText, legacyLocalText, restoreSession, type PhaseCheckpoint } from "./save.ts";
import { guidanceGoal,routeIdentity,advanceGuidedDestination,clickedPad,clickedResource,manualDestination } from "./guidance.ts";
import {tutorialGoal} from "./tutorial.ts";
import {admissionBadgeRect,departureButtonRect} from "./world-markers.ts";
import {HireFeedbackFeed} from "./hire-feedback.ts";
import { Diorama } from "./Diorama";
import Phaser from "phaser";
import { AlphaShift as Shift } from "./alpha.ts";
import { source } from "./core.ts";
import { PhaseCue } from "./phase-cue.ts";
import { SiegeTour } from "./siege-tour.ts";
import { UPGRADE_PADS,SERVICE_PAD_OFFSETS } from "./upgrades.ts";
import {AD_REWARD_COINS,platform,termsAccepted,acceptTerms,rewardAvailable,showReward,cancelReward,scheduleCloud,refreshCloud,eraseProgress} from "../vk-platform.ts";
import { StationSound } from "./sound.ts";
const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
export class GameScene extends Phaser.Scene {
  private shift = new Shift();
  private phaseCheckpoint?:PhaseCheckpoint;
  private readonly phaseCue=new PhaseCue();
  private readonly siegeTour=new SiegeTour();
  private readonly stationAudio=new StationSound();
  private metrics = metricsForPage();
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private diorama!: Diorama;
  private dest?: { x: number; y: number };
  private guidedRoute?:string;
  private lastNotice = -1;
  private lastUI = "";
  private halted = false;
  private introOpen=false;
  private hasShift=false;
  private bootFailed=false;
  private adSeq=0;
  private adState:"idle"|"checking"|"ready"|"retry"|"showing"="idle";
  private confirmation?:()=>void;
  private nextSave = 5;
  private finishedSaved = false;
  private noticeSince = 0;
  private stick!: FloatingStick;
  private actionSignature = "";
  private focusInfo?: InfoChoice;
  private focusUntil = 0;
  private infoSignature = "";
  private feedbackUntil = 0;
  private readonly hireFeedback=new HireFeedbackFeed();
  private audioActive(){return !this.introOpen&&!this.halted&&!this.shift.done&&!this.shift.lost&&!document.hidden&&!platform.hidden&&!platform.adBusy;}
  private playable(){return !this.introOpen&&!this.halted&&!this.siegeTour.active&&!this.shift.done&&!this.shift.lost&&!document.hidden&&!platform.hidden&&!platform.adBusy;}
  private beginSiegeTour(){
    const m=this.shift,cam=this.cameras.main;
    if(!m.battle||m.phase!==3||m.done||m.lost||this.siegeTour.active)return;
    const pad=m.pads.find(p=>p.site==="workshop"&&p.key==="sword")??{x:POINTS.workshop.x+UPGRADE_PADS.sword.dx,y:POINTS.workshop.y+UPGRADE_PADS.sword.dy};
    const mechanicPad=m.pads.find(p=>p.site==="workshop"&&(p.key==="mechanic"||p.key==="mechanic2"))??{x:POINTS.workshop.x+SERVICE_PAD_OFFSETS.workshop!.dx,y:POINTS.workshop.y+SERVICE_PAD_OFFSETS.workshop!.dy};
    const origin={x:cam.worldView.centerX||m.x,y:cam.worldView.centerY||m.y-28};
    this.siegeTour.start(origin,{x:m.x,y:m.y-28},{x:POINTS.train.x,y:POINTS.train.y-53},{x:pad.x,y:pad.y-22},{x:ARCHER_TOWER.x,y:ARCHER_TOWER.y-48},{x:mechanicPad.x,y:mechanicPad.y},matchMedia("(prefers-reduced-motion: reduce)").matches);
    cam.stopFollow();this.dest=undefined;this.stick.reset();this.input.keyboard?.resetKeys();m.resetUpgradeHold();
    this.focusInfo=undefined;this.feedbackUntil=0;$( "feedback").hidden=true;
    ($("plan") as HTMLDetailsElement).open=false;
    // Record the live phase boundary immediately; closing during the overview
    // resumes the real countdown on reload, without replaying a saved tour.
    persist(m,this.phaseCheckpoint);this.nextSave=m.age+5;
    this.phaseCue.reset(2);this.lastUI="";
  }
  private endSiegeTour(){
    this.siegeTour.cancel();delete $("app").dataset.siegeTour;delete $("app").dataset.siegeFocus;
    $("siegeTour").hidden=true;this.dest=undefined;this.stick.reset();this.input.keyboard?.resetKeys();
    this.resize();this.cameras.main.centerOn(this.shift.x,this.shift.y-28);this.lastUI="";
  }
  private paintSiegeTour(seconds:number){
    const frame=this.siegeTour.advance(seconds,this.halted||this.introOpen||document.hidden||platform.hidden);
    if(!frame){this.endSiegeTour();return;}
    const app=$("app"),panel=$("siegeTour");
    app.dataset.siegeTour=frame.kind;app.dataset.siegeFocus=String(frame.arrived&&frame.kind!=="return");
    panel.hidden=this.halted||this.introOpen||document.hidden||platform.hidden;
    const cam=this.cameras.main,{width:w,height:h}=this.scale;
    const normal=Math.max(w/(w<h?385:700),h/(w<h?450:460),.65);
    // Entire locomotive and tower remain legible even on narrow phones. The
    // same fit is recomputed after a resize without restarting the overview.
    const fit=Math.max(.55,Math.min(normal,w/300,h/230));
    const zoom=normal+(fit-normal)*frame.zoom;
    cam.setZoom(zoom);cam.centerOn(frame.center.x,frame.center.y);
  }
  private soundControls(){
    const button=$("soundToggle"),slider=$<HTMLInputElement>("soundVolume"),volume=Math.round(this.stationAudio.volume*100);
    button.dataset.muted=String(this.stationAudio.muted);
    const pending=this.stationAudio.needsUnlock;
    button.dataset.pending=String(pending);
    const label=this.stationAudio.muted?"Включить звук":pending?"Запустить звук":"Выключить звук";
    button.title=label;button.setAttribute("aria-label",label);button.setAttribute("aria-pressed",String(this.stationAudio.muted));
    $<HTMLInputElement>("menuVolume").value=String(volume);
    $("menuMute").textContent=this.stationAudio.muted?"Включить звук":"Выключить звук";
    slider.value=String(volume);$("soundVolumeValue").textContent=volume+"%";
  }
  private setEntry(intro:boolean){
    this.introOpen=intro;
    const app=$("app"),overlay=$("intro"),button=$("introStart");
    app.dataset.entry=intro?"intro":"game";
    overlay.hidden=!intro;
    for(const child of Array.from(app.children))if(child instanceof HTMLElement&&child!==overlay)child.inert=intro;
    this.dest=undefined;this.input.keyboard?.resetKeys();this.stick?.reset();
    if(intro){
      // The underlying world remains at its fresh age; no hidden timer,
      // queued interaction, new save or audio can start before the CTA.
      this.input.keyboard?.disableGlobalCapture();this.stationAudio.setActive(false);
      this.updateMenu();
      const art=$<HTMLImageElement>("introArt");
      if(!art.getAttribute("src")){
        const embedded=(globalThis as typeof globalThis&{__STATION_ART__?:Record<string,string>}).__STATION_ART__;
        art.src=embedded?.["intro-screen"]??import.meta.env.BASE_URL+"art/intro-screen.svg";
      }
      (termsAccepted()?button:$("acceptDocs")).focus({preventScroll:true});
    }else{
      button.blur();this.input.keyboard?.enableGlobalCapture();
    }
    this.lastUI="";
  }
  private updateMenu(){
    const cta=$<HTMLButtonElement>("introStart"),accepted=termsAccepted();
    cta.dataset.resume=String(this.hasShift);
    this.metrics.prepareEntry();
    if($("intro").querySelector<HTMLElement>("[data-analytics-consent]")?.hidden)cta.textContent=this.hasShift?"Продолжить":"Начать";
    $("newShift").hidden=!this.hasShift;$("requiredTerms").hidden=accepted;
    cta.disabled=!accepted;
    $("savedSummary").hidden=!this.hasShift;
    if(this.hasShift)$("savedSummary").textContent="Текущая смена: фаза "+this.shift.phase+", пассажиров: "+this.shift.served+".";
    $("cloudPanel").hidden=!(platform.verified&&accepted);$("syncButton").hidden=!(platform.verified&&accepted);
    $("recoverLocal").hidden=!accepted||!previousLocalText();$("importLegacy").hidden=!platform.verified||!accepted||!legacyLocalText();
  }
  private useStored(){
    const stored=readShiftSession();this.hasShift=!!stored;
    this.shift=stored?.shift??new Shift();this.phaseCheckpoint=stored?.checkpoint;
    this.hireFeedback.reset(this.shift);this.phaseCue.reset(this.shift.phase);this.stationAudio.reset(this.shift);
    this.finishedSaved=false;this.nextSave=this.shift.age+5;this.lastUI="";this.lastNotice=-1;
    this.actionSignature="";this.focusInfo=undefined;this.infoSignature="";this.feedbackUntil=0;
    this.diorama.actor.setPosition(this.shift.x,this.shift.y);this.cameras.main.centerOn(this.shift.x,this.shift.y);
    this.updateMenu();this.renderUI();
  }
  private backToMenu(){
    if(platform.hidden)return;this.closeReward();
    if(!this.introOpen){this.rememberPhaseEntry();persist(this.shift,this.phaseCheckpoint);scheduleCloud(true);}
    this.hasShift=!this.shift.done;
    if(this.siegeTour.active)this.endSiegeTour();
    this.halted=false;this.shift.resetUpgradeHold();this.stationAudio.setActive(false);
    this.setEntry(true);$("menuOptions").hidden=true;$("menuSettings").setAttribute("aria-expanded","false");
    $("confirmNew").hidden=true;this.confirmation=undefined;this.renderUI();this.renderInfo();
    if(platform.verified&&termsAccepted())void refreshCloud(()=>this.useStored());
  }
  private ask(title:string,detail:string,yes:string,callback:()=>void){
    $("confirmTitle").textContent=title;$("confirmDetail").textContent=detail;$("confirmYes").textContent=yes;
    $("confirmNew").hidden=false;this.confirmation=callback;$("confirmNo").focus();
  }
  private rewardInPause(){
    return platform.verified&&termsAccepted()&&this.halted&&!this.introOpen&&!this.shift.done&&!this.shift.lost;
  }
  private closeReward(){
    cancelReward();this.adSeq++;this.adState="idle";$("rewardBox").hidden=true;
  }
  private rewardMessage(state:typeof this.adState,message:string){
    this.adState=state;$("rewardStatus").textContent=message;
    const button=$<HTMLButtonElement>("rewardAd");
    button.disabled=state==="checking"||state==="showing";
    button.textContent=state==="ready"||state==="showing"
      ?"Посмотреть рекламу за "+AD_REWARD_COINS+" монет"
      :"Проверить рекламу за "+AD_REWARD_COINS+" монет";
  }
  private async offerReward(){
    if(!this.rewardInPause()){this.closeReward();return;}
    // The panel is independent of ad inventory. A declined/unsupported
    // request must never make controls disappear.
    $("rewardBox").hidden=false;
    if(platform.hidden||document.hidden){
      if(this.adState==="idle")this.rewardMessage("idle","Проверим доступность рекламы после возвращения в игру.");
      return;
    }
    if(this.adState==="checking"||this.adState==="showing")return;
    const seq=++this.adSeq;
    this.rewardMessage("checking","Проверяем, есть ли рекламный ролик…");
    const ready=await rewardAvailable();
    if(seq!==this.adSeq||!this.rewardInPause())return;
    if(ready==="ready")this.rewardMessage("ready","Ролик доступен. "+AD_REWARD_COINS+" монет за полный подтверждённый просмотр.");
    else if(ready==="empty")this.rewardMessage("retry","Сейчас VK не предоставил рекламу. Проверь ещё раз позже или продолжай игру.");
    else if(ready==="pending")this.rewardMessage("retry","Предыдущий показ ещё обрабатывается. Можно продолжить игру или повторить проверку позже.");
    else this.rewardMessage("retry","Не удалось проверить рекламу VK. Повтори проверку или продолжай игру.");
  }
  private startShift(trusted=false){
    if(!this.introOpen||!termsAccepted()||!$("confirmNew").hidden||platform.hidden||platform.adBusy||platform.applying)return;
    const resumed=this.hasShift;
    if(!this.hasShift&&this.shift.done){this.shift=new Shift();this.phaseCheckpoint=undefined;this.hireFeedback.reset(this.shift);this.phaseCue.reset(1);this.finishedSaved=false;this.nextSave=5;}
    this.hasShift=true;this.halted=false;
    // Keep Safari's transient activation: start/resume WebAudio directly
    // inside the CTA click, before persistence or rebuilding the UI.
    this.introOpen=false;
    // Clear previous-run effects before the trusted media primer, not after
    // it: cancelling that short primer would leave iOS audio pending.
    this.stationAudio.reset(this.shift);
    this.stationAudio.setActive(this.audioActive());
    if(trusted)this.stationAudio.unlock(true);
    this.setEntry(false);this.metrics.confirmEntry(trusted);this.metrics.begin(this.shift,resumed);
    // Mark the user's actual start immediately, even before the first normal
    // autosave, so reload never repeats the welcome for this active run.
    this.phaseCheckpoint=capturePhaseCheckpoint(this.shift,this.phaseCheckpoint)??this.phaseCheckpoint;
    persist(this.shift,this.phaseCheckpoint);
    this.renderUI();
  }
  /** This runs after a completed simulation tick or purchase. It sees the
   * actual new phase, including its real resources and initialized battle,
   * without serializing a cook/porter in the middle of a transaction. */
  private rememberPhaseEntry(){
    if(this.introOpen||this.shift.done||this.shift.lost)return;
    const prior=this.phaseCheckpoint,next=capturePhaseCheckpoint(this.shift,prior);
    if(next!==prior){
      this.phaseCheckpoint=next;
      persist(this.shift,next);
    }
  }
  private showInfo(choice: InfoChoice) {
    this.focusInfo = choice;
    this.focusUntil = this.shift.age + 6;
    this.renderInfo();
  }
  private renderInfo() {
    const m = this.shift,
      card = $("siteInfo"),
      step = nextStep(m);
    if ($("nextStep").textContent !== step.text)
      $("nextStep").textContent = step.text;
    $("nextStep").dataset.target = step.target;
    if (this.introOpen||this.halted||this.siegeTour.active || m.lost || m.done) {
      card.hidden = true;
      $("feedback").hidden = true;
      return;
    }
    if (m.age >= this.focusUntil) this.focusInfo = undefined;
    const chosen = this.focusInfo;
    if (!chosen) {
      card.hidden = true;
      this.infoSignature = "";
      return;
    }
    const info = infoFor(m, chosen),
      sig = JSON.stringify([chosen, info]);
    if (sig === this.infoSignature && !card.hidden) return;
    this.infoSignature = sig;
    card.hidden = false;
    card.dataset.site = "site" in chosen ? chosen.site : "";
    card.dataset.resource = "resource" in chosen ? chosen.resource : "";
    $("infoTitle").textContent = info.title;
    $("infoBody").textContent = info.body;
    $("infoEffect").textContent = info.effect;
    let list = $("infoRecipe");
    list.replaceChildren();
    if (info.rows?.length) {
      if (info.recipeTitle) {
        let label = document.createElement("small");
        label.textContent = info.recipeTitle;
        list.append(label);
      }
      for (const r of info.rows) {
        const item = document.createElement("span");
        item.className = "recipe-chip";
        item.dataset.icon = r.icon;
        item.dataset.complete = String(r.current >= r.needed);
        let i = document.createElement("i");
        i.className =
          "icon " +
          (r.icon === "wood"
            ? "logs"
            : r.icon === "scrap"
              ? "metal"
              : r.icon === "coin"
                ? "coin"
                : r.icon === "guest"
                  ? "guest"
                  : r.icon);
        item.append(
          i,
          document.createTextNode(
            (materialName[r.icon] ?? "") + " " + r.current + "/" + r.needed,
          ),
        );
        list.append(item);
      }
    }
  }

  constructor() {
    super("GameScene");
  }
  preload() {
    this.load.on("progress",(x:number)=>{const el=$<HTMLProgressElement>("bootProgress");el.value=Math.round(100*x);});
    this.load.on("loaderror",()=>{this.bootFailed=true;$("bootMessage").textContent="Не удалось загрузить игровую графику. Проверь соединение и попробуй снова.";$("bootRetry").hidden=false;});
    Diorama.preload(this);
  }
  create() {
    if(this.bootFailed){clearTimeout((window as typeof window&{stationBootTimer?:number}).stationBootTimer);return;}
    const resumed = readShiftSession();
    this.shift = resumed?.shift ?? this.shift;
    this.hireFeedback.reset(this.shift);
    this.phaseCheckpoint=resumed?.checkpoint;
    this.hasShift=!!resumed;this.introOpen=true;
    this.phaseCue.reset(this.shift.phase);
    this.stationAudio.reset(this.shift);this.stationAudio.setActive(this.audioActive());this.soundControls();
    const unlockSound=(event:Event)=>{
      if(!event.isTrusted||!this.audioActive())return;
      const target=event.target;
      // Explicit buttons manage their own click gesture. In particular,
      // soundToggle must see a suspended-but-unmuted context before retrying.
      if(target instanceof Element&&target.closest("#introStart,#soundToggle,#resume,#pause,#retryPhase,#again"))return;
      // Touch pointerdown alone is not a reliable WebKit activation.
      if(event.type==="pointerdown"&&(event as PointerEvent).pointerType!=="mouse")return;
      this.stationAudio.unlock();
    };
    const capturePassive={capture:true,passive:true};
    window.addEventListener("pointerdown",unlockSound,capturePassive);
    window.addEventListener("pointerup",unlockSound,capturePassive);
    window.addEventListener("touchend",unlockSound,capturePassive);
    window.addEventListener("click",unlockSound,capturePassive);
    window.addEventListener("keydown",unlockSound,{capture:true});
    $("soundToggle").onclick=(e)=>{
      if(this.stationAudio.muted){
        this.stationAudio.setMuted(false);
        if(e.isTrusted&&this.audioActive())this.stationAudio.unlock(true);
      }else if(this.stationAudio.needsUnlock){
        // A user who never heard audio can tap the icon to retry WebKit
        // authorization without accidentally muting the already-enabled setting.
        if(e.isTrusted&&this.audioActive())this.stationAudio.unlock(true);
      }else this.stationAudio.setMuted(true);
      this.soundControls();
    };
    $<HTMLInputElement>("soundVolume").oninput=(e)=>{
      this.stationAudio.setVolume(Number((e.target as HTMLInputElement).value)/100);
      if(e.isTrusted&&this.audioActive()&&!this.stationAudio.muted&&this.stationAudio.needsUnlock)this.stationAudio.unlock();
      this.soundControls();
    };
    this.nextSave = this.shift.age + 5;
    window.addEventListener("station:saved",()=>scheduleCloud());
    window.addEventListener("pagehide", () => {if(!this.introOpen){this.rememberPhaseEntry();persist(this.shift,this.phaseCheckpoint);}this.stationAudio.setActive(false);});
    const kb = this.input.keyboard;
    if (kb)
      this.keys = kb.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT") as typeof this.keys;
    // A focused native range is a DOM control, not a movement target.
    // Let the browser handle arrows, Home/End and PageUp/Down; Phaser's
    // global keyboard capture would otherwise prevent their default action.
    const volume=$<HTMLInputElement>("soundVolume");
    const nativeRangeKeys=new Set(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","End","PageUp","PageDown"]);
    const nativeRangeKey=(e:KeyboardEvent)=>{if(nativeRangeKeys.has(e.key))e.stopPropagation();};
    volume.addEventListener("keydown",nativeRangeKey);
    volume.addEventListener("keyup",nativeRangeKey);
    volume.addEventListener("focus",()=>{kb?.resetKeys();kb?.disableGlobalCapture();});
    volume.addEventListener("blur",()=>{kb?.resetKeys();kb?.enableGlobalCapture();});
    this.diorama = new Diorama(this);
    const ready = () => this.playable();
    $("skipSiegeTour").onclick=()=>{if(this.siegeTour.active&&!this.halted){this.endSiegeTour();this.renderUI();}};
    $("admitBadge").onclick = () => { if (ready()) this.showInfo({ site: "hall" }); };
    $("departWorld").onclick=()=>{
      if(!this.canDepartHere()||$("departWorld").hidden)return;
      this.dest=undefined;this.guidedRoute=undefined;this.stick.reset();
      this.shift.purchase("depart");this.renderUI();this.placeDepartureButton();
    };
    this.stick = new FloatingStick(
      this.game.canvas,
      $("stick"),
      (x, y, touch) => {
        const w=this.cameras.main.getWorldPoint(x,y),repairSite=this.diorama.repairRecipeSiteAt(w.x,w.y),
          pad=clickedPad(this.shift,w)??(repairSite?this.shift.pads.find(p=>p.site===repairSite&&(p.key==="rebuild"||p.key==="patch")):undefined),
          resource=pad?undefined:clickedResource(this.shift,w),
          id=resource?.resource??hitInfo(this.shift,w.x,w.y);
        if (pad) this.showInfo({ site: pad.site, action: pad.key });
        else if (id) this.showInfo({ site: id });
        else {
          this.focusInfo = undefined;
          this.renderInfo();
        }
        if (touch) return;
        this.guidedRoute=undefined;
        if(pad){this.dest={x:pad.x,y:pad.y};return;}
        // The actual clicked resource, including remote forests and piles,
        // wins over any coarse informational site classification.
        this.dest=resource?.destination??(id&&!source(id)?manualDestination(this.shift,id):undefined)??w;
      },
      ready,
      (touch) => {
        this.dest = undefined;
        $("app").dataset.input = touch ? "touch" : "mouse";
      },
    );
    document
      .querySelectorAll<HTMLElement>("[data-info-resource]")
      .forEach((el) => {
        const open = () => {
          if (ready()) {
            this.showInfo({
              resource: el.dataset.infoResource as ResourceInfo,
            });
          }
        };
        el.onclick = open;
        el.onkeydown = (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            open();
          }
        };
      });
    $("closeInfo").onclick = () => {
      this.focusInfo = undefined;
      this.infoSignature = "";
      this.renderInfo();
    };
    $("app").dataset.input = matchMedia("(pointer:coarse)").matches
      ? "touch"
      : "mouse";
    window.addEventListener("blur", () => {
      this.dest = undefined;
      this.input.keyboard?.resetKeys();
      this.shift.resetUpgradeHold();
      this.stick.reset();
    });
    $("introStart").onclick=(e)=>{e.stopPropagation();this.startShift(e.isTrusted);};
    $("intro").addEventListener("keydown",e=>{
      if(e.key==="Tab"){
        const items=[...$("intro").querySelectorAll<HTMLElement>("button,input,a[href]")].filter(el=>el.getClientRects().length&&!el.matches(":disabled"));
        const current=items.indexOf(document.activeElement as HTMLElement);
        if(items.length){e.preventDefault();items[(current+(e.shiftKey?-1:1)+items.length)%items.length].focus({preventScroll:true});}
      }
      e.stopPropagation(); // native Enter/Space button activation still works.
    });
    $("intro").addEventListener("keyup",e=>e.stopPropagation());
    $("acceptDocs").onchange=e=>{
      if(!e.isTrusted||!$<HTMLInputElement>("acceptDocs").checked)return;
      acceptTerms();this.updateMenu();if(platform.verified)void refreshCloud(()=>this.useStored());$("introStart").focus();
    };
    $("menuSettings").onclick=()=>{const opt=$("menuOptions");opt.hidden=!opt.hidden;$("menuSettings").setAttribute("aria-expanded",String(!opt.hidden));};
    $<HTMLInputElement>("menuVolume").oninput=e=>{this.stationAudio.setVolume(Number((e.target as HTMLInputElement).value)/100);this.soundControls();};
    $("menuMute").onclick=()=>{this.stationAudio.setMuted(!this.stationAudio.muted);this.soundControls();};
    $("localStart").onclick=e=>{if(!platform.applying&&e.isTrusted)this.startShift(true);};
    $("syncButton").onclick=()=>void refreshCloud(()=>this.useStored());
    const restoreCopy=(legacy:boolean)=>{const txt=legacy?legacyLocalText():previousLocalText();if(!txt||!restoreSession(txt))return;
      this.ask(legacy?"Импортировать смену из браузера?":"Вернуть предыдущую копию?",
        "Текущая локальная смена останется резервной копией. В VK выбранную смену можно будет синхронизировать.","Использовать эту смену",()=>{
        try{replaceLocalText(txt,true);this.useStored();if(platform.verified)void refreshCloud(()=>this.useStored());}
        catch{$("cloudStatus").textContent="Не удалось сохранить копию. Проверь свободное место.";}
      });
    };
    $("eraseProgress").onclick=()=>this.ask("Удалить мои сохранения?",platform.verified?"В VK будут очищены облачные сохранения этой игры и копии этого профиля на устройстве. Другие устройства выполнят очистку при следующей синхронизации. Отменить нельзя.":"С этого устройства будут удалены текущая смена и резервная копия. Отменить нельзя.","Удалить безвозвратно",()=>{
      void eraseProgress().then(()=>{this.useStored();if(platform.verified)void refreshCloud(()=>this.useStored());}).catch(()=>{
        $("cloudPanel").hidden=false;$("cloudStatus").textContent="Удаление не подтверждено. Локальные копии не удалены. Проверь соединение и повтори удаление.";
      });
    });
    $("recoverLocal").onclick=()=>restoreCopy(false);$("importLegacy").onclick=()=>restoreCopy(true);
    $("toMenu").onclick=()=>this.backToMenu();
    const resetShift=() => {
      volume.blur();
      this.metrics.finish(this.shift, "restart");
      try{replaceLocalText(null,true);}catch{return;}
      clearShift();this.hasShift=false;
      this.phaseCheckpoint=undefined;
      this.finishedSaved = false;
      this.nextSave = 5;
      this.shift = new Shift();
      this.hireFeedback.reset(this.shift);
      this.endSiegeTour();
      this.introOpen=true;this.stationAudio.setActive(false);
      this.phaseCue.reset(this.shift.phase);
      delete $("app").dataset.phaseCue;
      $("phaseBanner").hidden=true;
      $("app").style.removeProperty("--phase-cue-strength");
      this.dest = undefined;
      this.stick.reset();
      this.halted = false;
      this.stationAudio.reset(this.shift);
      this.lastUI = "";
      this.lastNotice = -1;
      this.focusInfo = undefined;
      this.infoSignature = "";
      this.focusUntil = 0;
      this.feedbackUntil = 0;
      $("feedback").hidden = true;
      this.setEntry(true);
      this.renderUI();
      this.renderInfo();
    };
    const askReset=()=>{if(!this.introOpen)this.backToMenu();this.ask("Заменить текущую смену новой?","Ты вернёшься в первую фазу. Отмена сохранит текущую смену.","Да, начать заново",resetShift);};
    $("again").onclick=askReset;$("newShift").onclick=askReset;
    $("confirmNo").onclick=()=>{this.confirmation=undefined;$("confirmNew").hidden=true;$("introStart").focus();};
    $("confirmYes").onclick=()=>{const action=this.confirmation;this.confirmation=undefined;$("confirmNew").hidden=true;action?.();};
    $("rewardAd").onclick=async e=>{
      if(!e.isTrusted||!this.rewardInPause()||platform.hidden||platform.adBusy||this.adState==="checking"||this.adState==="showing")return;
      if(this.adState!=="ready"){void this.offerReward();return;}
      const current=this.shift,seq=++this.adSeq;
      this.rewardMessage("showing","Открываем рекламу VK…");
      this.stationAudio.setActive(false);
      const success=await showReward();
      // Cancellation, moving to the main menu or an obsolete response
      // must not grant a reward or overwrite a later pause's UI.
      if(seq!==this.adSeq||current!==this.shift||!this.rewardInPause())return;
      if(success){
        current.coins+=AD_REWARD_COINS;persist(current,this.phaseCheckpoint);scheduleCloud(true);this.lastUI="";this.renderUI();
        this.rewardMessage("retry","Получено: "+AD_REWARD_COINS+" монет. При желании можно снова проверить рекламу.");
      }else this.rewardMessage("retry","Просмотр не подтверждён. Монеты не начислены. Повтори проверку или продолжай игру.");
    };
    $("retryPhase").onclick = (e) => {
      if(this.introOpen||!this.shift.lost)return;
      const session=repeatPhase(this.shift,this.phaseCheckpoint);
      if(!session){
        this.phaseCheckpoint=undefined;this.lastUI="";this.renderUI();return;
      }
      // observe() already ends the failed attempt; finish is idempotent and
      // covers a defeat restored from a save without relabeling it restart.
      this.metrics.finish(this.shift,this.shift.battle?.failed?"station_lost":"cold");
      volume.blur();
      this.shift=session.shift;
      this.hireFeedback.reset(this.shift);
      this.phaseCheckpoint=session.checkpoint;
      this.finishedSaved=false;
      this.nextSave=this.shift.age+5;
      this.halted=false;
      this.setEntry(false);
      this.phaseCue.reset(this.shift.phase);
      delete $("app").dataset.phaseCue;
      $("phaseBanner").hidden=true;
      $("app").style.removeProperty("--phase-cue-strength");
      this.stationAudio.reset(this.shift);
      this.stationAudio.setActive(this.audioActive());
      if(e.isTrusted)this.stationAudio.unlock(true);
      this.dest=undefined;
      this.input.keyboard?.resetKeys();
      this.stick.reset();
      this.lastUI="";this.actionSignature="";this.lastNotice=-1;
      this.focusInfo=undefined;this.infoSignature="";this.focusUntil=0;
      this.feedbackUntil=0;this.noticeSince=this.shift.age;
      $("feedback").hidden=true;$("toast").textContent="";
      this.diorama.actor.setPosition(this.shift.x,this.shift.y);
      this.cameras.main.centerOn(this.shift.x,this.shift.y);
      this.metrics.begin(this.shift,false,this.phaseCheckpoint?.kind);
      persist(this.shift,this.phaseCheckpoint);
      // Only an actual phase-entry checkpoint replays the opening briefing.
      // A legacy mid-phase recovery resumes its existing battle immediately.
      if(this.shift.phase===3&&this.phaseCheckpoint?.kind==="entry")this.beginSiegeTour();
      this.renderUI();this.renderInfo();
    };
    $("resume").onclick = (e) => {
      if(platform.hidden)return;this.closeReward();
      this.halted = false;
      this.stationAudio.setActive(this.audioActive());if(e.isTrusted)this.stationAudio.unlock(true);
      volume.blur();
      this.renderUI();
    };
    const toggle = (trusted=false) => {
      if (this.introOpen||this.shift.done || this.shift.lost||platform.hidden) return;
      this.halted = !this.halted;
      if(this.halted)void this.offerReward();else this.closeReward();
      this.stationAudio.setActive(this.audioActive());if(trusted&&this.audioActive())this.stationAudio.unlock(true);
      if(!this.halted)volume.blur();
      this.shift.resetUpgradeHold();
      this.dest = undefined;
      this.stick.reset();
      this.input.keyboard?.resetKeys();
      this.renderUI();
    };
    $("pause").hidden = false;
    $("pause").onclick = e=>toggle(e.isTrusted);
    window.addEventListener("keydown", (e: KeyboardEvent) => {
      if ((e.code === "KeyP" || e.code === "Escape") && !e.repeat) {
        e.preventDefault();
        toggle(e.isTrusted);
      }
    });
    window.addEventListener("station:view",()=>{
      // ViewRestore may arrive after pause, ad or text dialog. Never resume by
      // surprise: simulation and all audio resume only via a trusted Continue.
      if(platform.hidden){
        this.stationAudio.setActive(false);
        if(!this.introOpen){this.rememberPhaseEntry();persist(this.shift,this.phaseCheckpoint);scheduleCloud(true);}
        if(!this.introOpen&&!this.shift.done&&!this.shift.lost){
          const wasHalted=this.halted;this.halted=true;this.dest=undefined;this.stick.reset();this.shift.resetUpgradeHold();this.input.keyboard?.resetKeys();
          if(!wasHalted)void this.offerReward();
        }
      }else if(this.rewardInPause()&&this.adState==="idle")void this.offerReward();
      this.lastUI="";this.renderUI();
    });
    document.addEventListener("visibilitychange", () => {
      if(document.hidden)this.stationAudio.setActive(false);
      if (
        document.hidden &&
        !this.introOpen && !this.halted &&
        !this.shift.done &&
        !this.shift.lost
      )
        toggle();
      else if(!document.hidden&&this.rewardInPause()&&this.adState==="idle")void this.offerReward();
    });
    this.resize();
    this.scale.on("resize", () => this.resize());
    // The camera computes its final follow projection during pre-render.
    // Update the HTML plate after that exact transform, eliminating even a
    // one-frame drift during fast pan or rotation.
    this.cameras.main.on(Phaser.Cameras.Scene2D.Events.POST_RENDER,()=>{
      this.placeAdmissionBadge();this.placeDepartureButton();
    });
    this.setEntry(this.introOpen);
    $("boot").hidden=true;clearTimeout((window as typeof window&{stationBootTimer?:number}).stationBootTimer);
    if(platform.verified&&termsAccepted())void refreshCloud(()=>this.useStored());
    this.renderUI();
  }
  private resize() {
    const { width: w, height: h } = this.scale;
    // Match the avatar to the viewport; camera fills the entire screen and follows continuously.
    const reveal =
      w < h &&
      !this.shift.fixed &&
      Math.hypot(this.shift.x - SPAWN.x, this.shift.y - SPAWN.y) < 70;
    if(this.siegeTour.active){this.cameras.main.setBounds(0,0,WORLD.width,WORLD.height);return;}
    const z = Math.max(
      w / (w < h ? 385 : 700),
      h / (w < h ? (reveal ? 535 : 450) : 460),
    );
    const departure=this.departureFollowOffset();
    this.cameras.main
      .setBounds(0, 0, WORLD.width, WORLD.height)
      .setZoom(Math.max(0.65, z))
      .startFollow(this.diorama.actor, true, 0.1, 0.1, departure?.x??(reveal?-40:0), departure?.y??28);
  }
  private placeAdmissionBadge() {
    const el=$("admitBadge"),m=this.shift,cam=this.cameras.main,view=cam.worldView,z=cam.zoom,w=cam.width,h=cam.height;
    // No admission meter while the broken boiler is the distant objective.
    // It returns on approach or when repair is complete; heat stays in the HUD.
    if(m.phase===1&&!m.fixed&&Math.hypot(m.x-POINTS.hall.x,m.y-POINTS.hall.y)>74){el.hidden=true;return;}
    // Explain the transaction in words during the first real rescue step or
    // when approaching the repaired station; the normal meter stays compact.
    const lesson=m.phase===1&&m.fixed&&(
      Math.hypot(m.x-POINTS.hall.x,m.y-POINTS.hall.y)<155||
      (!m.tutorialDone&&m.served===0&&m.fuelled&&m.heat>=34)
    );
    if(el.dataset.lesson!==String(lesson))el.dataset.lesson=String(lesson);
    if($("admitLesson").hidden===lesson)$("admitLesson").hidden=!lesson;
    const highlight=String(lesson&&m.fixed&&m.served===0&&!m.tutorialDone);if(el.dataset.tutorialQueue!==highlight)el.dataset.tutorialQueue=highlight;
    // One stable world point above the perron. Never sidestep the
    // avatar/HUD and never clamp the plate to a different world location.
    const p=admissionBadgeRect(view,z,w,h,lesson);
    if(!view.width||!p.visible||this.introOpen||this.halted||this.siegeTour.active||m.done||m.lost||(m.battle?.departure??-1)>=0){el.hidden=true;return;}
    el.hidden=false;
    const transform=`translate(${p.x.toFixed(2)}px,${p.y.toFixed(2)}px)`;
    if(el.style.transform!==transform)el.style.transform=transform;
  }
  private canDepartHere(){
    const m=this.shift;
    return this.playable()&&!!m.battle?.embarkable&&m.actionsForPlayer().some(a=>a.key==="depart");
  }
  private departureFollowOffset(){
    if(!this.canDepartHere())return;
    // While departure is a valid local action, frame the locomotive and
    // the player together, including the south edge of its service area.
    // The actual button remains anchored to its unchanged world roof.
    const m=this.shift;
    return {x:m.x-POINTS.train.x,y:m.y-POINTS.train.y+88};
  }
  private placeDepartureButton(){
    const el=$("departWorld"),cam=this.cameras.main;
    const anchor=this.canDepartHere()?this.diorama.departureRoof():undefined;
    if(!anchor||!cam.worldView.width){el.hidden=true;return;}
    const p=departureButtonRect(anchor,cam.worldView,cam.zoom,cam.width,cam.height);
    if(!p.visible){el.hidden=true;return;}
    // During a camera pan the roof can briefly slide beneath the HUD.
    // Cull that frame rather than displace the world-anchored button.
    const field=$("field").getBoundingClientRect();
    const overlaps=(r:DOMRect)=>r.width>0&&r.height>0&&
      field.left+p.x<r.right&&field.left+p.x+p.w>r.left&&
      field.top+p.y<r.bottom&&field.top+p.y+p.h>r.top;
    if(Array.from(document.querySelectorAll<HTMLElement>(".mission,.meters")).some(h=>!h.hidden&&overlaps(h.getBoundingClientRect()))){el.hidden=true;return;}
    el.hidden=false;
    const transform=`translate(${p.x.toFixed(2)}px,${p.y.toFixed(2)}px)`;
    if(el.style.transform!==transform)el.style.transform=transform;
  }
  private placeThreatIndicators(){
    const m=this.shift,b=m.battle,box=$("enemyArrows");
    if(box.childElementCount===0){
      for(let i=0;i<8;i++){
        const el=document.createElement("span");el.className="enemy-arrow";el.dataset.sector=String(i);el.hidden=true;
        el.innerHTML='<svg viewBox="0 0 32 32"><path d="M3 10h13V3l13 13-13 13v-7H3Z" fill="currentColor" stroke="#632f31" stroke-width="2.4" stroke-linejoin="round"/><path d="M5 12h11V7l9 9H5Z" fill="#ffe1b0" opacity=".45"/></svg>';
        box.append(el);
      }
    }
    const elements=Array.from(box.children) as HTMLElement[];
    if(!b||b.between||this.siegeTour.active||this.halted||m.lost||m.done||b.departure>=0){for(const el of elements)el.hidden=true;return;}
    const cam=this.cameras.main,w=cam.width,h=cam.height;
    // The full top strip (meters, mission and route) and bottom controls
    // remain uncluttered at both mobile rotations and at desktop sizes.
    const mission=document.querySelector(".mission")?.getBoundingClientRect(),meters=document.querySelector(".meters")?.getBoundingClientRect();
    const half=36,left=half,right=w-half;
    const top=Math.min(h*.44,Math.max(mission?.bottom??74,meters?.bottom??74)+half+3);
    const context=$("context")?.getBoundingClientRect();
    const bottom=Math.max(h*.56,Math.min(h-82,(context?.height??0)>5?(context?.top??h)-half-3:h-82));
    const arrows=threatIndicators(b.damagingMonsters,cam.worldView,cam.zoom,w,h,{left,right,top,bottom});
    const active=new Set(arrows.map(a=>a.sector));
    for(let i=0;i<elements.length;i++)if(!active.has(i))elements[i].hidden=true;
    const badge=$("admitBadge"),blocked=badge.hidden?undefined:badge.getBoundingClientRect();
    const occupied:{x:number;y:number}[]=[];
    const ok=(x:number,y:number)=>x>=left&&x<=right&&y>=top&&y<=bottom
      && (!blocked||x+half<blocked.left||x-half>blocked.right||y+half<blocked.top||y-half>blocked.bottom)
      && !occupied.some(p=>Math.hypot(x-p.x,y-p.y)<62);
    for(const a of arrows){
      let x=a.x,y=a.y;
      if(!ok(x,y)){
        const alternatives:{x:number;y:number}[]=[];
        for(let d=44;d<=220;d+=22)for(const sign of [-1,1]){
          alternatives.push({x:a.x+sign*d,y:a.y},{x:a.x,y:a.y+sign*d});
        }
        const found=alternatives.find(p=>ok(p.x,p.y));
        if(found){x=found.x;y=found.y;}
        else {elements[a.sector].hidden=true;continue;}
      }
      occupied.push({x,y});
      const el=elements[a.sector];el.hidden=false;
      el.dataset.targetId=String(a.id);el.dataset.count=String(a.count);el.dataset.distance=String(Math.round(a.distance));
      el.style.color=a.distance<245?"#e85e4c":"#f08c50";
      el.style.transform=`translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-50%) rotate(${a.angle}rad)`;
    }
  }
  private renderUI() {
    let m = this.shift;
    let site = m.near();
    const purchaseSite=m.purchaseSite(), availableActions=m.actionsForPlayer();
    const admission = m.admission;
    const guide=tutorialGoal(m),route=guide??guidanceGoal(m);
    if($("taskDisplay").dataset.tutorial!==(guide?.stage??""))$("taskDisplay").dataset.tutorial=guide?.stage??"";
    this.placeAdmissionBadge();
    this.placeDepartureButton();
    this.placeThreatIndicators();
    $("taskDisplay").dataset.attacked=String(!!m.battle?.underAttack);
    let summary = [
      m.title,
      m.goal,
      guide?.stage,guide?.hint,guide?.rows.map(r=>r.current+"/"+r.needed),routeIdentity(route),route.hint,
      m.battleHUD,
      m.coins,
      m.served,
      m.queue,
      admission.current,
      m.bag.wood,
      m.bag.scrap,
      m.bag.coal,
      m.bottomless,
      m.sword,
      m.toolLevels.wood,
      m.toolLevels.coal,
      admission.reason,
      admission.slots,
      admission.waiting,
      m.stoveBuild.wood,
      m.stoveBuild.scrap,
      m.construction.map((c) => c.site+":"+c.key + ":" + c.progress),
      site?.id,
      m.fixed,
      m.crew.length,
      m.stock.coal,
      m.stock.wood,
      m.stock.scrap,
      m.battle?.archers.length,m.battle?.archerTower,
      m.battle?.forts && Object.entries(m.battle.forts).map(([id,f])=>id+":"+Math.ceil(f?.hp??0)+":"+f?.maxHp+":"+f?.guard),
      m.done,
      m.lost,
      this.halted,this.introOpen,this.siegeTour.active,
      purchaseSite?.id,
      availableActions.map((a)=>a.label),
    ].join("/");
    this.renderInfo();
    if (summary === this.lastUI) return;
    this.lastUI = summary;
    $("app").dataset.phase = String(m.phase);
    const task = taskDisplay(m);
    if ($("taskDisplay").innerHTML !== task) $("taskDisplay").innerHTML = task;
    $("axeLevel").hidden = m.toolLevels.wood === 0;
    $("axeLevel").textContent = "+" + m.toolLevels.wood;
    $("pickLevel").hidden = m.toolLevels.coal === 0;
    $("pickLevel").textContent = "+" + m.toolLevels.coal;
    const badge = $("admitBadge");
    badge.dataset.reason = admission.reason;
    $("admitHeat").textContent = admission.current + "/" + admission.minimum;
    $("admitSlots").textContent = admission.waiting + "/1";
    $("admitCost").textContent="−"+admission.cost;
    $("admitReward").textContent="+"+B.passengerPay;
    const why = {
      repair: "Сначала почини печь.", fuel: "Принеси уголь в исправную печь.",
      cold: "Недостаточно тепла.", empty: "Пока никто не подошёл.", ready: "Приём открыт."
    }[admission.reason];
    badge.title = `Вокзал. ${why} Тепло: ${admission.current} из необходимых ${admission.minimum}. Расход тепла за человека: ${admission.cost}. Награда: ${B.passengerPay} монет. Ожидают на перроне: ${admission.waiting}; для приёма нужен один человек. Можно принять при текущем тепле: ${admission.slots}.`;
    badge.setAttribute("aria-label", badge.title);
    $("warmth").textContent = admission.current + "%";
    $("heatTrack").firstElementChild?.setAttribute(
      "style",
      "width:" + m.heat + "%",
    );
    $("tokens").textContent = m.coins>=1e6?new Intl.NumberFormat("ru",{notation:"compact",maximumFractionDigits:1}).format(m.coins):String(m.coins);
    $("tokens").title=String(m.coins);
    $("tokens").parentElement?.setAttribute("aria-label","Монеты: "+m.coins);
    $("siegeArms").hidden=m.phase!==3;
    $("swordCount").textContent=String(m.sword);
    $("bowCount").textContent=String(m.battle?.archers.length??0);
    $("bagInfinity").hidden=!m.bottomless;
    for (let k of ["wood", "scrap", "coal"] as const)$(k).textContent=compactHudQuantity(m.bag[k]);
    $("guestCount").lastElementChild!.textContent = String(m.served);
    const stock=$("stock");stock.hidden=m.phase<2;$("bagLabel").hidden=m.phase<2;
    for(const [k,id,name] of [["wood","stockWood","Доски"],["scrap","stockScrap","Металл"],["coal","stockCoal","Уголь"]] as const){
      const el=$(id);el.textContent=compactHudQuantity(m.stock[k]);el.parentElement!.title=name+" на складе: "+m.stock[k];
    }
    stock.setAttribute("aria-label","Склад: доски "+m.stock.wood+", металл "+m.stock.scrap+", уголь "+m.stock.coal);
    stock.title=stock.getAttribute("aria-label")!;
    $("app").dataset.active = Number(
      m.age > 5 || m.bag.wood + m.bag.coal + m.bag.scrap > 0 || m.served > 0,
    ).toString();
    $("warmth").parentElement!.dataset.ignited = String(m.fixed && m.fuelled);
    $("warmth").parentElement!.title =
      m.fixed && m.fuelled
        ? "Запас тепла для приёма пассажиров"
        : "Запас тепла; печь пока не горит";
    for (let k of ["wood", "scrap", "coal"] as const) {
      const chip = $(k).parentElement!;
      chip.dataset.full = String(m.bag[k] >= m.capacityFor(k));
      chip.title =
        k === "wood"
          ? "Доски: " + m.bag[k] + "/" + (m.bottomless?"∞":m.capacityFor(k))
          : k === "coal"
            ? "Уголь: " + m.bag[k] + "/" + (m.bottomless?"∞":m.capacityFor(k))
            : "Металл: " + m.bag[k] + "/" + (m.bottomless?"∞":m.capacityFor(k));
    }

    $("route").textContent = "";
    $("route").title = "Маршрут: "+route.title+" · "+route.hint;
    $("route").setAttribute("aria-label", $("route").title);
    ($("route") as HTMLButtonElement).disabled =
      this.halted || this.siegeTour.active || m.done || m.lost;
    $("route").onclick = () => {
      if (!this.playable()) return;
      this.focusInfo = undefined;
      this.renderInfo();
      const goal=guidanceGoal(this.shift);
      this.guidedRoute=routeIdentity(goal);this.dest={...goal.destination};
    };
    let nav = $("stops");
    let listed = m
      .visible()
      .map((s) => s.id)
      .join();
    if (nav.dataset.list !== listed) {
      nav.dataset.list = listed;
      nav.replaceChildren();
      for (let place of m.visible()) {
        let b = document.createElement("button");
        b.dataset.place = place.id;
        b.textContent = place.name;
        b.onclick = () => {
          if (!this.playable()) return;
          this.focusInfo = undefined;
          this.renderInfo();
          this.guidedRoute=undefined;this.dest=manualDestination(this.shift,place.id);
          ($("plan") as HTMLDetailsElement).open = false;
        };
        nav.append(b);
      }
    }
    $("goal").textContent = m.goal;
    $("chapter").textContent = "Фаза " + m.phase + " · " + (["Спасение","Развитие","Оборона"][m.phase-1]??"");
    $("chapter").title = m.title;
    $("readout").textContent =
      "Тепло " +
      Math.ceil(m.heat) +
      "% · Жетоны " +
      m.coins +
      "\nУголь " +
      m.bag.coal +
      " · Доски " +
      m.bag.wood +
      " · Металл " +
      m.bag.scrap +
      (m.phase > 1
        ? " · Склад: " + m.stock.wood + " дос. / " + m.stock.scrap + " мет."
        : "");
    $("dispatch").hidden = !m.battle||this.siegeTour.active;
    const battle=m.battle;
    const shownWave=battle?(battle.departure>=0?Math.max(1,battle.wave):battle.between?battle.wave+1:Math.max(1,battle.wave)):0;
    $("waveNumber").textContent=battle?"Волна "+shownWave:"";
    $("waveClock").textContent=battle
      ? battle.departure>=0?"Отъезд":battle.between?"через "+Math.max(0,Math.ceil(battle.rest))+"с":"Атака!"
      : "";
    $("dispatch").title = m.battleHUD;
    $("dispatch").setAttribute("aria-label",m.battleHUD);
    $("hint").textContent = site
      ? site.name +
        " · " +
        (source(site.id)
          ? "заготовка"
          : site.id === "hall"
            ? "очередь: " + m.queue
            : site.id === "stove" && !m.fixed
              ? "ремонт: 2 доски, 1 металл"
              : "дежурная точка")
      : "";
    let actions = $("actions");
    const choices = !this.playable() ? [] : availableActions.filter(a=>a.key!=="depart");
    const display = choices.map((a) => {
      const c = purchaseSite ? m.orderAt(purchaseSite.id, a.key) : undefined;
      return {
        ...a,
        text: c ? c.label + " " + c.progress + "/" + c.total : a.label,
        pending: !!c,
      };
    });
    const sig = JSON.stringify(display);
    // Keep the DOM buttons (and mobile finger target) stable while thermal counters update.
    if (sig !== this.actionSignature) {
      const scroll = actions.scrollLeft;
      this.actionSignature = sig;
      for(const existing of Array.from(actions.querySelectorAll("button")))
        if(!display.some(a=>a.key===existing.dataset.action))existing.remove();
      for (const a of display) {
        let b = actions.querySelector<HTMLButtonElement>(`button[data-action="${a.key}"]`);
        if(!b){b=document.createElement("button");actions.append(b);}
        b.dataset.action = a.key;
        b.dataset.pending = String(a.pending);
        b.innerHTML = actionDisplay(m, a.key, a.text, a.label);
        b.setAttribute("aria-label", a.text);
        b.title = a.text;
        b.onclick = () => {
          if (!this.playable()) return;
          const previousPhase=this.shift.phase;
          this.shift.purchase(a.key);
          this.rememberPhaseEntry();
          if(previousPhase<3&&this.shift.phase===3)this.beginSiegeTour();
          this.renderUI();
        };
      }
      actions.scrollLeft = scroll;
    }
    $("siegeTour").hidden=!this.siegeTour.active||this.halted||this.introOpen||document.hidden||platform.hidden;
    $("modal").hidden = this.introOpen||!m.done && !m.lost && !this.halted;
    if (!$("modal").hidden) {
      $("modal").querySelector("h2")!.textContent = this.halted
        ? "Пауза"
        : m.outcome;
      $("modal").querySelector("p")!.textContent = this.halted
        ? "Смена остановлена."
        : m.ending;
      $("resume").hidden = !this.halted;
      const retry=!!(m.lost&&!this.halted&&this.phaseCheckpoint?.phase===m.phase&&this.phaseCheckpoint.runId===m.runId);
      $("retryPhase").hidden=!retry;
      $("retryHint").hidden=!retry;
      if(retry){
        const fallback=this.phaseCheckpoint?.kind==="legacy";
        $("retryPhase").textContent=fallback?"Повторить с сохранения":"Повторить фазу";
        $("retryHint").textContent=fallback
          ?"Начало фазы не сохранено. Возврат к первой загруженной точке этой фазы."
          :"Вернёшься к началу текущей фазы с теми же ресурсами и улучшениями, что были при входе.";
      }
    }
  }
  update(_t: number, ms: number) {
    if(this.bootFailed)return;
    const m = this.shift;
    let dx = 0,
      dy = 0;
    if (this.playable()) {
      const previousPhase=m.phase;
      const frameBuilt=m.trainFrameBuilt,firstFramePaid=(m.orderAt("train","repair")?.progress??0)>0;
      let k = this.keys;
      if (k) {
        dx = +(k.D.isDown || k.RIGHT.isDown) - +(k.A.isDown || k.LEFT.isDown);
        dy = +(k.S.isDown || k.DOWN.isDown) - +(k.W.isDown || k.UP.isDown);
      }
      if (dx || dy) {
        this.dest = undefined;
        this.stick.reset();
        this.focusInfo = undefined;
        $("app").dataset.input = "mouse";
      } else if (Math.hypot(this.stick.vector.x, this.stick.vector.y) > 0.03) {
        dx = this.stick.vector.x;
        dy = this.stick.vector.y;
        this.dest = undefined;
        this.focusInfo = undefined;
      }
      if(dx||dy){this.dest=undefined;this.guidedRoute=undefined;}
      else if(this.dest&&this.guidedRoute){
        // Re-aim another real node only within the same instruction. If the
        // goal has switched (e.g. ore acquired → stove), stop old circles;
        // the next guide stays optional and cannot unexpectedly spend money.
        this.dest=advanceGuidedDestination(m,this.guidedRoute);
        if(!this.dest)this.guidedRoute=undefined;
      }
      if(!this.dest)this.guidedRoute=undefined;
      else if(!(dx||dy)){
        dx = this.dest.x - m.x;
        dy = this.dest.y - m.y;
        if (Math.hypot(dx, dy) < 5) {
          dx = dy = 0;
          this.dest = undefined;this.guidedRoute=undefined;
        } else {
          const d = Math.hypot(dx, dy),
            step = B.speed * Math.min(0.08, ms / 1000);
          const scale = Math.min(1, d / Math.max(0.001, step));
          dx = (dx / d) * scale;
          dy = (dy / d) * scale;
        }
      }
      m.tick(ms / 1000, dx, dy);
      if(this.dest&&this.guidedRoute){this.dest=advanceGuidedDestination(m,this.guidedRoute);if(!this.dest)this.guidedRoute=undefined;}
      // Capture the completed phase entry before pausing simulation for its camera overview.
      this.rememberPhaseEntry();
      if(previousPhase===2&&m.phase===2&&((!frameBuilt&&m.trainFrameBuilt)||(!firstFramePaid&&(m.orderAt("train","repair")?.progress??0)>0))){
        // Persist both new milestones immediately (not five seconds later).
        persist(m,this.phaseCheckpoint);this.nextSave=m.age+5;
      }
      if(previousPhase<3&&m.phase===3){this.beginSiegeTour();dx=dy=0;}
    }
    const cam = this.cameras.main;
    const portrait = this.scale.width < this.scale.height;
    if (this.siegeTour.active&&!this.introOpen)this.paintSiegeTour(ms/1000);
    else {
      const reveal = portrait&&!m.fixed && Math.hypot(m.x - SPAWN.x, m.y - SPAWN.y) < 70;
      if(portrait){
        const desired = Math.max(
          this.scale.width / 385,
          this.scale.height / (reveal ? 535 : 450),
        );
        if (Math.abs(cam.zoom - desired) > 0.003)
          cam.setZoom(Phaser.Math.Linear(cam.zoom, desired, 0.1));
      }
      const departure=this.departureFollowOffset();
      cam.setFollowOffset(
        Phaser.Math.Linear(cam.followOffset.x, departure?.x??(reveal?-40:0), 0.12),
        Phaser.Math.Linear(cam.followOffset.y, departure?.y??28, 0.12),
      );
    }
    this.stationAudio.observe(m,this.audioActive());
    if($("soundToggle").dataset.pending!==String(this.stationAudio.needsUnlock))this.soundControls();
    if(!this.introOpen)this.metrics.observe(m);
    if (!this.introOpen&&m.age >= this.nextSave) {
      persist(m,this.phaseCheckpoint);
      this.nextSave = m.age + 5;
    }
    if (!this.introOpen&&(m.done || m.lost) && !this.finishedSaved) {
      persist(m,this.phaseCheckpoint);
      this.finishedSaved = true;
    }
    const cue=this.siegeTour.active?{elapsed:0,strength:0,reveal:1}:this.phaseCue.update(m.phase,m.age,this.introOpen||this.halted||m.done||m.lost);
    const app=$("app");
    if(cue.kind){if(app.dataset.phaseCue!==cue.kind)app.dataset.phaseCue=cue.kind;}
    else if(app.dataset.phaseCue)delete app.dataset.phaseCue;
    const banner=$("phaseBanner");
    const bannerHidden=cue.kind!=="development";
    if(banner.hidden!==bannerHidden)banner.hidden=bannerHidden;
    const strength=cue.strength.toFixed(2);
    if(app.style.getPropertyValue("--phase-cue-strength")!==strength)app.style.setProperty("--phase-cue-strength",strength);
    this.diorama.render(
      m,
      !!(dx || dy),
      !this.siegeTour.active&&(this.introOpen||this.halted || m.done || m.lost),
      this.dest,cue,
    );
    const hire=this.hireFeedback.observe(m);
    this.diorama.renderHireMarkers(this.hireFeedback.markers,m.age);
    if (m.noticeId !== this.lastNotice) {
      this.lastNotice = m.noticeId;
      this.noticeSince = m.age;
      const feedback = feedbackFor(m.notice);
      if (feedback&&!this.hireFeedback.active(m.age)) {
        const box = $("feedback");
        delete box.dataset.hire;box.style.removeProperty("top");
        box.replaceChildren();
        box.setAttribute("aria-label", feedback);
        box.title = feedback;
        let icon = "check",
          value = "";
        if (feedback.includes("+6 монет")) {
          icon = "coin";
          value = "+6";
        } else if (feedback.startsWith("Тепло +")) {
          icon = "fire";
          value = feedback.split(" ")[1]??"";
        } else if (feedback.startsWith("Топоры")) {
          icon = "axe";
          value = "+1";
        } else if (feedback.startsWith("Кирки")) {
          icon = "pick";
          value = "+1";
        } else if (feedback.includes("Материал принят")) {
          icon = "repair";
          value = feedback.split("·")[1]?.trim() ?? "";
        }
        let i = document.createElement("i");
        i.className = "icon " + icon;
        box.append(i);
        if (value) box.append(document.createTextNode(value));
        box.hidden = false;
        this.feedbackUntil = m.age + 1.8;
      }
      $("toast").textContent = "";
    }
    if(hire){
      const box=$("feedback"),icon=document.createElement("i");
      icon.className="icon "+hire.icon;icon.setAttribute("aria-hidden","true");
      box.dataset.hire=hire.kind;box.replaceChildren(icon,document.createTextNode(hire.text));
      box.title=hire.text;box.setAttribute("aria-label",hire.text);box.hidden=false;
      this.feedbackUntil=this.hireFeedback.until;
    }
    if (m.age - this.noticeSince > 2.4) $("toast").textContent = "";
    const feedback=$("feedback");
    if (m.age >= this.feedbackUntil) feedback.hidden = true;
    if(!feedback.hidden&&feedback.dataset.hire){
      const meters=document.querySelector(".meters")!.getBoundingClientRect();
      feedback.style.top=Math.ceil(meters.bottom+6)+"px";
    }
    this.renderUI();
  }
}
