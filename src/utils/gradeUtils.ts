import type { ChildProfile } from '../types/models';

const SCHOOL_LADDER: string[] = [
  '小学1年',
  '小学2年',
  '小学3年',
  '小学4年',
  '小学5年',
  '小学6年',
  '中学1年',
  '中学2年',
  '中学3年',
  '高校1年',
  '高校2年',
  '高校3年',
  '成人',
];

// Full 19-step ladder: 0..5 = preschool age 0..5, 6..17 = 小学1年..高校3年, 18 = 成人
const MAX_LADDER_INDEX = 18;

/**
 * Returns the Japanese fiscal year (starts April 1).
 * Jan-Mar belong to the previous calendar year's fiscal year.
 */
export function getFiscalYear(date: Date = new Date()): number {
  return date.getMonth() + 1 >= 4 ? date.getFullYear() : date.getFullYear() - 1;
}

function getBaseLadderIndex(gradeLabel: string, preschoolAge?: number): number | null {
  if (gradeLabel === '未就学児') {
    if (typeof preschoolAge === 'number' && Number.isInteger(preschoolAge)) {
      return Math.min(5, Math.max(0, preschoolAge));
    }
    return null;
  }
  const schoolIdx = SCHOOL_LADDER.indexOf(gradeLabel);
  if (schoolIdx >= 0) {
    return 6 + schoolIdx;
  }
  return null;
}

function formatLadderIndex(index: number): string {
  const clamped = Math.min(MAX_LADDER_INDEX, Math.max(0, index));
  if (clamped <= 5) {
    return `未就学児（${clamped}歳）`;
  }
  return SCHOOL_LADDER[clamped - 6] ?? '成人';
}

/**
 * Computes the child's current grade or preschool age automatically rolled over on April 1.
 * - Preschool ages 0..5 increment each April 1 and become 小学1年 at age 6
 * - 小学1年..小学6年 -> 中学1年..中学3年 -> 高校1年..高校3年 -> 成人
 */
export function getCurrentGradeLabel(
  child: Pick<ChildProfile, 'gradeLabel' | 'preschoolAge' | 'gradeBaseFiscalYear' | 'createdAt'>,
  now: Date = new Date()
): string {
  const trimmed = child.gradeLabel.trim();
  if (!trimmed) return '';

  const baseIdx = getBaseLadderIndex(trimmed, child.preschoolAge);
  if (baseIdx === null) {
    return trimmed;
  }

  let baseFY = child.gradeBaseFiscalYear;
  if (typeof baseFY !== 'number' || !Number.isFinite(baseFY)) {
    const created = new Date(child.createdAt);
    baseFY = Number.isNaN(created.getTime()) ? getFiscalYear(now) : getFiscalYear(created);
  }

  const yearsElapsed = Math.max(0, getFiscalYear(now) - baseFY);
  return formatLadderIndex(baseIdx + yearsElapsed);
}

/**
 * Returns the rolled-over gradeLabel and preschoolAge for prefilling the edit form.
 */
export function getCurrentGradeState(
  child: Pick<ChildProfile, 'gradeLabel' | 'preschoolAge' | 'gradeBaseFiscalYear' | 'createdAt'>,
  now: Date = new Date()
): { gradeLabel: string; preschoolAge?: number } {
  const currentLabel = getCurrentGradeLabel(child, now);
  const match = /^未就学児（([0-5])歳）$/.exec(currentLabel);
  if (match) {
    return { gradeLabel: '未就学児', preschoolAge: Number(match[1]) };
  }
  return { gradeLabel: currentLabel };
}
