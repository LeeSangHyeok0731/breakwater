import type { BattleScene } from '../battleScene';

/** 앞쪽 이 거리 안에 적의 몸이 있으면 더 파고들지 않는다 (px) */
const CONTACT = 24;

function enemyAhead(b: BattleScene): boolean {
  const p = b.player;
  return b.monsters.some((m) => {
    if (!m.alive || (m.x - p.x) * p.facing <= 0) return false;
    const mb = m.body;
    const gap = p.facing === 1 ? mb.x - p.x : p.x - mb.right;
    return gap < CONTACT && mb.y < p.body.bottom && mb.bottom > p.body.y;
  });
}

/** 진행 중인 동작을 dt만큼 흘린다. 피해는 이 동작을 부른 스킬의 것으로 센다. */
export function updateMove(b: BattleScene, dt: number): void {
  const p = b.player;
  const mv = p.move;
  if (!mv) return;
  if (p.dead) {
    p.endMove();
    return;
  }
  p.contact = enemyAhead(b);
  b.withSource(mv.src, () => mv.tl.advance(dt, { b, p }));
  // cue가 다른 동작을 시작했을 수 있다.
  if (mv.tl.ended && p.move === mv) p.move = null;
}
