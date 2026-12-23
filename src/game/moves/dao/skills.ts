// 도객 스킬. 낮게 파고들어 베고, 벤 자리가 한 박자 뒤에 터진다.

import { sfx } from '../../../core/audio';
import { DAO_POWER } from '../../../data/skillPower';
import type { BattleScene, HitOpts } from '../../battleScene';
import { around, box, castCircle } from '../../combat/shared';
import type { Monster } from '../../monster2d';
import { daoSkillFrameAt, daoSkillTexKey, type DaoSkill } from '../../swordMotion';
import { afterglow, column, crescent as moonArc, flare, flutter, glow, hues, impactBurst, PAL, pop, rays, shockwave, tint, twinkles, wisps } from '../../vfx';
import { between } from '../timeline';
import type { MoveCtx, MoveDef } from '../types';

interface IaiPath {
  x0: number;
  len: number;
  y: number;
}

/** 플레이어 앞쪽 사각형 안의 적을 때리고, 맞은 적들을 돌려준다. */
function strike(b: BattleScene, forward: number, w: number, h: number, up: number, damage: number, opts: HitOpts): Monster[] {
  const p = b.player;
  const x0 = p.facing === 1 ? p.x + forward : p.x - forward - w;
  const y0 = p.y - up - h / 2;
  const hit = b.monsters.filter((m) => m.alive && m.body.x < x0 + w && m.body.right > x0 && m.body.y < y0 + h && m.body.bottom > y0);
  for (const m of hit) b.hitMonster(m, damage, opts);
  return hit;
}

function crescentCut(b: BattleScene, index: number): void {
  const p = b.player;
  const f = p.facing;
  // 만월: 앞뒤로 크게 휘두른 뒤, 둥근 달을 그리며 마무리한다.
  if (index < 2) {
    const dir = (index === 0 ? f : -f) as 1 | -1;
    b.fx.slash(p.x + dir * 6, p.y - 2, dir, 54, 0xff9a6a, true, { up: index === 1, style: 'moon', stretch: 1.3 });
    b.fx.sparks(p.x + dir * 60, p.y - 2, 0xffb080, 6, dir === 1 ? 0 : Math.PI, 0.9, 230, 320);
    p.afterimage(0xffa040);
    b.fx.burst(p.x + dir * 30, p.y - 2, 0xffb080, 6, 110, 300);
    moonArc(b, p.x, p.y - 4, dir, 90, index ? PAL.rose : PAL.moon, { from: index === 1 ? 1.5 : -1.5, to: index === 1 ? -1.4 : 1.4, ms: 320 });
    flutter(b, p.x + dir * 60, p.y - 4, 'star', [0xffe070, 0xff8ad0, 0xfff0d0], 4, { spread: 26, speed: 60, life: 600 });
    around(b, 160, 64, 2, b.skillBase({ str: DAO_POWER.crescent[index] }), { knock: 60 });
  } else {
    b.fx.slash(p.x, p.y - 2, 1, 60, 0xffc08a, true, { style: 'moon', stretch: 1.2 });
    b.fx.slash(p.x, p.y - 2, -1, 60, 0xffc08a, true, { up: true, style: 'moon', stretch: 1.2 });
    pop(b, p.x, p.y - 4, 0xfff0d0, 3.4);
    twinkles(b, p.x, p.y - 10, 90, 0xfff0d0, 8, 420);
    b.fx.sparks(p.x, p.y - 4, 0xffc08a, 14, 0, Math.PI, 280, 420);
    b.fx.ring(p.x, p.feet, 100, 0xff9a6a, 400);
    b.fx.burst(p.x, p.y - 4, 0xffd0a0, 18, 170, 420);
    // 둥근 보름달: 앞뒤 거대한 초승달이 겹쳐 원을 그린다.
    // 한쪽은 주황, 한쪽은 장밋빛 달: 두 색이 맞물려 보름달이 된다.
    moonArc(b, p.x, p.y - 4, 1, 110, PAL.moon, { from: -1.6, to: 1.6, ms: 420 });
    moonArc(b, p.x, p.y - 4, -1, 110, PAL.rose, { from: 1.6, to: -1.6, ms: 420 });
    wisps(b, p.x, p.y - 4, PAL.moon, 8, 140, 560, { curl: 2.8, width: 7 });
    flutter(b, p.x, p.y - 8, 'star', [0xffe070, 0xff8ad0, 0xfff0d0, 0xffa040], 16, { spread: 70, spreadY: 40, speed: 80, life: 1000, within: 300 });
    afterglow(b, p.x, p.feet, 220, PAL.moon, 'star', 1000);
    flare(b, p.x, p.y - 4, 70, PAL.moon, 360);
    shockwave(b, p.x, p.feet, 220, PAL.moon, 520);
    rays(b, p.x, p.y - 4, 14, 150, PAL.moon);
    b.fx.shake(1.1);
    around(b, 160, 64, 2, b.skillBase({ str: DAO_POWER.crescent[2] }), { knock: 130 });
  }
}

function skyfallCut(b: BattleScene, index: number): void {
  const p = b.player;
  const f = p.facing;
  // 낙월: 뛰어오르며 올려 베고, 달이 떨어지듯 내려찍는다.
  if (index === 0) {
    if (p.grounded) p.body.setVelocityY(-260);
    b.fx.slash(p.x + f * 6, p.y - 22, f, 42, 0xc8b0ff, true, { up: true, style: 'moon', squash: 1.25 });
    b.fx.sparks(p.x + f * 20, p.y - 20, 0xd8c8ff, 8, -Math.PI / 2, 0.5, 300, 420, 200);
    p.afterimage(0xc8b0ff);
    b.fx.embers(p.x, p.feet, 0xd8c8ff, 8, 10, 40);
    moonArc(b, p.x, p.y - 26, f, 70, PAL.violet, { from: 1.5, to: -1.6, ms: 300 });
    wisps(b, p.x, p.feet - 6, PAL.violet, 4, 110, 420, { angle: -Math.PI / 2, cone: 0.5, curl: 1.6, width: 5 });
    flutter(b, p.x, p.y - 20, 'star', hues(PAL.violet), 6, { spread: 14, spreadY: 30, speed: 70, life: 700 });
    box(b, 0, 56, 116, 36, b.skillBase({ str: DAO_POWER.skyfall[0] }), { knock: 20 });
  } else {
    const gy = b.floorY();
    b.fx.slash(p.x + f * 8, p.y - 6, f, 50, 0xc8b0ff, true, { rot: 0.35, style: 'moon', squash: 1.2 });
    b.fx.sparks(p.x + f * 24, gy - 4, 0xd8c8ff, 14, -Math.PI / 2, 1.2, 320, 520, 520);
    twinkles(b, p.x + f * 24, gy - 50, 60, 0xffe0ff, 6, 400);
    p.afterimage(0xc8b0ff);
    b.fx.ring(p.x + f * 20, gy, 90, 0xc8b0ff, 380);
    b.fx.boom(p.x + f * 24, gy - 10, 24, 'dark');
    for (let i = -2; i <= 2; i++) b.fx.smoke(p.x + f * 24 + i * 14, gy - 4, 1, 0x9a8aa8, -10);
    // 달이 떨어진 자리: 보랏빛 폭발과 땅을 타는 충격파
    impactBurst(b, p.x + f * 24, gy - 14, 70, PAL.violet, gy);
    column(b, p.x + f * 24, gy, 30, 260, PAL.violet, 520);
    tint(b, 0x7a2aff, 0.15, 300);
    // 달이 부서진 자리: 분홍·남색 결이 땅을 타고 번지고 별 부스러기가 튀어 오른다.
    shockwave(b, p.x + f * 24, gy, 150, PAL.rose, 520, 0.28, 5);
    wisps(b, p.x + f * 24, gy - 4, PAL.violet, 7, 110, 520, { angle: -Math.PI / 2, cone: 1.4, curl: 2.6, width: 6 });
    flutter(b, p.x + f * 24, gy - 10, 'star', hues(PAL.violet), 16, { spread: 30, spreadY: 8, speed: 220, cone: 1.2, gravity: 260, life: 900 });
    afterglow(b, p.x + f * 24, gy, 170, PAL.violet, 'star', 1000);
    b.fx.shake(1.4);
    box(b, 0, 70, 90, -6, b.skillBase({ str: DAO_POWER.skyfall[1] }), { stun: 1.0, knock: 90 });
  }
}

function hamstringCut(b: BattleScene, index: number): void {
  const p = b.player;
  const f = p.facing;
  // 연환각: 바닥을 쓸 듯 낮게 세 번 벤다.
  b.fx.slash(p.x + f * 12, p.y + 10, f, 30, 0x8fe0ff, false, { squash: 0.5, up: index === 1, rot: 0.15, speed: 1.4, style: 'steel', stretch: 1.5 });
  b.fx.sparks(p.x + f * 50, p.feet - 6, 0x8fe0ff, 5, f === 1 ? -0.35 : Math.PI + 0.35, 0.45, 240, 280, 300);
  b.fx.smoke(p.x + f * 24, p.feet - 4, 1, 0x9a8a70, -6);
  moonArc(b, p.x + f * 10, p.y + 10, f, 70, index === 1 ? PAL.aurora : PAL.frost, { from: -0.9, to: 1.0, ms: 220, squash: 0.35 });
  flutter(b, p.x + f * 50, p.feet - 8, 'snow', [0xb8ffe8, 0x9ff0ff, 0xc8b0ff, 0xffffff], 4, { spread: 20, spreadY: 6, speed: 90, cone: 1.0, gravity: 60, life: 700 });
  glow(b, p.x + f * 46, p.feet - 2, 60, 0x6a4aff, 300, 0.5, 0.4);
  if (index === 2) {
    shockwave(b, p.x + f * 40, p.feet, 120, PAL.frost, 380);
    wisps(b, p.x + f * 40, p.feet - 4, PAL.frost, 5, 80, 420, { angle: f === 1 ? -0.5 : Math.PI + 0.5, cone: 0.9, curl: 2.4 });
    afterglow(b, p.x + f * 46, p.feet, 130, PAL.frost, 'snow', 800);
  }
  // 셋째 타에 맞은 자리는 한 박자 뒤에 터진다.
  const hit = strike(b, 0, 64, 30, -8, b.skillBase({ str: DAO_POWER.hamstring[index] }), { slow: [0.5, 4], knock: index === 2 ? 60 : 20 });
  if (index === 2) for (const m of hit) b.echoes.mark(m, b.skillBase({ str: DAO_POWER.hamstringLate }), 0.45);
}

function rageBurst(b: BattleScene): void {
  const p = b.player;
  b.fx.boom(p.x, p.y - 4, 22, 'dark');
  b.fx.ring(p.x, p.feet, 90, 0x9a7aff, 380);
  b.fx.flashScreen(0x9a7aff, 0.18, 200);
  rays(b, p.x, p.y - 6, 14, 160, PAL.violet, 460);
  flare(b, p.x, p.y - 6, 60, PAL.violet, 400);
  // 월영: 보랏빛 달기운이 몸을 휘감아 오르고 별 부스러기가 떠오른다.
  shockwave(b, p.x, p.y - 6, 140, PAL.moon, 460, 1, 5);
  wisps(b, p.x, p.feet - 6, PAL.violet, 8, 130, 640, { angle: -Math.PI / 2, cone: 1.0, curl: 2.8, width: 8 });
  flutter(b, p.x, p.y, 'star', hues(PAL.violet), 24, { spread: 22, spreadY: 22, speed: 130, cone: 0.7, gravity: -140, life: 1000, within: 260 });
  b.fx.shake(0.9);
}

/** 발도: 앞으로 순간 돌진하며 경로의 적을 벤다. 지나간 길을 돌려준다 (칼을 거둘 때 터진다). */
function iaiDash(b: BattleScene): IaiPath {
  const p = b.player;
  const len = 170;
  const f = p.facing;
  const x0 = f === 1 ? p.x : p.x - len;
  const y = p.y;
  b.hitArea(x0, p.y - 26, len, 52, b.skillBase({ str: DAO_POWER.iai }), { knock: 20 });
  // 지나간 자리: 하얀 섬광 선과 잔상
  b.fx.streak(p.x + f * len, p.y - 2, f === 1 ? 0 : Math.PI, len + 20, 0xffe2c4, 320, 2);
  b.fx.streak(p.x + f * len, p.y + 4, f === 1 ? 0 : Math.PI, len, 0xffffff, 180, 1);
  for (let i = 0; i <= 8; i++) {
    const ix = p.x + (f * (i * len)) / 8;
    b.fx.burst(ix, p.y - 2, 0xffe2c4, 1, 40, 260);
    b.fx.sparks(ix, p.y - 2, 0xffe2c4, 2, f === 1 ? Math.PI : 0, 0.5, 160, 260, 120);
  }
  // 떠난 자리에 남는 잔상
  p.afterimage(0xffb070);
  // 지나간 길을 따라 벚꽃잎이 흩날린다.
  flutter(b, p.x + (f * len) / 2, p.y - 6, 'petal', hues(PAL.sakura), 16, { spread: len / 2, spreadY: 10, speed: 50, angle: f === 1 ? Math.PI : 0, cone: 0.9, gravity: 45, sway: 16, life: 1300, within: 160 });
  glow(b, p.x + (f * len) / 2, p.y - 2, len * 0.6, 0xc03ae0, 420, 0.45, 0.4);
  b.fx.bigSlash(p.x, p.y - 6, p.x + f * (len + 10), p.y - 4, 0xff8ad0, 3, 260);
  pop(b, p.x + f * len, p.y - 2, 0xfff0d0, 2);
  twinkles(b, p.x + (f * len) / 2, p.y - 6, 60, 0xfff0d0, 5, 300);
  b.fx.bigSlash(p.x, p.y - 2, p.x + f * (len + 30), p.y - 2, 0xffb070, 10, 300);
  flare(b, p.x + f * len, p.y - 2, 34, PAL.moon, 260);
  p.zone.x += f * len;
  p.invuln = Math.max(p.invuln, 0.35);
  b.fx.stop(0.06);
  return { x0, len, y };
}

/** 칼을 거두는 순간 지나온 길이 터진다. 마지막은 화면을 가른다. */
function iaiBurst(b: BattleScene, path: IaiPath, index: number, last: boolean): void {
  const x = path.x0 + path.len * (0.15 + Math.random() * 0.7);
  const dir = (Math.random() < 0.5 ? 1 : -1) as 1 | -1;
  b.fx.slash(x, path.y - 2, dir, 30 + Math.random() * 10, 0xffe2c4, false, { rot: (Math.random() - 0.5) * 1.6, up: Math.random() < 0.5, speed: 1.5, style: 'steel', stretch: 1.6, squash: 0.7 });
  b.fx.cut(x, path.y - 2, (Math.random() - 0.5) * 2.4, 70 + Math.random() * 50, [0xffe2c4, 0xffb0d0, 0xff8ad0, 0xffe0a0][index % 4]);
  b.fx.spark(x, path.y - 2, 0xffe2c4, 1, Math.random());
  flutter(b, x, path.y - 4, 'petal', hues(PAL.sakura), 5, { spread: 20, spreadY: 12, speed: 90, gravity: 50, sway: 16, life: 1100 });
  b.hitArea(path.x0, path.y - 26, path.len, 52, b.skillBase({ str: DAO_POWER.iai }), { knock: last ? 80 : 10 });
  if (last) {
    b.fx.slash(path.x0 + path.len / 2, path.y - 2, 1, path.len * 0.55, 0xffffff, true, { squash: 0.35, style: 'steel' });
    b.fx.cut(path.x0 + path.len / 2, path.y - 2, 0, path.len * 1.5, 0xffe2c4);
    twinkles(b, path.x0 + path.len / 2, path.y - 8, path.len * 0.5, 0xffffff, 8, 360);
    b.fx.flashScreen(0xffe2c4, 0.28, 180);
    moonArc(b, path.x0 + path.len / 2, path.y - 2, 1, path.len * 0.7, PAL.sakura, { from: -2.6, to: 2.6, ms: 420, squash: 0.35 });
    rays(b, path.x0 + path.len / 2, path.y - 2, 14, 140, PAL.moon);
    // 마지막 칼바람: 꽃잎이 한꺼번에 터져 오르고 분홍 결이 길을 휩쓴다.
    wisps(b, path.x0 + path.len / 2, path.y - 2, PAL.sakura, 8, path.len * 0.6, 560, { curl: 2.2, width: 6 });
    flutter(b, path.x0 + path.len / 2, path.y - 6, 'petal', hues(PAL.sakura), 26, { spread: path.len * 0.5, spreadY: 16, speed: 150, cone: 1.2, gravity: 40, sway: 18, life: 1500, within: 120 });
    afterglow(b, path.x0 + path.len / 2, b.floorY(), path.len, PAL.sakura, 'petal', 1000);
    b.fx.shake(0.9, 160);
    b.fx.stop(0.08);
  }
}

export const pose = (name: DaoSkill): Pick<MoveDef, 'tex' | 'frame'> => ({ tex: daoSkillTexKey(name), frame: (t) => daoSkillFrameAt(name, t) });
const slash = (run: (c: MoveCtx) => void) => (c: MoveCtx): void => {
  sfx.play('slash');
  run(c);
};

const crescent: MoveDef = {
  id: 'dao_crescent', dur: 0.8, startup: 0.12, recovery: 0.62, ...pose('crescent'),
  gaps: between([0.12, 0.3, 0.52]),
  motion: [{ from: 0.05, to: 0.14, vx: 420 }, { from: 0.14, to: 0.44, vx: 0 }, { from: 0.44, to: 0.54, vx: 260 }],
  cues: [0.12, 0.3, 0.52].map((at, i) => ({ at, run: slash(({ b }) => crescentCut(b, i)) })),
};
const skyfall: MoveDef = {
  id: 'dao_skyfall', dur: 0.75, startup: 0.12, recovery: 0.58, ...pose('skyfall'), air: true,
  gaps: between([0.12, 0.5]),
  motion: [{ from: 0.12, to: 0.5, vx: 110 }, { from: 0.5, to: 0.58, vx: 0 }],
  cues: [
    { at: 0.12, run: slash(({ b }) => skyfallCut(b, 0)) },
    // 내려찍기 직전에 떨어지기 시작해, 칼이 땅에 닿을 때 타격이 난다.
    { at: 0.42, run: ({ p }) => p.body.setVelocityY(620) },
    { at: 0.5, run: slash(({ b }) => skyfallCut(b, 1)) },
  ],
};
const hamstring: MoveDef = {
  id: 'dao_hamstring', dur: 0.62, startup: 0.1, recovery: 0.46, ...pose('hamstring'),
  gaps: between([0.1, 0.24, 0.38]),
  motion: [{ from: 0.06, to: 0.4, vx: 230 }],
  cues: [0.1, 0.24, 0.38].map((at, i) => ({ at, run: slash(({ b }) => hamstringCut(b, i)) })),
};
const shadow: MoveDef = {
  id: 'dao_rage', dur: 0.6, startup: 0.1, recovery: 0.3, ...pose('rage'), poise: 'hold',
  motion: [{ from: 0, to: 0.3, vx: 0 }],
  cues: [
    { at: 0, run: ({ b }) => castCircle(b, 0x9a7aff, true) },
    {
      at: 0.2,
      run: ({ b, p }) => {
        p.addBuff({ id: 'rage', name: '월영', damageMul: 0, speedMul: 0.2, time: 10 });
        rageBurst(b);
      },
    },
  ],
};
/** 발도가 지나간 길. 칼을 거둘 때 여기가 터진다. */
let path: IaiPath | null = null;
const iai: MoveDef = {
  id: 'dao_iai', dur: 0.8, startup: 0.1, recovery: 0.74, ...pose('iai'), poise: 'armor',
  motion: [{ from: 0, to: 0.74, vx: 0 }],
  cues: [
    { at: 0.14, run: slash(({ b }) => (path = iaiDash(b))) },
    // 시트에서 칼이 칼집에 들어가는 0.64초에 맞춰 터진다.
    ...[0.62, 0.65, 0.68, 0.71].map((at, i) => ({ at, run: slash(({ b }) => path && iaiBurst(b, path, i, i === 3)) })),
  ],
};
export const DAO_SKILLS: Record<string, MoveDef> = Object.fromEntries([crescent, skyfall, hamstring, shadow, iai].map((m) => [m.id, m]));
