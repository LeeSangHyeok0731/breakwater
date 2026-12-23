// 평타와 강화 공격 (연계, 화살, 총알, 마력구).

import { sfx } from '../../core/audio';
import type { BattleScene } from '../battleScene';
import { DEPTH } from '../fx';
import { muzzleTint, orbLook, shotColor } from '../weaponArt';
import { flare, PAL, rays, type Palette3 } from '../vfx';

export function releaseOrb(b: BattleScene): void {
  const p = b.player;
  const c = Math.min(p.charge, 1.2) / 1.2;
  p.charge = -1;
  sfx.play('magic', 1 + c);
  const m = p.shotPoint();
  const look = orbLook(p.weapon.def);
  if (c > 0.95) {
    b.fx.spark(m.x, m.y, ORB_TONE[look][1], 2);
    b.fx.sparks(m.x, m.y, ORB_TONE[look][1], 10, p.facing === 1 ? 0 : Math.PI, 1.2, 220, 300, 0);
  }
  b.spawnPlayerBolt({
    x: m.x,
    y: m.y,
    vx: p.facing * 260,
    vy: 0,
    damage: b.weaponBase() * (1 + 2.5 * c),
    kind: 'orb',
    orb: look,
    size: 1 + c * 1.6,
    basic: true,
    aoe: c > 0.35 ? 30 + 40 * c : 0,
  });
  p.startAction('cast', 0.3);
}

export function fireArrow(b: BattleScene, c: number): void {
  const p = b.player;
  const m = p.muzzle();
  sfx.play('arrow', 0.8 + c * 0.6);
  if (c > 0.95) {
    b.fx.circle(m.x + p.facing * 6, m.y, 0xffe08a, 30, 260, true, DEPTH.fx);
    b.fx.spark(m.x, m.y, 0xffe08a, 2);
  }
  const s = p.shotPoint();
  if (c === 0) arrowCombo(b, p.combo || 1);
  else
    b.spawnPlayerBolt({
      x: s.x,
      y: s.y,
      from: m,
      vx: p.facing * (360 + 160 * c),
      vy: 0,
      damage: b.weaponBase() * (1 + 2.5 * c),
      kind: 'arrow',
      color: c > 0.95 ? 0xffe08a : shotColor(p.weapon.def),
      size: 1 + c * 0.6,
      basic: true,
      pierce: c > 0.6,
    });
  p.drawCd = p.hasBuff('haste') ? 0.3 : 0.6;
  // 연계 2단은 다음 화살을 조금 빨리 걸 수 있다.
  if (c === 0 && p.combo === 2) p.drawCd *= 0.75;
  p.startAction('shoot', 0.2);
}

// ───────── 평타 연계 [초안] ─────────
// 평타를 이어 치면 1 → 5단으로 강해지고, 5단 다음은 다시 1단이다.
// 검·도는 더 많이·넓게 베고, 활은 한 번에 여러 발, 총은 연발·산탄, 스태프는 여러 번 쏜다.

/** 연계 단계를 머리 위에 띄운다. 마지막 단은 크게. */
export function comboPop(b: BattleScene, n: number): void {
  if (n < 2) return;
  const p = b.player;
  b.fx.text(p.x, p.body.top - 10, `${n}연계`, n >= 5 ? 'crit' : 'info');
  if (n >= 5) {
    b.fx.ring(p.x, p.y, 26, 0xffe08a, 260);
    b.fx.spark(p.x, p.body.top - 4, 0xffe08a, 2);
  }
}

/** 활 평타: 단계마다 한 번에 쏘는 화살이 늘고, 5단은 관통하는 금빛 부채꼴 */
function arrowCombo(b: BattleScene, n: number): void {
  const p = b.player;
  const s = p.shotPoint();
  const m = p.muzzle();
  const count = [1, 1, 2, 3, 5][n - 1];
  const each = [1, 1, 0.8, 0.75, 0.7][n - 1];
  const spread = n >= 5 ? 0.09 : 0.06;
  const finale = n >= 5;
  for (let i = 0; i < count; i++) {
    const a = (i - (count - 1) / 2) * spread;
    const speed = finale ? 500 : 380;
    b.spawnPlayerBolt({
      x: s.x,
      y: s.y,
      from: m,
      vx: p.facing * Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      damage: b.weaponBase() * each,
      kind: 'arrow',
      color: finale ? 0xffe08a : shotColor(p.weapon.def),
      size: finale ? 1.3 : 1,
      basic: true,
      pierce: finale,
    });
  }
  // 시위를 놓는 순간: 활 앞에 세로로 서는 충격 고리와 앞으로 튀는 빛 조각. 단계가 오를수록 커진다.
  const tone = finale ? 0xffe08a : shotColor(p.weapon.def);
  const fwd = p.facing === 1 ? 0 : Math.PI;
  b.fx.pop(m.x + p.facing * 4, m.y, tone, 0.7 + n * 0.14, 0.45);
  b.fx.sparks(m.x, m.y, tone, 2 + n, fwd, 0.35 + n * 0.05, 200 + n * 20, 220, 60);
  if (count > 1) b.fx.spark(m.x, m.y, finale ? 0xffe08a : 0xffffff, finale ? 2 : 1);
  if (n >= 3) b.fx.twinkle(m.x + p.facing * 10, m.y - 8, 0xffffff, 40);
  if (finale) {
    flare(b, m.x + p.facing * 6, m.y, 22, PAL.gold, 220);
    rays(b, m.x + p.facing * 6, m.y, 7, 46, PAL.gold, 260);
    b.fx.pop(m.x + p.facing * 12, m.y, 0xfff6c0, 1.9, 0.45);
    for (let i = 0; i < 3; i++) b.fx.twinkle(m.x + p.facing * (16 + i * 14), m.y + (i - 1) * 12, 0xfff6c0, 50 + i * 40);
    b.fx.shake(0.4, 90);
  }
}

/** 총 평타: 1·2 한 발 → 3 두 발 → 4 세 발 → 5 산탄 다섯 발. 탄창은 한 발만 쓴다. */
export function gunCombo(b: BattleScene, n: number): void {
  const p = b.player;
  if (n <= 2) {
    gunShot(b, 1, 0);
    return;
  }
  if (n === 5) {
    // 산탄: 부채꼴로 다섯 발, 반동으로 살짝 밀린다.
    for (let i = 0; i < 5; i++) gunShot(b, 0.9, 0.16);
    p.body.setVelocityX(-p.facing * 120);
    b.fx.shake(0.8, 120);
    const m = p.muzzle();
    const fwd = p.facing === 1 ? 0 : Math.PI;
    b.fx.muzzle(m.x, m.y, p.facing, 2, 0, muzzleTint(p.weapon.def));
    b.fx.pop(m.x + p.facing * 8, m.y, 0xfff0c0, 2, 0.45);
    b.fx.sparks(m.x, m.y, shotColor(p.weapon.def), 14, fwd, 0.55, 320, 300, 120);
    flare(b, m.x + p.facing * 6, m.y, 20, PAL.gold, 180);
    for (let i = -1; i <= 1; i++) b.time.delayedCall(60 + (i + 1) * 40, () => b.fx.smoke(m.x + p.facing * (8 + (i + 1) * 8), m.y + i * 4, 1, 0x9a948a, -10));
    return;
  }
  const shots = n === 3 ? 2 : 3;
  gunShot(b, 0.85, 0.02);
  for (let i = 1; i < shots; i++)
    b.time.delayedCall(i * 60, () => {
      if (b.player.weapon.def.type === 'gun' && !b.player.dead) gunShot(b, 0.85, 0.03);
    });
}

/** 마나 구체 색 계열별 벡터 팔레트 */
const ORB_TONE: Record<ReturnType<typeof orbLook>, Palette3> = {
  arcane: PAL.arcane,
  rune: PAL.violet,
  magma: PAL.flame,
  abyss: PAL.rose,
};

/** 스태프 평타: 단계마다 연달아 쏘는 마력구가 늘고, 5단의 마지막은 커다란 구체 */
export function manaCombo(b: BattleScene, n: number, base: number): void {
  // 5단: 다섯 발을 연달아 쏜 뒤 커다란 구체 하나
  const count = [1, 1, 2, 3, 6][n - 1];
  const each = [1, 1, 0.75, 0.7, 0.6][n - 1];
  for (let i = 0; i < count; i++) {
    const fire = (): void => {
      const p = b.player;
      if (p.dead || p.weapon.def.type !== 'staff') return;
      const big = n >= 5 && i === count - 1;
      const m = p.shotPoint();
      const look = orbLook(p.weapon.def);
      const tone = ORB_TONE[look];
      const fwd = p.facing === 1 ? 0 : Math.PI;
      sfx.play('magic', big ? 1.5 : 1);
      // 쏘는 순간 지팡이 앞에서 마력이 튄다.
      b.fx.sparks(m.x, m.y, tone[1], big ? 10 : 3, fwd, big ? 1.2 : 0.6, big ? 240 : 170, 260, 0);
      b.fx.twinkle(m.x + p.facing * 6, m.y + (i % 2 ? -9 : 9), 0xffffff, 30);
      if (big) {
        b.fx.spark(m.x, m.y, tone[1], 2);
        b.fx.pop(m.x + p.facing * 6, m.y, tone[2], 2, 0.5);
        flare(b, m.x, m.y, 20, tone, 220);
        rays(b, m.x, m.y, 7, 44, tone, 260);
      }
      b.spawnPlayerBolt({
        x: m.x,
        y: m.y + (big ? 0 : (i % 2 ? -5 : 5) * (count > 1 ? 1 : 0)),
        vx: p.facing * (big ? 260 : 320),
        vy: 0,
        damage: base * (big ? 2 : each),
        kind: 'orb',
        orb: look,
        size: big ? 2 : 1,
        basic: true,
        aoe: big ? 50 : 0,
      });
    };
    if (i === 0) fire();
    else b.time.delayedCall(i * 90, fire);
  }
}

export function startReload(b: BattleScene): void {
  const p = b.player;
  const w = p.weapon;
  if (w.def.type !== 'gun' || p.reloadTime > 0 || w.ammo >= w.magazine) return;
  p.reloadTime = 1.5;
  b.hud.notify('재장전', 0.8);
  sfx.play('reload');
}

/** 총알 한 발: 바라보는 방향으로 즉시 판정 */
export function gunShot(b: BattleScene, mul: number, spread: number): void {
  const p = b.player;
  const m = p.muzzle();
  const base = p.facing === 1 ? 0 : Math.PI;
  const ang = base + (Math.random() - 0.5) * 2 * (spread + (p.ads ? 0 : 0.03));
  const s = p.shotPoint();
  b.hitscan(s.x, s.y, ang, p.ads ? 520 : 420, b.weaponBase() * mul * (p.ads ? 1.25 : 1), { pierce: false, color: shotColor(p.weapon.def), width: 2, from: m });
  b.fx.muzzle(m.x, m.y, p.facing, 1, ang - (p.facing === 1 ? 0 : Math.PI), muzzleTint(p.weapon.def));
  // 총구 앞에 서는 작은 충격 고리와 튀는 불티
  b.fx.pop(m.x + p.facing * 5, m.y, 0xfff0c0, 0.75, 0.45, ang - base);
  b.fx.sparks(m.x, m.y, shotColor(p.weapon.def), 3, ang, 0.5, 210, 180, 80);
  b.fx.casing(p.x + p.facing * 8, p.y - 8, p.facing, p.feet);
}
