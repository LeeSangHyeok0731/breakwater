# 스킬 타임라인 1단계 (뼈대 + 도객) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 도객의 모든 공격을 한 시계로 도는 타임라인 동작으로 옮기고, 취소·선입력·이동·강인함 규칙을 넣는다.

**Architecture:** Phaser를 모르는 순수 코어(`timeline`, `inputBuffer`, `echoQueue`)를 만들고, `Player.move`가 진행 중인 `MoveDef` 하나를 가진다. 옮기지 않은 직업은 기존 `Player.action`을 그대로 쓴다. 히트스톱은 씬의 트윈·타이머·애니메이션까지 멈춘다.

**Tech Stack:** TypeScript 5.6, Phaser 3.80.1, Vite 5, Node 22.12 내장 테스트 러너

**Spec:** `docs/superpowers/specs/2026-12-23-skill-timeline-design.md`

## Global Constraints

- 새 npm 의존성을 넣지 않는다.
- 궁극기 방식, 평타 5단, 공중 관성, 대기 없는 무기 교체를 바꾸지 않는다.
- 스킬 id와 요구 레벨을 바꾸지 않는다.
- 피해는 cue나 늦은 참격으로만 낸다. `delayedCall`/`later`는 이미 터진 이펙트의 여운에만 쓴다.
- 옮긴 동작 안에서 `setVelocityX`를 쓰지 않는다. 가로 이동은 `motion`, 도약·낙하는 cue의 `setVelocityY`로 한다.
- `src/game/moves/{timeline,inputBuffer,echoQueue}.ts`는 런타임 import가 없고, 지울 수 있는 타입 문법만 쓴다 (enum·생성자 매개변수 속성 금지). 그래야 Node가 바로 돌린다.
- 주석은 한국어로, 주변 코드와 같은 말투로 쓴다. 커밋 메시지와 PR에 서명 줄을 넣지 않는다.
- PR은 만들고 머지는 사용자 승인을 기다린다.

---

### Task 1: 순수 코어와 테스트

**Files:**
- Create: `src/game/moves/timeline.ts`, `src/game/moves/inputBuffer.ts`, `src/game/moves/echoQueue.ts`
- Create: `tests/moves.test.ts`
- Modify: `package.json` (scripts)

**Interfaces:**
- Produces: `Timeline<C>`(`t`, `ended`, `advance(dt, c)`, `stop()`, `canCancel(kind)`, `motionVx()`), `TimelineDef<C>`, `CancelKind`, `between(hits)`, `InputBuffer<T>`(`press`, `tick`, `peek`, `clear`), `EchoQueue<M, O>`(`add`, `tick`)

- [ ] **Step 1: 실패하는 테스트를 쓴다** (`tests/moves.test.ts`)

```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { Timeline, between, type TimelineDef } from '../src/game/moves/timeline.ts';
import { InputBuffer } from '../src/game/moves/inputBuffer.ts';
import { EchoQueue } from '../src/game/moves/echoQueue.ts';

const def = (log: string[], over: Partial<TimelineDef<null>> = {}): TimelineDef<null> => ({
  dur: 1,
  startup: 0.1,
  recovery: 0.6,
  cues: [
    { at: 0.5, run: () => log.push('b') },
    { at: 0.1, run: () => log.push('a') },
  ],
  ...over,
});

test('cue는 시간 순서로 한 번씩만 나간다', () => {
  const log: string[] = [];
  const t = new Timeline(def(log));
  t.advance(0.05, null);
  assert.deepEqual(log, []);
  t.advance(0.05, null);
  assert.deepEqual(log, ['a']);
  t.advance(0.9, null);
  assert.deepEqual(log, ['a', 'b']);
  assert.equal(t.ended, true);
});

test('멈추면 남은 cue가 나가지 않는다', () => {
  const log: string[] = [];
  const t = new Timeline(def(log));
  t.advance(0.2, null);
  t.stop();
  t.advance(1, null);
  assert.deepEqual(log, ['a']);
});

test('cue가 동작을 멈추면 같은 프레임의 다음 cue도 나가지 않는다', () => {
  const log: string[] = [];
  const t: Timeline<null> = new Timeline(def(log, { cues: [{ at: 0, run: () => t.stop() }, { at: 0, run: () => log.push('x') }] }));
  t.advance(0.1, null);
  assert.deepEqual(log, []);
});

test('취소: 준비와 틈에는 구르기만, 후딜에는 모두 된다', () => {
  const t = new Timeline(def([], { gaps: [{ from: 0.2, to: 0.4 }] }));
  t.advance(0.05, null);
  assert.equal(t.canCancel('dodge'), true);
  assert.equal(t.canCancel('skill'), false);
  t.advance(0.1, null);
  assert.equal(t.canCancel('dodge'), false);
  t.advance(0.15, null);
  assert.equal(t.canCancel('dodge'), true);
  assert.equal(t.canCancel('jump'), false);
  t.advance(0.35, null);
  assert.equal(t.canCancel('skill'), true);
  assert.equal(t.canCancel('attack'), true);
});

test('always에 적은 취소는 언제나 된다', () => {
  const t = new Timeline(def([], { always: ['skill'] }));
  t.advance(0.3, null);
  assert.equal(t.canCancel('skill'), true);
  assert.equal(t.canCancel('attack'), false);
});

test('이동 구간 밖에서는 undefined', () => {
  const t = new Timeline(def([], { motion: [{ from: 0.1, to: 0.3, vx: 200 }] }));
  assert.equal(t.motionVx(), undefined);
  t.advance(0.2, null);
  assert.equal(t.motionVx(), 200);
  t.advance(0.2, null);
  assert.equal(t.motionVx(), undefined);
});

test('between은 타격 사이의 틈을 만든다', () => {
  const g = between([0.1, 0.3, 0.5]);
  assert.equal(g.length, 2);
  assert.ok(g[0].from > 0.1 && g[0].to < 0.3);
});

test('선입력은 0.2초 뒤에 사라진다', () => {
  const b = new InputBuffer<number>(0.2);
  b.press(0);
  b.tick(0.1);
  assert.equal(b.peek(), 0);
  b.tick(0.11);
  assert.equal(b.peek(), null);
});

test('늦은 참격은 같은 대상·출처끼리 합쳐 한 번에 나온다', () => {
  const q = new EchoQueue<string, null>();
  q.add('m1', 'rage', 10, 0.35, null);
  q.tick(0.2);
  q.add('m1', 'rage', 5, 0.35, null);
  q.add('m2', 'rage', 1, 0.35, null);
  const due = q.tick(0.16);
  assert.deepEqual(due.map((d) => [d.target, d.amount]), [['m1', 15]]);
  assert.equal(q.tick(0.2).length, 1);
  assert.equal(q.tick(1).length, 0);
});
```

- [ ] **Step 2: `package.json`의 `scripts`에 넣고 실패를 확인한다**

```json
"test": "node --experimental-strip-types --test tests/*.test.ts"
```

Run: `npm test` → Expected: `ERR_MODULE_NOT_FOUND`로 실패

- [ ] **Step 3: 구현한다**

`src/game/moves/timeline.ts`
```ts
// 동작 하나의 시간표. 전투 시간(dt)만으로 흐르므로 히트스톱·일시정지에 함께 멈춘다.
// Phaser를 모르는 순수 코드라 Node 테스트로 확인한다.

export type CancelKind = 'dodge' | 'skill' | 'attack' | 'jump';

export interface Span {
  from: number;
  to: number;
}

export interface Cue<C> {
  at: number;
  run: (c: C) => void;
}

export interface TimelineDef<C> {
  dur: number;
  /** 준비가 끝나는 시각 */
  startup: number;
  /** 후딜이 시작하는 시각 */
  recovery: number;
  cues: Cue<C>[];
  /** 타격 사이에 구르기로 끊을 수 있는 틈 */
  gaps?: Span[];
  /** 구간에 상관없이 되는 취소 */
  always?: CancelKind[];
  /** 앞쪽을 +로 하는 가로 속도 (px/초) */
  motion?: (Span & { vx: number })[];
}

export class Timeline<C> {
  readonly def: TimelineDef<C>;
  t = 0;
  ended = false;
  private readonly cues: Cue<C>[];
  private next = 0;

  constructor(def: TimelineDef<C>) {
    this.def = def;
    this.cues = [...def.cues].sort((a, b) => a.at - b.at);
  }

  advance(dt: number, c: C): void {
    if (this.ended) return;
    this.t += dt;
    while (!this.ended && this.next < this.cues.length && this.cues[this.next].at <= this.t + 1e-9) this.cues[this.next++].run(c);
    if (this.t >= this.def.dur) this.ended = true;
  }

  /** 끊는다. 남은 cue는 나가지 않는다. */
  stop(): void {
    this.ended = true;
  }

  canCancel(kind: CancelKind): boolean {
    if (this.def.always?.includes(kind) || this.t >= this.def.recovery) return true;
    if (kind !== 'dodge') return false;
    return this.t < this.def.startup || !!this.def.gaps?.some((g) => this.t >= g.from && this.t < g.to);
  }

  /** 지금 정해진 가로 속도. 이동 구간이 아니면 undefined */
  motionVx(): number | undefined {
    return this.def.motion?.find((m) => this.t >= m.from && this.t < m.to)?.vx;
  }
}

/** 타격 시점들 사이의 구르기 틈 */
export function between(hits: number[]): Span[] {
  return hits.slice(1).map((h, i) => ({ from: hits[i] + 0.04, to: h - 0.02 }));
}
```

`src/game/moves/inputBuffer.ts`
```ts
/** 선입력: 마지막으로 누른 것 하나를 잠깐 기억한다. */
export class InputBuffer<T> {
  private value: T | null = null;
  private left = 0;
  private readonly keep: number;

  constructor(keep: number) {
    this.keep = keep;
  }

  press(v: T): void {
    this.value = v;
    this.left = this.keep;
  }

  tick(dt: number): void {
    this.left -= dt;
    if (this.left <= 0) this.value = null;
  }

  peek(): T | null {
    return this.value;
  }

  clear(): void {
    this.value = null;
  }
}
```

`src/game/moves/echoQueue.ts`
```ts
export interface Echo<M, O> {
  target: M;
  src: string;
  amount: number;
  left: number;
  opts: O;
}

/** 한 박자 늦게 터지는 참격. 같은 대상·출처의 것은 먼저 걸린 것에 합쳐 한 번에 터진다. */
export class EchoQueue<M, O> {
  private list: Echo<M, O>[] = [];

  add(target: M, src: string, amount: number, delay: number, opts: O): void {
    const e = this.list.find((x) => x.target === target && x.src === src);
    if (e) e.amount += amount;
    else this.list.push({ target, src, amount, left: delay, opts });
  }

  /** 시간을 흘리고, 터질 것들을 빼서 돌려준다. */
  tick(dt: number): Echo<M, O>[] {
    for (const e of this.list) e.left -= dt;
    const due = this.list.filter((e) => e.left <= 0);
    if (due.length) this.list = this.list.filter((e) => e.left > 0);
    return due;
  }
}
```

- [ ] **Step 4:** Run: `npm test` → Expected: `pass 9`, `fail 0`. Run: `npm run typecheck` → 오류 없음
- [ ] **Step 5:** `git add package.json tests src/game/moves && git commit -m "Add move timeline core: cues, cancels, input buffer, delayed cuts"`

---

### Task 2: 히트스톱이 모든 것을 멈춘다

**Files:** Modify `src/game/battleScene.ts` (`init`, `update`, `cleanup`)

**Interfaces:** Produces: `BattleScene.freeze(on: boolean)` (private)

- [ ] **Step 1: 메서드를 넣는다** (`togglePause` 위)

```ts
  /** 히트스톱: 이펙트의 트윈·타이머·애니메이션도 몸과 함께 멈춘다. anims는 게임 전체가 함께 쓰므로 나갈 때 꼭 푼다. */
  private freeze(on: boolean): void {
    const k = on ? 0 : 1;
    if (this.tweens.timeScale === k) return;
    this.tweens.timeScale = k;
    this.time.timeScale = k;
    this.anims.globalTimeScale = k;
  }
```

- [ ] **Step 2: 부른다.** `update`의 히트스톱 블록에서 `physics.pause()` 줄 다음에 `this.freeze(true);`, 블록 바로 뒤 `physics.resume()` 줄 다음에 `this.freeze(false);`. `cleanup`의 첫 줄과 `finish`/`fail`로 `ended`가 되어 일찍 돌아가는 `if (this.ended)` 블록 첫 줄에 `this.freeze(false);`를 넣는다.
- [ ] **Step 3: 브라우저로 확인한다** (`docs/ROADMAP.md`의 테스트 요령). 전투에서 `b.tweens.add({targets: o, v: 1, duration: 1000})`을 걸고 `b.fx.stop(0.2)` 뒤 10프레임을 돌린다. `o.v`가 첫 1프레임 뒤로 그대로여야 한다. 20프레임 더 돌리면 다시 늘어나야 한다. 히트스톱 중에 전투를 나간 뒤 `game.anims.globalTimeScale === 1`이어야 한다.
- [ ] **Step 4:** `npm run typecheck` 통과 후 `git commit -am "Freeze tweens, timers and animations during hitstop"`

---

### Task 3: 동작 실행기와 도객 평타

**Files:**
- Create: `src/game/moves/types.ts`, `src/game/moves/run.ts`, `src/game/moves/dao/basic.ts`
- Modify: `src/game/player2d.ts`, `src/game/battleScene.ts` (`damagePlayer`), `src/game/combat/index.ts`, `src/game/tutorial.ts` (`startTrial`)

**Interfaces:**
- Consumes: Task 1의 `Timeline`, `InputBuffer`
- Produces: `MoveCtx {b, p}`, `MoveDef`, `MoveRun {def, src, tl}`, `updateMove(b, dt)`, `Player.move`, `Player.startMove(def, src)`, `Player.endMove()`, `Player.attackBuf`, `Player.skillBuf`, `DAO_BASICS: MoveDef[]`, `DAO_AIR`, `DAO_CROUCH`, `DAO_CLEAVE`

- [ ] **Step 1: `types.ts`**

```ts
import type { BattleScene } from '../battleScene';
import type { Player } from '../player2d';
import { Timeline, type TimelineDef } from './timeline';

export interface MoveCtx {
  b: BattleScene;
  p: Player;
}

/** 동작 하나의 전부: 시간표 + 자세 + 이동 + 타격·이펙트(cues) */
export interface MoveDef extends TimelineDef<MoveCtx> {
  id: string;
  /** 칸을 직접 고르는 시트와, t초에 보일 칸 */
  tex?: string;
  frame?: (t: number) => number;
  /** 시트가 없는 동작의 애니메이션 이름 */
  anim?: string;
  /** 공중에서도 시트와 이동 구간을 쓴다 */
  air?: boolean;
  /** 평타: 도중에 방향을 바꿀 수 있고 이동 속도가 줄지 않는다 */
  basic?: boolean;
  /** 평타 연계 단계 */
  step?: number;
  /** 맞았을 때. 없으면 끊기고 밀린다. hold: 밀리지만 안 끊긴다. armor: 후딜 전까지 피해만 받는다 */
  poise?: 'hold' | 'armor';
  /** 도중의 걷기 속도 배율 (기본 0.4, 평타 1) */
  walk?: number;
}

/** 진행 중인 동작 */
export class MoveRun {
  readonly tl: Timeline<MoveCtx>;

  constructor(
    readonly def: MoveDef,
    readonly src: string,
  ) {
    this.tl = new Timeline(def);
  }

  get armored(): boolean {
    return this.def.poise === 'armor' && this.tl.t < this.def.recovery;
  }
}
```

- [ ] **Step 2: `run.ts`**

```ts
import type { BattleScene } from '../battleScene';

/** 진행 중인 동작을 dt만큼 흘린다. 피해는 이 동작을 부른 스킬의 것으로 센다. */
export function updateMove(b: BattleScene, dt: number): void {
  const p = b.player;
  const mv = p.move;
  if (!mv) return;
  if (p.dead) {
    p.endMove();
    return;
  }
  b.withSource(mv.src, () => mv.tl.advance(dt, { b, p }));
  // cue가 다른 동작을 시작했을 수 있다.
  if (mv.tl.ended && p.move === mv) p.move = null;
}
```

- [ ] **Step 3: `player2d.ts`에 상태를 넣는다**

```ts
  /** 타임라인으로 도는 동작 (옮긴 직업). 옮기지 않은 직업은 action을 쓴다. */
  move: MoveRun | null = null;
  /** 미리 눌러 둔 스킬 슬롯과 평타 */
  readonly skillBuf = new InputBuffer<number>(0.2);
  readonly attackBuf = new InputBuffer<true>(0.2);

  startMove(def: MoveDef, src: string): void {
    this.endMove();
    this.action = null;
    this.move = new MoveRun(def, src);
  }

  /** 동작을 끊는다. 아직 안 나간 타격은 나가지 않는다. */
  endMove(): void {
    this.move?.tl.stop();
    this.move = null;
  }
```

같은 파일의 나머지 수정:
- `startAction`, `swapWeapon`, `startHover`, `startDodge` 첫 줄에 `this.endMove();`
- `updateTimers`: `this.skillBuf.tick(dt); this.attackBuf.tick(dt);`
- `tryDodge`: `this.dodgeBuf = 0;` 바로 앞에 `if (this.move && !this.move.tl.canCancel('dodge')) return false;` (선입력이 남아 틈이 오면 구른다)
- `knockback` 첫 줄: `if (this.move?.armored) return;`

- [ ] **Step 4: `updateMovement`를 고친다**

```ts
    const mv = this.move;
    const lockFacing = (this.action !== null && !BASIC_ACTIONS.has(this.action.kind)) || (mv !== null && !mv.def.basic) || this.charge >= 0;
```
```ts
    this.crouching = this.grounded && input.isDown('down') && !this.action && !mv;
```
속도 배율의 `else if` 뒤에 잇는다:
```ts
    else if (mv && this.grounded) speed *= mv.def.walk ?? (mv.def.basic ? 1 : 0.4);
```
`if (this.hurtTimer > 0.15)` 앞에 정해진 이동을 둔다. 공중에서는 `air` 동작만 받으므로 공중 관성은 그대로다:
```ts
    const root = mv && (this.grounded || mv.def.air) ? mv.tl.motionVx() : undefined;
    if (root !== undefined) {
      // 동작에 정해진 이동. 같은 쪽으로 걷고 있었다면 더 빠른 쪽을 쓴다.
      body.setVelocityX(this.facing * (root < 0 ? root : Math.max(root, wish === this.facing ? speed : 0)));
    } else if (this.hurtTimer > 0.15) {
```
점프 조건과 실행:
```ts
    if (this.jumpBuf > 0 && !this.guarding && (!mv || mv.tl.canCancel('jump'))) {
```
이 블록 안에서 `body.setVelocityY(JUMP_V)`로 땅에서 뛰는 곳과 더블 점프하는 곳 바로 앞에 `if (mv && mv.def.poise !== 'hold') this.endMove();`를 넣는다 (혈월을 모으는 중의 점프는 끊지 않는다).

- [ ] **Step 5: `animate`에 가지를 넣는다** (`hurtTimer > 0.2` 가지 바로 뒤)

```ts
    else if (this.move) {
      const { def, tl } = this.move;
      if (def.tex && def.frame && (this.grounded || def.air)) {
        s.anims.stop();
        s.setTexture(def.tex, def.frame(tl.t));
        this.posed = true;
        swordPose = true;
        this.lastSwordStep = def.step ?? 0;
        this.lastComboWeapon = 'dao';
        this.lastSwordAt = this.scene.time.now;
      } else {
        // 같은 동작 안에서는 처음부터 다시 틀지 않는다.
        const base = def.anim ?? 'hero-jump-attack';
        if (this.lastAnimMove !== this.move) this.posed = true;
        this.play(base);
      }
      this.lastAnimMove = this.move;
    }
```
필드 `private lastAnimMove: MoveRun | null = null;`를 더한다.

- [ ] **Step 6: `battleScene.damagePlayer`.** `p.hurtTimer = 0.35;`부터 `knockback` 줄까지를 바꾼다.

```ts
    // 강인한 동작은 피해만 받는다. 유지되는 동작(혈월 모으기)은 밀리지만 끊기지 않는다.
    const armored = !!p.move?.armored;
    p.hurtTimer = armored ? 0 : 0.35;
    // 맞으면 잠깐 무적이 되어 연속으로 맞지 않는다.
    p.invuln = 0.7;
    if (!armored) {
      if (p.move?.def.poise !== 'hold') p.endMove();
      p.action = null;
      p.charge = -1;
      if (!p.guarding) p.knockback(src.x, 150);
    }
```
`tutorial.ts`의 `startTrial`에서 `p.action = null;` 앞에 `p.endMove();`.

- [ ] **Step 7: `dao/basic.ts`를 만든다.** 이펙트와 판정은 `combat/basic.ts`의 `comboSlash`에서 옮긴다. `case 1`~`case 4`와 `default`의 본문을 그대로 `cut(b, n, index)`에 두고 다음만 바꾼다: `p.body.setVelocityX(...)` 줄을 모두 지운다, `case 4`의 `b.time.delayedCall(50, …)` 줄을 지우고 아래 0.27초 cue로 옮긴다, `sword` 변수와 `if (sword) {…}` 블록을 지운다, `n`은 인자로 받는다.

```ts
// 도객 평타: 1 올려 베기 → 2 내려 베기 → 3 엇갈려 두 번 → 4 크게 → 5 회전 세 번. 공중·앉아 베기, 차징 횡베기도 여기 있다.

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
```
`cut` 첫 줄: `const { base, color } = swing(b); const dmg = base * DPS_COMP;`

나머지 셋은 `performHit`의 `airSlash`, `crouchSlash`, `cleave` 본문을 cue로 옮긴다. `base * … * mul`은 `swing(b).base * …`로, `cleave`의 `base * (1.1 + 1.4 * c)`는 도 배율이 없었으므로 `b.weaponBase() * (1.1 + 1.4 * c)`로 쓴다.
```ts
const plain = (id: string, dur: number, at: number, anim: string, run: (c: MoveCtx) => void, basic = true): MoveDef => ({
  id, dur, startup: at, recovery: at + 0.1, always: ALWAYS, basic, anim, cues: [{ at, run }],
});
export const DAO_AIR = plain('dao_air', 0.32, 0.1, 'hero-jump-attack', ({ b }) => airCut(b));
export const DAO_CROUCH = plain('dao_crouch', 0.28, 0.08, 'hero-crouch-slash', ({ b }) => crouchCut(b));
export const DAO_CLEAVE = plain('dao_cleave', 0.45, 0.15, 'hero-attack', ({ b }) => cleaveCut(b, combatState.cleaveCharge), false);
```

- [ ] **Step 8: `combat/index.ts`를 잇는다**

`updatePlayerCombat` 첫 `return` 앞에 `updateMove(b, dt);`를 둔다 (궁극기 `lock` 중에도 자세가 흘러야 한다). 이어서:
```ts
  if (input.pressed('attack')) p.attackBuf.press(true);
```
```ts
  const wantGuard = p.isMelee && input.isDown('guard') && !p.action && (!p.move || p.move.tl.canCancel('attack')) && p.dodgeTime <= 0 && p.grounded;
  if (wantGuard && !p.guarding) {
    p.endMove();
    p.parryTimer = 0.22 + p.derived.passive.parryWindow;
  }
```
```ts
  const free = !p.action && (!p.move || p.move.tl.canCancel('attack')) && !p.guarding && p.dodgeTime <= 0;
  const attack = input.pressed('attack') || input.isDown('attack') || (type === 'dao' && p.attackBuf.peek() === true);
```
`case 'dao'`를 `case 'sword'`에서 떼어 낸다. 검의 `case`에는 도 분기를 지운 나머지를 남긴다.
```ts
    case 'dao':
      if (p.charge >= 0) {
        p.charge += dt;
        if (!input.isDown('special')) {
          combatState.cleaveCharge = Math.min(p.charge, 1);
          p.charge = -1;
          p.startMove(DAO_CLEAVE, 'special');
        }
      } else if (free && attack) {
        p.attackBuf.clear();
        if (!p.grounded) {
          p.resetCombo();
          p.startMove(DAO_AIR, 'basic');
        } else if (p.crouching) {
          p.resetCombo();
          p.startMove(DAO_CROUCH, 'basic');
        } else {
          const n = p.nextCombo();
          comboPop(b, n);
          p.startMove(DAO_BASICS[n - 1], 'basic');
        }
      } else if (free && input.pressed('special')) {
        p.endMove();
        p.charge = 0;
      }
      break;
```
앉아 베기를 이어 칠 수 있도록 `updateMovement`의 `crouching`은 `(!mv || mv.def.id === 'dao_crouch')`로 쓴다.

- [ ] **Step 9: 확인한다.** `npm test`, `npm run typecheck`. 브라우저(도 장착, 수련장)에서 `r`을 누르고 있으면 `p.move.def.id`가 `dao_basic_1` → `5` → `1`로 돌고 한 바퀴가 1.86초±0.1초(히트스톱 제외)다. 5단 첫 타 직후 구르면 남은 두 타의 피해가 없다. 달리며 치면 이동 속도가 줄지 않는다. 점프 중 반대 방향키를 눌러도 관성이 남는다. 평타 도중 `Tab`으로 바로 교체된다. 검의 평타와 스킬은 전과 같다.
- [ ] **Step 10:** `git add -A src && git commit -m "Run dao basic attacks on the move timeline"`

---

### Task 4: 도객 스킬 5개, 늦은 참격, 선입력, 설명 수치

**Files:**
- Create: `src/data/skillPower.ts`, `src/game/moves/echoes.ts`, `src/game/moves/dao/skills.ts`, `src/game/moves/index.ts`
- Modify: `src/data/skills.ts`, `src/game/combat/skills.ts`, `src/game/combat/index.ts`, `src/game/battleScene.ts`

**Interfaces:**
- Consumes: `MoveDef`, `MoveCtx`, `Player.startMove`, `EchoQueue`, `between`
- Produces: `DAO_POWER`, `pcts(xs)`, `total(xs)`, `Echoes.mark(m, base, delay, opts?)`, `Echoes.onHit(m, base)`, `Echoes.update(dt)`, `BattleScene.echoes`, `SKILL_MOVES: Record<string, MoveDef>`

- [ ] **Step 1: `skillPower.ts`**

```ts
/** 스킬 계수 (힘의 배수). 전투 코드와 스킬 설명이 함께 쓴다. */
export const DAO_POWER = {
  crescent: [0.7, 0.7, 0.8],
  skyfall: [0.8, 2.0],
  hamstring: [0.5, 0.5, 0.5],
  hamstringLate: 0.5,
  /** 월영: 준 피해 중 그림자가 한 번 더 베는 비율 */
  shadow: 0.25,
  iai: 1.0,
  iaiBursts: 4,
  moonstorm: 3.5,
  heavenfall: 9,
};

export const pct = (x: number): string => `${Math.round(x * 100)}%`;
export const pcts = (xs: number[]): string => xs.map(pct).join('·');
export const total = (xs: number[]): string => pct(xs.reduce((a, b) => a + b, 0));
```

- [ ] **Step 2: `data/skills.ts`의 도 설명을 계수에서 만든다.** `dao_rage`의 `name`은 `'월영'`, `short`는 `'월영'`이다.

```ts
// dao_crescent
desc: `[만월] 파고들며 앞뒤로 크게 휘두른 뒤 둥근 달을 그리며 마무리한다. 힘의 ${pcts(DAO_POWER.crescent)} 피해(총 ${total(DAO_POWER.crescent)}).`,
// dao_skyfall
desc: `[낙월] 뛰어오르며 올려 베고, 달이 떨어지듯 내려찍는다. 힘의 ${pcts(DAO_POWER.skyfall)} 피해(총 ${total(DAO_POWER.skyfall)}). 내려찍기는 1초 기절.`,
// dao_hamstring
desc: `[연환각] 바닥을 쓸 듯 낮게 세 번 파고들며 벤다. 힘의 ${pcts(DAO_POWER.hamstring)} 피해. 한 박자 뒤 벤 자리가 터지며 ${pct(DAO_POWER.hamstringLate)} 피해를 더 준다(총 ${total([...DAO_POWER.hamstring, DAO_POWER.hamstringLate])}). 4초 동안 이동속도를 50% 낮춘다.`,
// dao_rage
desc: `10초 동안 달그림자가 따라 벤다. 도로 준 피해의 ${pct(DAO_POWER.shadow)}가 한 박자 뒤 한 번 더 들어가고, 이동속도가 20% 증가한다. (이동속도 상한 없음)`,
// dao_iai
desc: `눈 깜짝할 사이에 앞으로 돌진하며 경로의 적을 벤다(힘의 ${pct(DAO_POWER.iai)}). 칼을 거두는 순간 지나온 길이 ${DAO_POWER.iaiBursts}번 터진다(각 ${pct(DAO_POWER.iai)}, 총 ${pct(DAO_POWER.iai * (1 + DAO_POWER.iaiBursts))}). 돌진하는 동안은 맞지 않고, 칼을 거둘 때까지 밀려나지 않는다.`,
// dao_moon_storm
desc: `거대한 초승달 참격 6개를 앞뒤로 번갈아 날린다. 참격은 화면 끝까지 날아가며 닿는 적마다 힘의 ${pct(DAO_POWER.moonstorm)} 피해. 참격 사이에 구르기로 끊을 수 있다.`,
// dao_heaven_fall
desc: `하늘 높이 뛰어올라 내려찍는다. 땅이 양옆으로 갈라지며 화면 안 땅 위의 모든 적에게 힘의 ${pct(DAO_POWER.heavenfall)} 피해, 2초 기절.`,
```

- [ ] **Step 3: `echoes.ts`**

```ts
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
```
`battleScene.ts`: 필드 `echoes!: Echoes;`, `create`에서 `this.hazards` 앞에 `this.echoes = new Echoes(this);`, `update`에서 `updatePlayerCombat` 다음 줄에 `this.echoes.update(dt);`, `hitMonster`에서 `this.training?.record(…)` 다음 줄에 `this.echoes.onHit(m, base);`.

- [ ] **Step 4: `dao/skills.ts`.** 시간은 `DAO_SKILL_TIMING`의 시트와 맞춘다. 이펙트 본문은 옮겨 온다: `crescentCut`·`skyfallCut`·`hamstringCut`은 `combat/hits.ts` `performHit`의 `crescent`·`skyfall`·`hamstring` 본문, `iaiDash`·`iaiBurst`는 `performIai`·`iaiAftershock`, `rageBurst`는 `combat/skills.ts` `dao_rage`의 `delayedCall` 콜백 본문이다. 옮길 때 `setVelocityX` 줄을 지우고, 피해 계수를 `DAO_POWER`로 바꾼다.

```ts
const pose = (name: DaoSkill): Pick<MoveDef, 'tex' | 'frame'> => ({ tex: daoSkillTexKey(name), frame: (t) => daoSkillFrameAt(name, t) });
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
let path: { x0: number; len: number; y: number } | null = null;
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
```
본문의 세부:
- `skyfallCut(b, 1)`에서 `p.body.setVelocityY(520)`을 지운다. `skyfallCut(b, 0)`의 `if (p.grounded) p.body.setVelocityY(-260)`은 남긴다.
- `hamstringCut(b, 2)`는 `box` 대신 같은 사각형 안의 적을 돌며 `hitMonster` 뒤 `b.echoes.mark(m, b.skillBase({ str: DAO_POWER.hamstringLate }), 0.45)`를 건다.
- `iaiBurst(b, path, i, last)`는 `iaiAftershock`의 `index`를 `i + 1`로, `last`를 인자로 쓰고 `iaiPath = null`을 지운다.
- 월영은 달빛이므로 `rageBurst`의 `0xff5a3a`·`0xff3a1a`는 `0x9a7aff`로, `PAL.flame`·`PAL.crimson`은 `PAL.violet`·`PAL.moon`으로, `b.fx.boom`의 `'fire'`는 `'dark'`로 바꾼다. `battleScene.ts`의 `BUFF_COLOR.rage`도 `0x9a7aff`로 바꾼다.
- `castCircle`은 `combat/skills.ts`에서 `combat/shared.ts`로 옮겨 export한다 (서로 import하는 고리를 막는다).

- [ ] **Step 5: `moves/index.ts`와 시전**

```ts
import { DAO_SKILLS } from './dao/skills';
import type { MoveDef } from './types';

/** 타임라인으로 옮긴 스킬 */
export const SKILL_MOVES: Record<string, MoveDef> = { ...DAO_SKILLS };
```
`combat/skills.ts`의 `castSkill` 첫머리에 넣고, `dao_*` `case` 다섯 개를 지운다.
```ts
  const move = SKILL_MOVES[skill.id];
  if (move) {
    if (skill.tier) ultOpening(b, skill.id);
    p.startMove(move, skill.id);
    return;
  }
```
`ultimates/index.ts`에서 `castUltimate`의 `aura`부터 `flutter`까지를 `export function ultOpening(b: BattleScene, id: string): void`로 떼고 `castUltimate`가 부른다.

`combat/index.ts`의 슬롯 반복문을 바꾼다.
```ts
  for (let i = 0; i < SLOT_ACTIONS.length; i++) if (input.pressed(SLOT_ACTIONS[i])) p.skillBuf.press(i);
  const slot = p.skillBuf.peek();
  if (slot === null) return;
  const skill = p.weapon.slots[slot];
  // 동작·구르기·재사용 대기가 0.2초 안에 끝나면 이어서 나간다.
  const wait = p.dodgeTime > 0 || (p.move && !p.move.tl.canCancel('skill')) || (skill && (p.cooldowns.get(skill.id) ?? 0) > 0);
  if (wait) return;
  p.skillBuf.clear();
  tryCast(b, skill, slot);
```
`Player.swapWeapon`과 `nextSkillPage`에 `this.skillBuf.clear();`를 넣는다 (바꾼 무기의 다른 스킬이 나가지 않게).

- [ ] **Step 6: 확인한다.** `npm test`, `npm run typecheck`. 수련장(치명타 끔: `p.derived.passive.critBonus = -10`)에서 스킬마다 한 번 쓰고 표의 총 피해 ÷ (힘 × 강화 배율)을 본다: 초승달 2.2, 낙월 2.8, 발목 2.0, 발도 5.0 (±1%). 월영을 켠 초승달은 초승달 2.2 + 월영 0.55다. 발목 셋째 타 뒤 굴러도 늦은 참격은 터지고, 첫 타 뒤 구르면 안 터진다. 발도 도중 `b.damagePlayer(1, {x: p.x + 20, melee: true})`를 불러도 네 번 다 터진다. 초승달 도중 0.15초 남기고 누른 낙월이 이어서 나간다. 이동 거리와 화면은 스크린샷으로 본다.
- [ ] **Step 7:** `git add -A src && git commit -m "Move dao skills to the timeline with delayed cuts and input buffering"`

---

### Task 5: 도객 궁극기 3개

**Files:**
- Create: `src/game/moves/dao/ultimates.ts`
- Modify: `src/game/moves/index.ts`, `src/game/ultimates/dao.ts`, `src/game/ultimates/index.ts`

**Interfaces:**
- Consumes: `SKILL_MOVES`, `ultOpening`, `Echoes.mark`
- Produces: `DAO_ULTIMATES: Record<string, MoveDef>`, `BLOOD_CHARGE`, `BLOOD_STRIKE`

- [ ] **Step 1: `dao/ultimates.ts`.** `stormCut(b, i)`는 `moonStorm`의 `later` 콜백 본문 (`str: 3.5` → `DAO_POWER.moonstorm`). `fallImpact(b)`는 `heavenFall`의 640ms 콜백 본문이고 마지막 `for (const m of onScreen(b))` 반복문만 아래처럼 바꾼다. 갈라지는 땅의 `later(b, d * 0.9, …)`는 이미 터진 이펙트의 여운이라 그대로 둔다.

```ts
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
```
`fallImpact`의 피해:
```ts
  for (const m of onScreen(b)) {
    if (m.body.bottom < FLOOR_Y - 70) continue;
    // 갈라지는 땅이 닿는 순간에 맞는다.
    b.echoes.mark(m, b.skillBase({ str: DAO_POWER.heavenfall }), Math.abs(m.x - p.x) * 0.0009, { stun: 2, knock: 60 });
  }
```
`pose`는 `dao/skills.ts`에서 export한다. `SKILL_MOVES`에 `...DAO_ULTIMATES`를 더한다.

- [ ] **Step 2: `bloodMoon`을 잇는다** (`ultimates/dao.ts`). `p.holdMotion = 'bloodcharge'; p.holdT = 0;`은 `p.startMove(BLOOD_CHARGE, 'dao_blood_moon');`으로, `p.startAction('iai', 99, []); p.action!.motion = 'bloodstrike'; p.holdMotion = undefined;`는 `p.startMove(BLOOD_STRIKE, 'dao_blood_moon');`으로, `cleanup`의 `p.action = null; p.holdMotion = undefined;`는 `p.endMove();`로 바꾼다. 수치와 게이지는 건드리지 않는다. `moonStorm`과 `heavenFall`은 지우고 `ULTIMATES` 표에서도 뺀다.
- [ ] **Step 3: 확인한다.** `npm test`, `npm run typecheck`. 월하 폭풍참 셋째 참격 뒤 구르면 검기가 정확히 3개다. 여섯 번 다 쓰면 6개다. 천붕은 허수아비에 힘 900%(±1%)가 한 번 들어간다. 혈월 발도는 `b.keys.down.add('slot8')`로 2초 모았다 떼면 4칸 분량(3+3+4+4=14타)이 나가고, 모으는 중 걷기·점프가 되고 맞아도 풀리지 않으며, 끝나면 `p.move === null`, `b.ult === null`이다.
- [ ] **Step 4:** `git add -A src && git commit -m "Move dao ultimates to the timeline"`

---

### Task 6: 옛 도객 코드 정리, 문서, PR

**Files:** Modify `src/game/player2d.ts`, `src/game/combat/{basic,hits,skills}.ts`, `src/game/swordMotion/daoMotions.ts`, `docs/GDD.md`, `docs/ROADMAP.md`

- [ ] **Step 1: 지운다.** `ActionKind`의 `cleave`·`crescent`·`skyfall`·`hamstring`·`iai`와 그 `MOVES`·`SWINGS`·`performHit` 항목, `comboSlash`, `DAO_DPS_COMP`, `performIai`·`iaiAftershock`·`iaiPath`, `Player.holdMotion`·`holdT`, `animate`의 도 가지 셋(스킬, 평타, `holdMotion`), `DAO_AIRBORNE`, `DAO_SKILL_TIMING`. `airSlash`·`crouchSlash`는 검이 쓰므로 남긴다.
- [ ] **Step 2: 남은 것이 없는지 본다.** Run: `grep -rnE "holdMotion|comboSlash|DAO_SKILL_TIMING|DAO_AIRBORNE|iaiPath" src` → 결과 없음. Run: `grep -rn "setVelocityX\|delayedCall" src/game/moves` → 결과 없음
- [ ] **Step 3: 문서.** GDD 5장에 스펙 2장의 공통 규칙 표를 넣고, 도객 스킬과 5.4의 월하 폭풍참·천붕 줄을 스펙 4장대로 고친다. ROADMAP에 이 PR과 남은 순서(검사 → 궁수·총잡이 → 마법사)를 적고, #66을 머지됨으로 적는다.
- [ ] **Step 4: 전체 확인.** `npm test`와 `npm run build`를 함께 돌린다. 브라우저에서 다섯 직업을 한 번씩 써 보고 콘솔 오류 0을 확인한다. 테스트 세이브를 되돌리고 연 탭을 닫는다.
- [ ] **Step 5: PR.** 커밋하고 푸시한 뒤 `gh pr create`. 본문에 바뀐 규칙, 내가 정한 수치, 확인한 것과 확인하지 못한 것(실제 손맛)을 적는다. 머지하지 않는다.
