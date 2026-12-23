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
