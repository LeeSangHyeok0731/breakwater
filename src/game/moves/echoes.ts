// 도객의 늦은 참격: 벤 자리가 한 박자 뒤에 터진다. 이미 새긴 것은 동작이 끊겨도 남는다.

import { DAO_POWER } from '../../data/skillPower';
import type { BattleScene, HitOpts } from '../battleScene';
import type { Monster } from '../monster2d';
import { EchoQueue } from './echoQueue';

const SHADOW = 'dao_rage';
const SHADOW_DELAY = 0.35;

export class Echoes {
  private readonly q = new EchoQueue<Monster, HitOpts>();
  /** 그림자가 베는 중 (그림자의 피해에 또 그림자가 붙지 않게) */
  private echoing = false;

  constructor(private readonly b: BattleScene) {}

  /** delay초 뒤 이 적에게 터진다. 피해는 지금 쓰는 스킬의 것으로 센다. */
  mark(m: Monster, base: number, delay: number, opts: HitOpts = {}): void {
    this.q.add(m, this.b.src, base, delay, opts);
  }

  /** 월영: 도로 준 피해의 일부를 그림자가 뒤따라 벤다. */
  onHit(m: Monster, base: number): void {
    const p = this.b.player;
    if (this.echoing || p.weapon.def.type !== 'dao' || !p.hasBuff('rage')) return;
    this.q.add(m, SHADOW, base * DAO_POWER.shadow, SHADOW_DELAY, { quiet: true });
  }

  update(dt: number): void {
    for (const e of this.q.tick(dt)) {
      const m = e.target;
      const shadow = e.src === SHADOW;
      // 횟수 보호막은 그림자가 대신 깎아 주지 않는다.
      if (!m.alive || (shadow && m.hitShield !== 0)) continue;
      const tone = shadow ? 0x9a7aff : 0xffb0d0;
      this.b.fx.cut(m.x, m.y, (Math.random() - 0.5) * 1.8, 58, tone);
      this.b.fx.spark(m.x, m.y, tone, 1, Math.random() * Math.PI);
      this.echoing = shadow;
      this.b.withSource(e.src, () => this.b.hitMonster(m, e.amount, e.opts));
      this.echoing = false;
    }
  }
}
