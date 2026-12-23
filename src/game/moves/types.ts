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
  /** 앉은 채로 하는 동작 */
  crouch?: boolean;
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
