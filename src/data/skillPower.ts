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
