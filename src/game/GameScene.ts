import Phaser from 'phaser';import {Shift,source,type Place} from './model';
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
export class GameScene extends Phaser.Scene {
 private shift=new Shift();private keys!:Record<string,Phaser.Input.Keyboard.Key>;private actor!:Phaser.GameObjects.Arc;private dest?:{x:number;y:number};private lastNotice=-1;private lastUI='';private markers=new Map<Place,Phaser.GameObjects.Container>();private halted=false;
 constructor(){super('GameScene')}
 create(){const kb=this.input.keyboard;if(kb)this.keys=kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as typeof this.keys;
 this.add.rectangle(480,270,960,540,0xb7d0ce);for(let i=0;i<40;i++)this.add.rectangle(i*27,78,10,26,0x889393);for(let y of [68,87])this.add.rectangle(480,y,960,4,0x4b6068);
 this.actor=this.add.circle(0,0,11,0xd7622c).setStrokeStyle(3,0x203943).setDepth(600);
 this.input.on('pointerdown',(p:Phaser.Input.Pointer)=>{if(!this.halted&&!this.shift.done&&!this.shift.lost){let w=this.cameras.main.getWorldPoint(p.x,p.y);const node=this.shift.visible().find(s=>Math.abs(s.x-w.x)<45&&w.y>s.y-67&&w.y<s.y+15);this.dest=node?{x:node.x,y:node.y}:w}});
 $('again').onclick=()=>{this.shift=new Shift();this.dest=undefined;this.halted=false;this.lastUI='';this.lastNotice=-1;this.renderUI()};
 $('resume').onclick=()=>{this.halted=false;this.renderUI()};
 $('pause').hidden=true;this.resize();this.scale.on('resize',()=>this.resize());this.renderUI()}
 private resize(){const {width:w,height:h}=this.scale;const z=Math.min(w/(w<550?490:730),h/450);this.cameras.main.setBounds(0,0,960,540).setZoom(Math.max(.18,z)).startFollow(this.actor,true,.14,.14)}
 private renderUI(){let m=this.shift;let site=m.near();let summary=[m.title,m.goal,m.coins,m.served,m.queue,Math.ceil(m.heat),m.bag.wood,m.bag.scrap,m.bag.coal,site?.id,m.fixed,m.done,m.lost,this.halted,m.actions(site?.id).map(a=>a.label)].join('/');if(summary===this.lastUI)return;this.lastUI=summary;let nav=$('stops');let listed=m.visible().map(s=>s.id).join();if(nav.dataset.list!==listed){nav.dataset.list=listed;nav.replaceChildren();for(let place of m.visible()){let b=document.createElement('button');b.dataset.place=place.id;b.textContent=place.name;b.onclick=()=>{if(this.halted||this.shift.lost||this.shift.done)return;this.dest={x:place.x,y:place.y};($('plan') as HTMLDetailsElement).open=false};nav.append(b)}}
 $('goal').textContent=m.goal;$('chapter').textContent=m.title;$('readout').textContent='Тепло '+Math.ceil(m.heat)+'% · Жетоны '+m.coins+'\nУголь '+m.bag.coal+' · Доски '+m.bag.wood+' · Металл '+m.bag.scrap;
 $('hint').textContent=site?site.name+' · '+(source(site.id)?'заготовка':site.id==='hall'?'очередь: '+m.queue:site.id==='stove'&&!m.fixed?'ремонт: 2 доски, 1 металл':'дежурная точка'):'Коснись объекта или подойди к нему';
 let actions=$('actions');actions.replaceChildren();for(let a of m.actions(site?.id)){let b=document.createElement('button');b.textContent=a.label;b.onclick=()=>{m.purchase(a.key);this.renderUI()};actions.append(b)}
 $('modal').hidden=!m.done&&!m.lost&&!this.halted;if(!$('modal').hidden){$('modal').querySelector('h2')!.textContent=this.halted?'Пауза':m.outcome;$('modal').querySelector('p')!.textContent=this.halted?'Смена остановлена.':m.ending;$('resume').hidden=!this.halted}}
 update(_t:number,ms:number){const m=this.shift;let dx=0,dy=0;if(!this.halted&&!m.lost&&!m.done){let k=this.keys;if(k){dx=+(k.D.isDown||k.RIGHT.isDown)-+(k.A.isDown||k.LEFT.isDown);dy=+(k.S.isDown||k.DOWN.isDown)-+(k.W.isDown||k.UP.isDown)}if(dx||dy)this.dest=undefined;else if(this.dest){dx=this.dest.x-m.x;dy=this.dest.y-m.y;if(Math.hypot(dx,dy)<5){dx=dy=0;this.dest=undefined}}m.tick(ms/1000,dx,dy)}
 for(let s of m.visible()){if(this.markers.has(s.id))continue;let r=this.add.rectangle(0,-14,source(s.id)?52:72,source(s.id)?30:52,source(s.id)?0x5e8585:0x395464).setStrokeStyle(2,0x3c555c);let label=this.add.text(0,12,s.name,{fontFamily:'sans-serif',fontSize:'13px',backgroundColor:'#273e49',padding:{x:4,y:2}}).setOrigin(.5,0);this.markers.set(s.id,this.add.container(s.x,s.y,[r,label]))}for(let [id,node] of this.markers)node.visible=m.visible().some(s=>s.id===id);
 this.actor.setPosition(m.x,m.y);if(m.noticeId!==this.lastNotice){this.lastNotice=m.noticeId;$('toast').textContent=m.notice}this.renderUI()}
}
