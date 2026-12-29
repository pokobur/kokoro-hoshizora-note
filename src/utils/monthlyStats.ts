import {
  BUILTIN_FEELING_SET,
  getFeelingColor,
  getFeelingEmoji,
  WEATHER_OPTIONS,
} from '../data/options';
import { ChildProfile, ReflectionEntry } from '../types/models';
import { getDaysInMonth, getPrevMonthKey, pad2 } from './dateUtils';

export interface WeatherCountStat {
  id: string;
  label: string;
  emoji: string;
  color: string;
  count: number;
  prevCount: number;
  share: number;
}

export interface FeelingCountStat {
  label: string;
  emoji: string;
  color: string;
  count: number;
  isCustom: boolean;
}

export interface SceneFeelingMatrix {
  scenes: string[];
  feelings: string[];
  counts: Record<string, Record<string, number>>;
  maxCount: number;
}

export interface DailyWeatherPoint {
  day: number;
  dateKey: string;
  entries: ReflectionEntry[];
  weathers: string[];
}

export interface MonthlySummaryData {
  monthKey: string;
  prevMonthKey: string;
  daysInMonth: number;
  totalCount: number;
  recordedDaysCount: number;
  prevTotalCount: number;
  prevRecordedDaysCount: number;
  depthCounts: { light: number; normal: number; deep: number };
  weatherCounts: WeatherCountStat[];
  feelingCounts: FeelingCountStat[];
  sceneCounts: Array<{ label: string; count: number }>;
  sceneFeelingMatrix: SceneFeelingMatrix;
  dailyTimeline: DailyWeatherPoint[];
}

/**
 * Pure numerical aggregation for a child's monthly summary.
 * Contains zero interpretive statements or advice.
 */
export function computeMonthlySummary(
  allEntries: ReflectionEntry[],
  child: ChildProfile,
  monthKey: string
): MonthlySummaryData {
  const prevMonthKey = getPrevMonthKey(monthKey);
  const daysInMonth = getDaysInMonth(monthKey);

  const monthEntries = allEntries.filter(
    (e) => e.childId === child.id && e.dateKey.startsWith(monthKey)
  );
  const prevEntries = allEntries.filter(
    (e) => e.childId === child.id && e.dateKey.startsWith(prevMonthKey)
  );

  const recordedDaysSet = new Set(monthEntries.map((e) => e.dateKey));
  const prevRecordedDaysSet = new Set(prevEntries.map((e) => e.dateKey));

  const depthCounts = { light: 0, normal: 0, deep: 0 };
  for (const e of monthEntries) {
    depthCounts[e.depth] += 1;
  }

  // Weather counts (current & previous month)
  const currWeatherMap = new Map<string, number>();
  const prevWeatherMap = new Map<string, number>();
  let totalWeatherOccurrences = 0;

  for (const e of monthEntries) {
    for (const w of e.weathers) {
      currWeatherMap.set(w, (currWeatherMap.get(w) ?? 0) + 1);
      totalWeatherOccurrences += 1;
    }
  }
  for (const e of prevEntries) {
    for (const w of e.weathers) {
      prevWeatherMap.set(w, (prevWeatherMap.get(w) ?? 0) + 1);
    }
  }

  const weatherCounts: WeatherCountStat[] = WEATHER_OPTIONS.map((opt) => {
    const count = currWeatherMap.get(opt.id) ?? 0;
    const prevCount = prevWeatherMap.get(opt.id) ?? 0;
    return {
      id: opt.id,
      label: opt.label,
      emoji: opt.emoji,
      color: opt.color,
      count,
      prevCount,
      share: totalWeatherOccurrences > 0 ? count / totalWeatherOccurrences : 0,
    };
  });

  // Feeling counts
  const feelingMap = new Map<string, number>();
  for (const e of monthEntries) {
    for (const f of e.feelings) {
      feelingMap.set(f, (feelingMap.get(f) ?? 0) + 1);
    }
  }
  const feelingCounts: FeelingCountStat[] = Array.from(feelingMap.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ja'))
    .map(([label, count]) => ({
      label,
      emoji: getFeelingEmoji(label),
      color: getFeelingColor(label),
      count,
      isCustom: !BUILTIN_FEELING_SET.has(label) || child.customFeelings.includes(label),
    }));

  // Scene counts
  const sceneMap = new Map<string, number>();
  for (const e of monthEntries) {
    for (const s of e.scenes) {
      sceneMap.set(s, (sceneMap.get(s) ?? 0) + 1);
    }
  }
  const sceneCounts = Array.from(sceneMap.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ja'))
    .map(([label, count]) => ({ label, count }));

  // Scene x Feeling matrix (active scenes x top 8 feelings)
  const activeScenes = sceneCounts.map((s) => s.label);
  const topFeelings = feelingCounts.slice(0, 8).map((f) => f.label);
  const counts: Record<string, Record<string, number>> = {};
  let maxCount = 0;

  for (const s of activeScenes) {
    counts[s] = {};
    for (const f of topFeelings) {
      counts[s][f] = 0;
    }
  }

  for (const e of monthEntries) {
    for (const s of e.scenes) {
      if (!counts[s]) continue;
      for (const f of e.feelings) {
        if (counts[s][f] !== undefined) {
          counts[s][f] += 1;
          if (counts[s][f] > maxCount) {
            maxCount = counts[s][f];
          }
        }
      }
    }
  }

  // Daily weather transition strip (day 1..daysInMonth)
  const entriesByDate = new Map<string, ReflectionEntry[]>();
  for (const e of monthEntries) {
    const arr = entriesByDate.get(e.dateKey) ?? [];
    arr.push(e);
    entriesByDate.set(e.dateKey, arr);
  }

  const dailyTimeline: DailyWeatherPoint[] = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateKey = `${monthKey}-${pad2(day)}`;
    const dayEntries = (entriesByDate.get(dateKey) ?? []).sort((a, b) =>
      a.recordedAt.localeCompare(b.recordedAt)
    );
    const weathers: string[] = [];
    for (const e of dayEntries) {
      for (const w of e.weathers) {
        if (!weathers.includes(w)) {
          weathers.push(w);
        }
      }
    }
    dailyTimeline.push({
      day,
      dateKey,
      entries: dayEntries,
      weathers,
    });
  }

  return {
    monthKey,
    prevMonthKey,
    daysInMonth,
    totalCount: monthEntries.length,
    recordedDaysCount: recordedDaysSet.size,
    prevTotalCount: prevEntries.length,
    prevRecordedDaysCount: prevRecordedDaysSet.size,
    depthCounts,
    weatherCounts,
    feelingCounts,
    sceneCounts,
    sceneFeelingMatrix: {
      scenes: activeScenes,
      feelings: topFeelings,
      counts,
      maxCount,
    },
    dailyTimeline,
  };
}
