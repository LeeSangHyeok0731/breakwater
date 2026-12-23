// 도객 평타: 1 올려 베기 → 2 내려 베기 → 3 엇갈려 두 번 → 4 크게 → 5 회전 세 번. 공중·앉아 베기, 차징 횡베기도 여기 있다.

import { sfx } from '../../../core/audio';
import type { BattleScene } from '../../battleScene';
import { box, combatState, LONG, slashStyle, swingFx, swordReach } from '../../combat/shared';
import { DAO_TIMING } from '../../swordMotion/daoMotions';
import { daoFrameAt, daoTexKey } from '../../swordMotion';
import { PAL, pop, rays, twinkles } from '../../vfx';
import { meleeLook } from '../../weaponArt';
import type { CancelKind } from '../timeline';
import type { MoveCtx, MoveDef } from '../types';

/** 5단 한 바퀴가 2.04 → 1.86초로 빨라진 만큼 한 타를 줄여 DPS를 지킨다 [초안] */
const DPS_COMP = 0.91;
/** 단마다 [파고드는 속도, 파고드는 구간의 끝] [초안] */
const STEP_IN: [number, number][] = [[150, 0.17], [90, 0.17], [110, 0.28], [230, 0.24], [150, 0.5]];
/** 단마다 다음 단으로 이을 수 있는 시각 (합 1.86초) */
const CHAIN = [0.26, 0.26, 0.36, 0.36, 0.62];
const ALWAYS: CancelKind[] = ['skill', 'dodge', 'jump'];

const swing = (b: BattleScene): { base: number; color: number } => {
  sfx.play('slash');
  return { base: b.weaponBase() * 1.2, color: meleeLook(b.player.weapon.def).slash };
};

/** 평타 n단의 index번째 타격 */
function cut(b: BattleScene, n: number, index: number): void {
  const p = b.player;
  const f = p.facing;
  const { base, color } = swing(b);
  const dmg = base * DPS_COMP;
  const r = (v: number): number => swordReach(p, v);
  const style = slashStyle(b);
  const stretch = LONG[0];
  const squash = LONG[1];
  /** 앞쪽 기준 각도 (라디안, 아래가 +)를 실제 방향으로 */
  const dir = (a: number): number => (f === 1 ? a : Math.PI - a);
  switch (n) {
    case 1:
      // 올려 베기: 낮게 파고들어 아래에서 위로. 불티는 위로 솟는다.
      b.fx.slash(p.x + f * r(18), p.y - 2, f, r(42), color, false, { up: true, style, stretch, squash, rot: -0.15 });
      b.fx.sparks(p.x + f * r(46), p.y - 14, color, 4, dir(-0.9), 0.5, 170, 260);
      swingFx(b, p.x + f * r(40), p.y - 2);
      box(b, 0, r(72), 48, 2, dmg, { basic: true, knock: 90 });
      break;
    case 2:
      // 내려 베기: 칼을 넘겨 돌려 쥐고 조금 더 넓게. 칼끝이 지나간 아래쪽으로 불티가 쏟아진다.
      b.fx.slash(p.x + f * r(18), p.y - 2, f, r(46), color, true, { style, stretch, squash, rot: 0.15 });
      b.fx.sparks(p.x + f * r(46), p.y + 12, color, 5, dir(1.0), 0.5, 190, 300);
      swingFx(b, p.x + f * r(44), p.y - 4);
      box(b, 0, r(80), 54, 4, dmg, { basic: true, knock: 90 });
      break;
    case 3:
      // 두 번 연달아: 엇갈린 X자
      b.fx.slash(p.x + f * r(18), p.y - 2, f, r(44), color, index === 0, { up: index === 1, speed: 1.3, style, stretch, squash, rot: index === 0 ? 0.3 : -0.3 });
      b.fx.sparks(p.x + f * r(48), p.y - 2, color, 4, dir(index === 0 ? 0.8 : -0.8), 0.6, 190, 260);
      if (index === 1) b.fx.twinkle(p.x + f * r(46), p.y - 2, 0xffffff);
      swingFx(b, p.x + f * r(44), p.y - 2);
      box(b, 0, r(84), 56, 2, dmg * 0.7, { basic: true, knock: index === 1 ? 100 : 30 });
      break;
    case 4:
      // 크게 휘두르기: 한 걸음 내디디며 넓게. 몸의 잔상이 뒤따른다.
      p.afterimage(color);
      b.fx.slash(p.x + f * r(20), p.y - 4, f, r(60), color, true, { style, stretch, squash });
      b.fx.slash(p.x + f * r(16), p.y - 2, f, r(46), 0xffffff, false, { speed: 1.3, style, stretch, squash });
      b.fx.sparks(p.x + f * r(58), p.y + 6, color, 8, dir(0.5), 0.9, 220, 320);
      b.fx.smoke(p.x + f * 10, p.feet - 4, 1, 0x9a8a70, -6);
      swingFx(b, p.x + f * r(56), p.y - 4);
      b.fx.shake(0.4, 90);
      box(b, 0, r(100), 66, 4, dmg * 1.3, { basic: true, knock: 150 });
      break;
    default: {
      // 마무리: 회전하며 세 번, 가장 넓고 멀리. 마지막은 터진다.
      const last = index === 2;
      p.afterimage(last ? 0xffe08a : color);
      b.fx.slash(p.x + f * r(16), p.y - 4, f, r(52 + index * 8), last ? 0xffe08a : color, index !== 1, { up: index === 1, speed: 1.4, style, stretch, squash });
      if (index === 1) b.fx.slash(p.x - f * r(10), p.y - 4, (-f) as 1 | -1, r(42), color, true, { speed: 1.4, style, stretch, squash });
      b.fx.sparks(p.x + f * r(50), p.y, color, 5, dir(index === 1 ? -0.7 : 0.7), 0.8, 210, 280);
      swingFx(b, p.x + f * r(60), p.y - 4);
      box(b, r(index === 1 ? -40 : 0), r(index === 1 ? 160 : 120), 76, 6, dmg * 0.8, { basic: true, knock: last ? 220 : 40 });
      if (last) {
        b.fx.slash(p.x + f * r(30), p.y - 4, f, r(72), 0xffffff, true, { stretch, squash: 0.5, style });
        b.fx.ring(p.x + f * r(50), p.feet, r(80), 0xffe08a, 320);
        b.fx.pop(p.x + f * r(56), p.y - 4, 0xfff0c0, 2.2);
        b.fx.sparks(p.x + f * r(56), p.y - 4, 0xffe08a, 14, dir(0), 1.3, 280, 420);
        rays(b, p.x + f * r(56), p.y - 4, 8, r(64), PAL.gold, 300);
        for (let i = 0; i < 4; i++) b.fx.twinkle(p.x + f * r(30 + i * 22), p.y - 22 + ((i * 17) % 34), 0xfff6c0, 60 + i * 50);
        b.fx.shake(0.9, 160);
        b.fx.stop(0.06);
      }
      break;
    }
  }
}

function airCut(b: BattleScene): void {
  const p = b.player;
  const f = p.facing;
  const { base, color } = swing(b);
  b.fx.slash(p.x + f * 14, p.y - 4, f, swordReach(p, 40), color, true, { style: slashStyle(b), stretch: LONG[0], squash: LONG[1] });
  b.fx.sparks(p.x + f * 40, p.y + 14, color, 4, Math.PI / 2 - f * 0.6, 0.5, 170, 260);
  swingFx(b, p.x + f * 36, p.y - 4);
  box(b, -8, swordReach(p, 76), 76, 6, base, { basic: true, knock: 70 });
}

function crouchCut(b: BattleScene): void {
  const p = b.player;
  const f = p.facing;
  const { base, color } = swing(b);
  b.fx.slash(p.x + f * 18, p.y + 10, f, swordReach(p, 34), color, false, { style: slashStyle(b), stretch: LONG[0], squash: 0.6 });
  b.fx.sparks(p.x + f * 44, p.feet - 2, color, 4, f === 1 ? -0.5 : Math.PI + 0.5, 0.5, 150, 260);
  b.fx.smoke(p.x + f * 30, p.feet - 4, 1, 0x9a8a70, -6);
  swingFx(b, p.x + f * 36, p.y + 10);
  box(b, 0, swordReach(p, 70), 24, -10, base * 0.9, { basic: true, knock: 60 });
}

/** 차징 횡베기: 모은 만큼 커지고, 끝까지 모으면 불꽃처럼 터진다. */
function cleaveCut(b: BattleScene, c: number): void {
  const p = b.player;
  const f = p.facing;
  const { color } = swing(b);
  const col = c > 0.95 ? 0xffb060 : color;
  b.fx.slash(p.x + f * 14, p.y - 2, f, 46 + c * 16, col, true, { style: slashStyle(b), stretch: 1.4, squash: 0.8 });
  if (c > 0.5) b.fx.slash(p.x + f * 10, p.y - 2, f, 36 + c * 10, col, false, { up: true, speed: 1.4, style: slashStyle(b), stretch: 1.4, squash: 0.8 });
  b.fx.sparks(p.x + f * (50 + c * 20), p.y + 4, col, 5 + Math.round(c * 8), f === 1 ? 0.4 : Math.PI - 0.4, 0.8, 200 + c * 100, 320);
  if (c > 0.5) p.afterimage(col);
  box(b, 0, 90 + c * 20, 56, 2, b.weaponBase() * (1.1 + 1.4 * c), { basic: true, knock: 140 + c * 80 });
  if (c > 0.95) {
    b.fx.shake(0.8);
    b.fx.spark(p.x + f * 50, p.y - 2, 0xffc080, 3);
    b.fx.burst(p.x + f * 40, p.y - 2, 0xffb060, 16, 160, 380);
    b.fx.ring(p.x + f * 30, p.feet, 70, 0xffa040);
    pop(b, p.x + f * 56, p.y - 2, 0xfff0c0, 2.4);
    rays(b, p.x + f * 56, p.y - 2, 8, 70, PAL.flame, 300);
    twinkles(b, p.x + f * 60, p.y - 6, 40, 0xfff0c0, 4);
  }
}

export const DAO_BASICS: MoveDef[] = DAO_TIMING.map(([dur, hits], i) => ({
  id: `dao_basic_${i + 1}`,
  dur,
  startup: hits[0],
  recovery: CHAIN[i],
  always: ALWAYS,
  basic: true,
  step: i + 1,
  tex: daoTexKey(i + 1),
  frame: (t: number) => daoFrameAt(i + 1, t),
  motion: [{ from: 0.04, to: STEP_IN[i][1], vx: STEP_IN[i][0] }],
  cues: [
    ...hits.map((at, k) => ({ at, run: ({ b }: MoveCtx) => cut(b, i + 1, k) })),
    ...(i === 3 ? [{ at: 0.27, run: ({ p }: MoveCtx) => p.afterimage(meleeLook(p.weapon.def).slash) }] : []),
  ],
}));

const plain = (id: string, dur: number, at: number, anim: string, run: (c: MoveCtx) => void, over: Partial<MoveDef> = {}): MoveDef => ({
  id, dur, startup: at, recovery: at + 0.1, always: ALWAYS, basic: true, anim, cues: [{ at, run }], ...over,
});
export const DAO_AIR = plain('dao_air', 0.32, 0.1, 'hero-jump-attack', ({ b }) => airCut(b));
export const DAO_CROUCH = plain('dao_crouch', 0.28, 0.08, 'hero-crouch-slash', ({ b }) => crouchCut(b), { crouch: true });
export const DAO_CLEAVE = plain('dao_cleave', 0.45, 0.15, 'hero-attack', ({ b }) => cleaveCut(b, combatState.cleaveCharge), { basic: false });
