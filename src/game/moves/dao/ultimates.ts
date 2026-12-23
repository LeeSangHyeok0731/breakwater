// 도객의 상급·궁극 스킬. 혈월 발도의 진행(모으기·몰아치기)은 ultimates/dao.ts에 있고, 여기에는 그 자세만 둔다.

import { sfx } from '../../../core/audio';
import { DAO_POWER } from '../../../data/skillPower';
import type { BattleScene } from '../../battleScene';
import type { DaoSkill } from '../../swordMotion';
import { later, onScreen, view } from '../../ultimates/shared';
import { afterglow, column, crescent, flutter, glow, hues, impactBurst, PAL, shockwave, wash, wisps } from '../../vfx';
import { FLOOR_Y } from '../../world';
import { between } from '../timeline';
import type { MoveDef } from '../types';
import { pose } from './skills';

/** 월하 폭풍참: 거대한 초승달 참격을 앞뒤로 번갈아 날린다. */
function stormCut(b: BattleScene, i: number): void {
  const p = b.player;
  const dir = (i % 2 === 0 ? p.facing : -p.facing) as 1 | -1;
  b.fx.slash(p.x + dir * 8, p.y - 2, dir, 46, 0xffc08a, true, { up: i % 4 >= 2 });
  crescent(b, p.x, p.y - 4, dir, 130, i % 2 ? PAL.rose : PAL.moon, { from: i % 4 >= 2 ? 1.6 : -1.6, to: i % 4 >= 2 ? -1.5 : 1.5, ms: 360 });
  b.spawnPlayerBolt({ x: p.x + dir * 20, y: p.y - 4, vx: dir * 430, vy: 0, damage: b.skillBase({ str: DAO_POWER.moonstorm }), kind: 'wave', pierce: true, life: 1.6, size: 2, color: [0xffb070, 0xff7ab0, 0xffe070][i % 3] });
  // 달빛 폭풍: 주황·장미·노랑 달이 번갈아 뜨고, 별 부스러기가 검기를 따라 쓸려 간다.
  wisps(b, p.x + dir * 30, p.y - 4, i % 2 ? PAL.rose : PAL.moon, 4, 120, 460, { angle: dir === 1 ? 0 : Math.PI, cone: 0.8, curl: 2.4, width: 7 });
  flutter(b, p.x + dir * 50, p.y - 4, 'star', [0xffe070, 0xff8ad0, 0xfff0d0, 0xffa040], 8, { spread: 30, spreadY: 40, speed: 240, angle: dir === 1 ? 0 : Math.PI, cone: 0.5, gravity: 30, life: 800 });
  glow(b, p.x + dir * 40, p.y - 4, 130, i % 2 ? 0x9a2aff : 0xe01a6a, 420, 0.5);
  if (i === 5) afterglow(b, p.x, FLOOR_Y, 260, PAL.moon, 'star', 1200);
  sfx.play('slash', 0.6);
}

/** 천붕의 내려찍기: 땅이 플레이어에게서 양옆으로 갈라진다. */
function fallImpact(b: BattleScene): void {
  const p = b.player;
  const v = view(b);
  sfx.play('boom');
  b.fx.flashScreen(0xc8b0ff, 0.35, 260);
  b.fx.shake(2.2, 320);
  b.fx.boom(p.x, FLOOR_Y - 16, 40, 'dark');
  b.fx.ring(p.x, FLOOR_Y, 120, 0xc8b0ff, 420);
  impactBurst(b, p.x, FLOOR_Y - 30, 130, PAL.violet, FLOOR_Y);
  column(b, p.x, FLOOR_Y, 70, 400, PAL.violet, 700);
  shockwave(b, p.x, FLOOR_Y, v.width, PAL.violet, 800, 0.25, 12);
  // 하늘이 남색에서 분홍으로 물들고, 갈라진 틈마다 보라·장미·남색 빛이 번갈아 솟는다.
  wash(b, 0x3a2ae0, 0xff5ac8, 0.26, 560);
  shockwave(b, p.x, FLOOR_Y, v.width * 0.6, PAL.rose, 700, 0.25, 8);
  wisps(b, p.x, FLOOR_Y - 10, PAL.violet, 10, 190, 700, { angle: -Math.PI / 2, cone: 1.4, curl: 2.6, width: 9 });
  flutter(b, p.x, FLOOR_Y - 20, 'star', hues(PAL.violet), 30, { spread: 50, spreadY: 10, speed: 320, cone: 1.2, gravity: 240, life: 1200 });
  afterglow(b, p.x, FLOOR_Y, 300, PAL.violet, 'star', 1400);
  // 땅이 플레이어에게서 양옆으로 차례로 갈라진다.
  let crack = 0;
  for (let x = v.x + 10; x < v.right; x += 34) {
    const d = Math.abs(x - p.x);
    const pal = [PAL.violet, PAL.rose, PAL.storm][crack++ % 3];
    later(b, d * 0.9, () => {
      b.fx.smoke(x, FLOOR_Y - 6, 2, 0x8a7a9a, -14);
      b.fx.burst(x, FLOOR_Y - 4, pal[1], 4, 90, 360, 1, 300);
      column(b, x, FLOOR_Y, 10, 120 + Math.random() * 80, pal, 420);
      flutter(b, x, FLOOR_Y - 8, 'star', hues(pal), 2, { spread: 6, speed: 150, cone: 0.5, gravity: 200, life: 700 });
      glow(b, x, FLOOR_Y, 40, pal[0], 520, 0.5, 0.4);
    });
  }
  for (const m of onScreen(b)) {
    if (m.body.bottom < FLOOR_Y - 70) continue;
    // 갈라지는 땅이 닿는 순간에 맞는다.
    b.echoes.mark(m, b.skillBase({ str: DAO_POWER.heavenfall }), Math.abs(m.x - p.x) * 0.0009, { stun: 2, knock: 60 });
  }
}

const STORM = Array.from({ length: 6 }, (_, i) => 0.12 + i * 0.13);
const moonstorm: MoveDef = {
  id: 'dao_moon_storm', dur: 1.05, startup: 0.12, recovery: 0.85, ...pose('moonstorm'), poise: 'armor',
  gaps: between(STORM),
  motion: [{ from: 0, to: 0.85, vx: 60 }],
  cues: STORM.map((at, i) => ({ at, run: ({ b }) => stormCut(b, i) })),
};
const heavenfall: MoveDef = {
  id: 'dao_heaven_fall', dur: 0.95, startup: 0.06, recovery: 0.76, ...pose('heavenfall'), poise: 'armor', air: true,
  motion: [{ from: 0, to: 0.76, vx: 0 }],
  cues: [
    {
      at: 0.06,
      run: ({ b, p }) => {
        p.body.setVelocityY(-560);
        p.invuln = Math.max(p.invuln, 1);
        b.fx.embers(p.x, p.feet, 0xd8c8ff, 12, 12, 40);
      },
    },
    {
      at: 0.42,
      run: ({ b, p }) => {
        p.body.setVelocityY(900);
        b.fx.streak(p.x, p.y + 30, Math.PI / 2, 60, 0xc8b0ff, 220, 3);
      },
    },
    { at: 0.64, run: ({ b }) => fallImpact(b) },
  ],
};
export const DAO_ULTIMATES: Record<string, MoveDef> = { [moonstorm.id]: moonstorm, [heavenfall.id]: heavenfall };

/** 혈월 발도의 두 자세. 시간은 궁극기(b.ult)가 정하므로 끝이 없다. */
const endless = (id: string, name: DaoSkill, over: Partial<MoveDef>): MoveDef => ({
  id, dur: Infinity, startup: 0, recovery: Infinity, cues: [], ...pose(name), ...over,
});
export const BLOOD_CHARGE = endless('dao_blood_charge', 'bloodcharge', { poise: 'hold', walk: 1, basic: true, always: ['jump'] });
export const BLOOD_STRIKE = endless('dao_blood_strike', 'bloodstrike', { poise: 'armor', air: true });
