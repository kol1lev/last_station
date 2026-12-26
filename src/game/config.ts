import Phaser from "phaser";
import { GameScene } from "./GameScene";
function renderer(){
  if(matchMedia("(pointer: coarse)").matches)return Phaser.CANVAS;
  try{
    const probe=document.createElement("canvas"),opts={failIfMajorPerformanceCaveat:true};
    const context=(probe.getContext("webgl2",opts)||probe.getContext("webgl",opts)) as WebGLRenderingContext|WebGL2RenderingContext|null;
    if(!context)return Phaser.CANVAS;
    const extension=context.getExtension("WEBGL_debug_renderer_info");
    const name=extension?String(context.getParameter(extension.UNMASKED_RENDERER_WEBGL)):"";
    const software=/swiftshader|llvmpipe|software|basic render/i.test(name);
    context.getExtension("WEBGL_lose_context")?.loseContext();
    return software?Phaser.CANVAS:Phaser.AUTO;
  }catch{return Phaser.CANVAS;}
}
export function createGame(parent: string) {
  return new Phaser.Game({
    // Desktop GPUs batch the visible sprites via WebGL; Phaser falls back to
    // Canvas if WebGL is unavailable. Touch-first devices retain proven Canvas.
    type: renderer(),
    parent,
    width: 960,
    height: 540,
    backgroundColor: "#a1c8d0",
    scene: [GameScene],
    audio: { noAudio: true },
    scale: { mode: Phaser.Scale.RESIZE, autoCenter: Phaser.Scale.CENTER_BOTH },
    fps: { target: 60 },
  });
}
