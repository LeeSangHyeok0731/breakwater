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
