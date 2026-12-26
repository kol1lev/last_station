import Phaser from "phaser";
import { GameScene } from "./GameScene";
export function createGame(parent: string) {
  return new Phaser.Game({
    type: Phaser.CANVAS,
    parent,
    width: 960,
    height: 540,
    backgroundColor: "#c8dbd6",
    scene: [GameScene],
    audio: { noAudio: true },
    scale: { mode: Phaser.Scale.RESIZE, autoCenter: Phaser.Scale.CENTER_BOTH },
    fps: { target: 60 },
  });
}
