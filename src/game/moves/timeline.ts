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
