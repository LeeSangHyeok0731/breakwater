import { DAO_SKILLS } from './dao/skills';
import { DAO_ULTIMATES } from './dao/ultimates';
import type { MoveDef } from './types';

/** 타임라인으로 옮긴 스킬 */
export const SKILL_MOVES: Record<string, MoveDef> = { ...DAO_SKILLS, ...DAO_ULTIMATES };
