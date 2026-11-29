/**
 * Street enemies (02-game-design §3, §5.10). For the vertical slice every type
 * shares one brawler brain: walk up, line up on Y, telegraph, swing, back off.
 * Type differences come from the stats table; special behaviours (flanking,
 * shields, pickpocketing, bosses) layer on later.
 */

import type { EnemyType } from '../data/schema/ActConfig';
import type { MoveDef } from '../systems/CombatSystem';
import { inStrikeRange } from '../systems/CombatSystem';
import { Actor, KNOCKDOWN_TICKS } from './Actor';

export interface EnemyStats {
  hp: number;
  damage: number;
  /** px per tick along X. */
  speed: number;
  /** Pause between swings, ticks (1.0 s for street thugs). */
  cooldown: number;
  /** Telegraph before the swing lands, ticks. */
  windup: number;
  reach: number;
  /** Money drop range in rubles; Act 0 and police drop nothing. */
  drop: [number, number];
  /** Self-defence against this type costs no karma (02 §6.4). */
  aggressor: boolean;
}

/** Speeds: low 0.6, medium 0.9, high 1.3 px/tick. */
export const ENEMY_STATS: Record<Exclude<EnemyType, 'DYNAMIC_BY_HEAT'>, EnemyStats> = {
  DRUNK: { hp: 30, damage: 6, speed: 0.6, cooldown: 70, windup: 22, reach: 20, drop: [500, 1500], aggressor: true },
  GOPNIK: { hp: 35, damage: 8, speed: 0.9, cooldown: 60, windup: 16, reach: 20, drop: [1000, 2000], aggressor: true },
  PICKPOCKET: { hp: 20, damage: 0, speed: 1.3, cooldown: 60, windup: 10, reach: 14, drop: [1000, 3000], aggressor: true },
  COLLECTOR: { hp: 55, damage: 12, speed: 0.9, cooldown: 55, windup: 16, reach: 22, drop: [2000, 4000], aggressor: true },
  POLICE: { hp: 65, damage: 14, speed: 1.3, cooldown: 50, windup: 14, reach: 24, drop: [0, 0], aggressor: false },
};

/** `DYNAMIC_BY_HEAT` spawns police when wanted, a street thug otherwise (04 §4, 02 §4.2). */
export function resolveSpawnType(type: EnemyType, heat: number): Exclude<EnemyType, 'DYNAMIC_BY_HEAT'> {
  if (type !== 'DYNAMIC_BY_HEAT') return type;
  return heat >= 1 ? 'POLICE' : 'GOPNIK';
}

export interface EnemyTarget {
  x: number;
  y: number;
  z: number;
  readonly vulnerable: boolean;
}

export interface EnemyHooks {
  /** The swing connected with the target. */
  hitTarget(enemy: Enemy, move: MoveDef): void;
}

let nextId = 1;

export class Enemy extends Actor {
  readonly id = nextId++;
  private cooldown: number;
  readonly move: MoveDef;

  constructor(
    readonly type: Exclude<EnemyType, 'DYNAMIC_BY_HEAT'>,
    x: number,
    y: number,
    readonly stats: EnemyStats = ENEMY_STATS[type],
  ) {
    super(x, y, stats.hp);
    this.cooldown = Math.floor(stats.cooldown / 2);
    this.move = {
      name: `${type.toLowerCase()}_swing`,
      damage: stats.damage,
      range: stats.reach,
      duration: 12,
      activeTick: 0,
      knockback: 6,
      knockdown: false,
      stun: 14,
      aoe: false,
      hitstop: 0,
      shake: 2,
    };
  }

  /** Down and not getting up again. */
  get defeated(): boolean {
    return !this.alive && this.phase === 'dead';
  }

  update(target: EnemyTarget, hooks: EnemyHooks): void {
    this.beginTick();
    if (this.cooldown > 0) this.cooldown--;

    switch (this.phase) {
      case 'dead':
        break;
      case 'down':
        if (this.grounded && this.phaseTicks >= KNOCKDOWN_TICKS) {
          if (!this.alive) this.setPhase('dead');
          else {
            this.setPhase('recover');
            this.invuln = 20;
          }
        }
        break;
      case 'hurt':
        if (this.phaseTicks >= 0) this.setPhase('idle');
        break;
      case 'windup':
        this.facing = target.x >= this.x ? 1 : -1;
        if (this.phaseTicks >= this.stats.windup) {
          if (target.vulnerable && inStrikeRange(this, target, this.stats.reach)) hooks.hitTarget(this, this.move);
          this.cooldown = this.stats.cooldown;
          this.setPhase('recover');
        }
        break;
      case 'recover':
        if (this.phaseTicks >= 18) this.setPhase('idle');
        break;
      default:
        this.approach(target);
    }
    this.physics();
  }

  private approach(target: EnemyTarget): void {
    const dx = target.x - this.x;
    const dy = target.y - this.y;
    this.facing = dx >= 0 ? 1 : -1;
    const wantGap = this.stats.reach - 4;
    const lined = Math.abs(dy) <= 4;
    const close = Math.abs(dx) <= this.stats.reach;

    if (close && Math.abs(dy) <= 10 && this.cooldown <= 0) {
      this.setPhase('windup');
      return;
    }
    let mx = 0;
    if (Math.abs(dx) > wantGap) mx = Math.sign(dx);
    else if (Math.abs(dx) < wantGap - 8) mx = -Math.sign(dx) * 0.5;
    const my = lined ? 0 : Math.sign(dy);
    this.x += mx * this.stats.speed;
    this.y += my * this.stats.speed * 0.7;
    const phase = mx !== 0 || my !== 0 ? 'walk' : 'idle';
    if (this.phase !== phase) this.setPhase(phase);
  }
}
