import { ReflectionEntry } from '../types/models';
import { daysBetweenDateKeys, toDateKey } from './dateUtils';

/**
 * Computes strictly factual, non-judgmental observation signs for the staff list.
 * Never outputs scores, warning levels, diagnoses, or child-to-child comparisons.
 */
export function computeFactualSigns(
  entries: ReflectionEntry[],
  now: Date = new Date()
): string[] {
  if (entries.length === 0) {
    return ['まだ記録なし'];
  }

  const sorted = [...entries].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  const todayKey = toDateKey(now);
  const latest = sorted[0];
  const signs: string[] = [];

  const daysSinceLatest = daysBetweenDateKeys(latest.dateKey, todayKey);
  if (daysSinceLatest >= 3) {
    signs.push(`${daysSinceLatest}日記録なし`);
  }

  // Last 7 days entries (inclusive of today)
  const recent = sorted.filter((e) => {
    const diff = daysBetweenDateKeys(e.dateKey, todayKey);
    return diff >= 0 && diff <= 6;
  });

  if (recent.length >= 2) {
    const weatherCounts = new Map<string, number>();
    for (const entry of recent) {
      for (const w of entry.weathers) {
        weatherCounts.set(w, (weatherCounts.get(w) ?? 0) + 1);
      }
    }
    const targetWeathers = ['あめ', 'くもり', 'かみなり', 'きり', 'はれ'];
    for (const w of targetWeathers) {
      const count = weatherCounts.get(w) ?? 0;
      if (count >= 2 && count * 2 >= recent.length) {
        signs.push(`今週は${w}が多め（${recent.length}件中${count}件）`);
        break;
      }
    }
  }

  // Check if recent 3 entries share a feeling word
  if (sorted.length >= 3) {
    const lastThree = sorted.slice(0, 3);
    const feelingFreq = new Map<string, number>();
    for (const entry of lastThree) {
      const unique = new Set(entry.feelings);
      unique.forEach((f) => feelingFreq.set(f, (feelingFreq.get(f) ?? 0) + 1));
    }
    for (const [feeling, count] of feelingFreq.entries()) {
      if (count >= 3) {
        signs.push(`直近の記録に「${feeling}」が続く`);
        break;
      }
    }
  }

  // Check if recent 7 days include a help/show note or meaningful tag
  const hasHelpRequest = recent.some(
    (e) =>
      e.helpOrShowNote.trim().length > 0 ||
      e.helpOrShowTags.some((t) => t !== 'いまはとくにない')
  );
  if (hasHelpRequest) {
    signs.push('「助けてほしいこと・見せたいもの」の記入あり');
  }

  if (signs.length === 0) {
    signs.push(`直近7日の記録：${recent.length}件`);
  }

  return signs.slice(0, 3);
}
