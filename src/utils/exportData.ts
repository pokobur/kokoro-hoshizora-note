import { getDepthLabel } from '../data/options';
import { AppDataState } from '../types/models';
import { formatTimeJa, pad2 } from './dateUtils';
import { getCurrentGradeLabel } from './gradeUtils';
import { getAffiliationName } from './readState';

function todayStamp(): string {
  const d = new Date();
  return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
}

function triggerDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(value: string): string {
  const normalized = value.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (/[",\n]/.test(normalized)) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }
  return normalized;
}

function sanitizeFileSegment(name: string): string {
  return name.replace(/[\\/:*?"<>|\s]+/g, '_');
}

/**
 * Exports JSON data for one child or all children.
 * Secret pocket entries are strictly excluded from normal exports.
 */
export function exportChildrenJson(state: AppDataState, childId?: string): void {
  const targetChildren = childId
    ? state.children.filter((c) => c.id === childId)
    : state.children;
  const childIdSet = new Set(targetChildren.map((c) => c.id));

  const payload = {
    schemaVersion: 1,
    appId: 'kokoro-hoshizora-note',
    exportedAt: new Date().toISOString(),
    secretEntriesExcluded: true,
    scope: childId ? 'single-child' : 'all-children',
    children: targetChildren.map((c) => ({
      id: c.id,
      name: c.name,
      gradeLabel: getCurrentGradeLabel(c),
      affiliationName: getAffiliationName(c.affiliationId, state.affiliations),
      customFeelings: c.customFeelings,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    })),
    reflections: state.reflections.filter((r) => childIdSet.has(r.childId)),
    staffNotes: state.staffNotes.filter((n) => childIdSet.has(n.childId)),
  };

  const suffix =
    childId && targetChildren[0]
      ? `-${sanitizeFileSegment(targetChildren[0].name)}`
      : '-all';
  const filename = `kokoro-hoshizora-note${suffix}-${todayStamp()}.json`;
  triggerDownload(JSON.stringify(payload, null, 2), filename, 'application/json;charset=utf-8');
}

/**
 * Exports reflection entries as UTF-8 BOM CSV for one child or all children.
 * Secret pocket entries are strictly excluded.
 */
export function exportReflectionsCsv(state: AppDataState, childId?: string): void {
  const childMap = new Map(state.children.map((c) => [c.id, c]));
  const targetReflections = (
    childId
      ? state.reflections.filter((r) => r.childId === childId)
      : state.reflections
  )
    .slice()
    .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));

  const headers = [
    'こども名',
    '学年・区分',
    '所属',
    '日付',
    '時刻',
    '深さ',
    '心の天気',
    '気持ちの言葉',
    'あったこと（場面）',
    '場面メモ',
    'からだの感じ',
    'からだメモ',
    'こころに聞く一問',
    '一問への答え',
    '助けてほしいこと・見せたいもの',
    '助けて・見せたいメモ',
    '明日の小さな願い',
    '願いメモ',
    '自由記述',
  ];

  const rows = targetReflections.map((r) => {
    const child = childMap.get(r.childId);
    return [
      child?.name ?? '',
      child ? getCurrentGradeLabel(child) : '',
      child ? getAffiliationName(child.affiliationId, state.affiliations) : '未所属',
      r.dateKey,
      formatTimeJa(r.recordedAt),
      getDepthLabel(r.depth),
      r.weathers.join(' / '),
      r.feelings.join(' / '),
      r.scenes.join(' / '),
      r.sceneNote,
      r.bodyFeelings.join(' / '),
      r.bodyNote,
      r.innerPrompt,
      r.innerAnswer,
      r.helpOrShowTags.join(' / '),
      r.helpOrShowNote,
      r.tomorrowWishTags.join(' / '),
      r.tomorrowWishNote,
      r.freeNote,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csv = `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
  const targetChild = childId ? childMap.get(childId) : undefined;
  const suffix = targetChild ? `-${sanitizeFileSegment(targetChild.name)}` : '-all';
  const filename = `kokoro-hoshizora-reflections${suffix}-${todayStamp()}.csv`;
  triggerDownload(csv, filename, 'text/csv;charset=utf-8');
}

/**
 * Exports staff handover notes as UTF-8 BOM CSV.
 */
export function exportStaffNotesCsv(state: AppDataState, childId?: string): void {
  const childMap = new Map(state.children.map((c) => [c.id, c]));
  const targetNotes = (
    childId ? state.staffNotes.filter((n) => n.childId === childId) : state.staffNotes
  )
    .slice()
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  const headers = [
    '日付',
    'こども名',
    '学年・区分',
    '所属',
    '記録者',
    '様子（事実）',
    '関わり・反応・気になったこと',
    '引き継ぎ',
    '自由記述',
  ];

  const rows = targetNotes.map((n) => {
    const child = childMap.get(n.childId);
    return [
      n.dateKey,
      child?.name ?? '',
      child ? getCurrentGradeLabel(child) : '',
      child ? getAffiliationName(child.affiliationId, state.affiliations) : '未所属',
      n.authorName,
      n.observation,
      n.interaction,
      n.handover,
      n.freeNote,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csv = `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
  const targetChild = childId ? childMap.get(childId) : undefined;
  const suffix = targetChild ? `-${sanitizeFileSegment(targetChild.name)}` : '-all';
  const filename = `kokoro-hoshizora-staff-notes${suffix}-${todayStamp()}.csv`;
  triggerDownload(csv, filename, 'text/csv;charset=utf-8');
}
