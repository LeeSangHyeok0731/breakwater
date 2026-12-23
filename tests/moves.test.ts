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
