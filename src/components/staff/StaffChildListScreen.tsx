import { useMemo, useState } from 'react';
import { useAppData } from '../../context/AppDataContext';
import { GRADE_OPTIONS, PRESCHOOL_AGE_OPTIONS } from '../../data/options';
import { ChildProfile, PasscodeSymbolId } from '../../types/models';
import { formatDateJa, toMonthKey } from '../../utils/dateUtils';
import { exportChildrenJson, exportReflectionsCsv } from '../../utils/exportData';
import { getCurrentGradeLabel, getCurrentGradeState } from '../../utils/gradeUtils';
import {
  hasUnreadCommentsForChild,
  hasUnreadRepliesForChild,
} from '../../utils/notificationState';
import {
  getAffiliationName,
  hasUnreadReflections,
  hasUnreadStaffNotes,
} from '../../utils/readState';
import { computeFactualSigns } from '../../utils/signs';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { PasscodePad } from '../common/PasscodePad';

interface StaffChildListScreenProps {
  activeStaffId: string;
  onSelectChild: (childId: string) => void;
}

function getGradeGroupKey(currentGrade: string): string {
  if (!currentGrade) return '学年未設定';
  if (currentGrade.startsWith('未就学児')) return '未就学児';
  return currentGrade;
}

const GRADE_GROUP_ORDER: string[] = [...GRADE_OPTIONS, '学年未設定'];

export function StaffChildListScreen({
  activeStaffId,
  onSelectChild,
}: StaffChildListScreenProps) {
  const { data, addChild, updateChildProfile, deleteChild } = useAppData();

  // List filters
  const [searchQuery, setSearchQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState<string>('all');
  const [affiliationFilter, setAffiliationFilter] = useState<string>('all');

  // Add child modal
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newGrade, setNewGrade] = useState('');
  const [newPreschoolAge, setNewPreschoolAge] = useState<number>(0);
  const [newAffiliationId, setNewAffiliationId] = useState<string>('');
  const [newPasscode, setNewPasscode] = useState<PasscodeSymbolId[] | null>(null);

  // Batch edit modal (children grouped by grade)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingChild, setEditingChild] = useState<ChildProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editGrade, setEditGrade] = useState('');
  const [editPreschoolAge, setEditPreschoolAge] = useState<number>(0);
  const [editAffiliationId, setEditAffiliationId] = useState('');
  const [pendingDeleteChild, setPendingDeleteChild] = useState<ChildProfile | null>(null);

  const currentMonthKey = toMonthKey(new Date());

  const childSummaries = useMemo(() => {
    const now = new Date();
    return data.children.map((child) => {
      const entries = data.reflections
        .filter((r) => r.childId === child.id)
        .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
      const latest = entries[0] ?? null;
      const monthCount = entries.filter((e) =>
        e.dateKey.startsWith(currentMonthKey)
      ).length;
      const notes = data.staffNotes
        .filter((n) => n.childId === child.id)
        .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
      const latestHandover = notes.find((n) => n.handover.trim().length > 0) ?? null;
      const signs = computeFactualSigns(entries, now);

      const unreadReflections = hasUnreadReflections(
        entries,
        data.staffReadState,
        activeStaffId,
        child.id
      );
      const unreadStaffNotes = hasUnreadStaffNotes(
        notes,
        data.staffReadState,
        activeStaffId,
        child.id
      );
      const unreadComments = hasUnreadCommentsForChild(
        notes,
        data.noteCommentReadState,
        activeStaffId
      );
      const unreadReplies = hasUnreadRepliesForChild(
        notes,
        data.noteCommentReadState,
        activeStaffId
      );

      const currentGrade = getCurrentGradeLabel(child, now);

      return {
        child,
        currentGrade,
        gradeGroup: getGradeGroupKey(currentGrade),
        affiliationName: getAffiliationName(child.affiliationId, data.affiliations),
        totalCount: entries.length,
        staffNoteCount: notes.length,
        unreadReflections,
        unreadStaffNotes,
        unreadComments,
        unreadReplies,
        monthCount,
        latestDateKey: latest?.dateKey ?? null,
        latestHandover,
        signs,
      };
    });
  }, [
    activeStaffId,
    currentMonthKey,
    data.affiliations,
    data.children,
    data.noteCommentReadState,
    data.reflections,
    data.staffNotes,
    data.staffReadState,
  ]);

  const effectiveAffiliationFilter = useMemo(() => {
    if (affiliationFilter === 'all' || affiliationFilter === 'none') {
      return affiliationFilter;
    }
    return data.affiliations.some((a) => a.id === affiliationFilter)
      ? affiliationFilter
      : 'all';
  }, [affiliationFilter, data.affiliations]);

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const hasAnyFilter =
    trimmedQuery.length > 0 ||
    gradeFilter !== 'all' ||
    effectiveAffiliationFilter !== 'all';

  const filteredSummaries = useMemo(() => {
    return childSummaries.filter(({ child, currentGrade, gradeGroup }) => {
      if (trimmedQuery && !child.name.toLowerCase().includes(trimmedQuery)) {
        return false;
      }
      if (gradeFilter !== 'all') {
        if (gradeFilter === 'unset') {
          if (currentGrade !== '') return false;
        } else if (gradeFilter === '未就学児') {
          if (gradeGroup !== '未就学児') return false;
        } else if (currentGrade !== gradeFilter) {
          return false;
        }
      }
      if (effectiveAffiliationFilter !== 'all') {
        if (effectiveAffiliationFilter === 'none') {
          const isMember =
            child.affiliationId &&
            data.affiliations.some((a) => a.id === child.affiliationId);
          if (isMember) return false;
        } else if (child.affiliationId !== effectiveAffiliationFilter) {
          return false;
        }
      }
      return true;
    });
  }, [
    childSummaries,
    data.affiliations,
    effectiveAffiliationFilter,
    gradeFilter,
    trimmedQuery,
  ]);

  // Grouped by grade for the batch edit modal
  const childrenGroupedByGrade = useMemo(() => {
    const map = new Map<string, typeof childSummaries>();
    for (const item of childSummaries) {
      const list = map.get(item.gradeGroup) ?? [];
      list.push(item);
      map.set(item.gradeGroup, list);
    }
    const groups: Array<{ groupLabel: string; items: typeof childSummaries }> = [];
    for (const label of GRADE_GROUP_ORDER) {
      const items = map.get(label);
      if (items && items.length > 0) {
        groups.push({ groupLabel: label, items });
        map.delete(label);
      }
    }
    for (const [label, items] of map.entries()) {
      groups.push({ groupLabel: label, items });
    }
    return groups;
  }, [childSummaries]);

  const handleCreateChild = (passcode: PasscodeSymbolId[]) => {
    if (!newName.trim()) return;
    const created = addChild(
      newName,
      newGrade,
      passcode,
      newGrade === '未就学児' ? newPreschoolAge : undefined,
      newAffiliationId || undefined
    );
    setNewName('');
    setNewGrade('');
    setNewPreschoolAge(0);
    setNewAffiliationId('');
    setNewPasscode(null);
    setIsAddOpen(false);
    onSelectChild(created.id);
  };

  const startEditingChild = (child: ChildProfile) => {
    const gradeState = getCurrentGradeState(child);
    setEditingChild(child);
    setEditName(child.name);
    setEditGrade(gradeState.gradeLabel);
    setEditPreschoolAge(gradeState.preschoolAge ?? 0);
    setEditAffiliationId(
      child.affiliationId && data.affiliations.some((a) => a.id === child.affiliationId)
        ? child.affiliationId
        : ''
    );
  };

  const handleSaveEditedChild = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingChild || !editName.trim()) return;
    updateChildProfile(editingChild.id, {
      name: editName,
      gradeLabel: editGrade,
      preschoolAge: editGrade === '未就学児' ? editPreschoolAge : undefined,
      affiliationId: editAffiliationId || undefined,
    });
    setEditingChild(null);
  };

  return (
    <div className="container">
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: '14px',
          marginBottom: '16px',
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 500 }}>
            こども一覧
          </h1>
          <p className="text-muted" style={{ margin: '4px 0 0' }}>
            一人ひとりの夜空・記録・月まとめ・引き継ぎ記録を確認できます（点数や比較は行いません）。
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => exportChildrenJson(data)}
            disabled={data.children.length === 0}
          >
            全員JSON出力
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => exportReflectionsCsv(data)}
            disabled={data.reflections.length === 0}
          >
            全員CSV出力
          </button>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => {
              setNewPasscode(null);
              setIsAddOpen(true);
            }}
          >
            こどもを追加
          </button>
          <button
            type="button"
            className="btn btn-sm btn-soft"
            onClick={() => {
              setEditingChild(null);
              setIsEditModalOpen(true);
            }}
            disabled={data.children.length === 0}
          >
            こどもを編集
          </button>
        </div>
      </div>

      {/* Filter Bar (Name + Grade + Affiliation) */}
      <div
        className="card-panel"
        style={{ padding: '16px 20px', marginBottom: '18px' }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <input
            type="search"
            aria-label="こどもを名前で検索"
            className="input-field"
            style={{ flex: '1 1 200px', minWidth: '180px' }}
            placeholder="名前で検索…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />

          <select
            aria-label="学年で絞り込み"
            className="select-field"
            style={{ width: 'auto', minWidth: '160px' }}
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
          >
            <option value="all">すべての学年</option>
            {GRADE_OPTIONS.map((grade) => (
              <option key={grade} value={grade}>
                {grade}
              </option>
            ))}
            <option value="unset">学年未設定</option>
          </select>

          <select
            aria-label="所属で絞り込み"
            className="select-field"
            style={{ width: 'auto', minWidth: '160px' }}
            value={effectiveAffiliationFilter}
            onChange={(e) => setAffiliationFilter(e.target.value)}
          >
            <option value="all">すべての所属</option>
            {data.affiliations.map((aff) => (
              <option key={aff.id} value={aff.id}>
                {aff.name}
              </option>
            ))}
            <option value="none">未所属</option>
          </select>

          {hasAnyFilter && (
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => {
                setSearchQuery('');
                setGradeFilter('all');
                setAffiliationFilter('all');
              }}
            >
              クリア
            </button>
          )}
        </div>

        <div
          className="text-muted num-tabular"
          style={{ fontSize: '0.82rem', marginTop: '10px' }}
        >
          {hasAnyFilter
            ? `${filteredSummaries.length}名表示中 / 全${childSummaries.length}名`
            : '※「記録あり」「育成記録あり」「コメントあり」「返信あり」はログイン中の職員にとって未確認の記録・やりとりを示します。'}
        </div>
      </div>

      {childSummaries.length === 0 ? (
        <div className="card-panel">
          <p className="text-muted" style={{ margin: 0 }}>
            まだこどもが登録されていません。「こどもを追加」から登録できます。
          </p>
        </div>
      ) : filteredSummaries.length === 0 ? (
        <div className="card-panel">
          <p className="text-muted" style={{ margin: 0 }}>
            指定した条件に一致するこどもは見つかりませんでした。
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {filteredSummaries.map(
            ({
              child,
              currentGrade,
              affiliationName,
              totalCount,
              staffNoteCount,
              unreadReflections,
              unreadStaffNotes,
              unreadComments,
              unreadReplies,
              monthCount,
              latestDateKey,
              latestHandover,
              signs,
            }) => (
              <article key={child.id} className="card-panel">
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '14px',
                  }}
                >
                  <div style={{ flex: '1 1 320px' }}>
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: '8px',
                        marginBottom: '8px',
                      }}
                    >
                      <h2 style={{ margin: 0, fontSize: '1.16rem', fontWeight: 600 }}>
                        {child.name}
                      </h2>
                      {currentGrade && (
                        <span className="text-muted">{currentGrade}</span>
                      )}
                      <span className="fact-pill" style={{ fontSize: '0.78rem' }}>
                        {affiliationName}
                      </span>
                      {unreadReflections && (
                        <span
                          className="fact-pill"
                          style={{
                            backgroundColor: 'var(--green-50)',
                            borderColor: 'var(--green-200)',
                            color: 'var(--green-800)',
                            fontWeight: 600,
                          }}
                        >
                          記録あり
                        </span>
                      )}
                      {unreadStaffNotes && (
                        <span
                          className="fact-pill"
                          style={{
                            backgroundColor: 'var(--green-50)',
                            borderColor: 'var(--green-200)',
                            color: 'var(--green-800)',
                            fontWeight: 600,
                          }}
                        >
                          育成記録あり
                        </span>
                      )}
                      {unreadComments && (
                        <span
                          className="fact-pill"
                          style={{
                            backgroundColor: 'var(--green-50)',
                            borderColor: 'var(--green-200)',
                            color: 'var(--green-800)',
                            fontWeight: 600,
                          }}
                        >
                          コメントあり
                        </span>
                      )}
                      {unreadReplies && (
                        <span
                          className="fact-pill"
                          style={{
                            backgroundColor: 'var(--green-50)',
                            borderColor: 'var(--green-200)',
                            color: 'var(--green-800)',
                            fontWeight: 600,
                          }}
                        >
                          返信あり
                        </span>
                      )}
                    </div>

                    <div
                      className="text-muted num-tabular"
                      style={{ fontSize: '0.86rem', marginBottom: '10px' }}
                    >
                      最終記録：{latestDateKey ? formatDateJa(latestDateKey) : 'なし'}
                      {' ／ '}今月：{monthCount}件（累計 {totalCount}件）
                      {' ／ '}育成記録：{staffNoteCount}件
                    </div>

                    {/* Strictly factual observation signs */}
                    <div style={{ marginBottom: latestHandover ? '10px' : 0 }}>
                      <span
                        className="text-muted"
                        style={{ fontSize: '0.8rem', marginRight: '8px' }}
                      >
                        変化のサイン（事実）：
                      </span>
                      <div
                        className="chip-group"
                        style={{ display: 'inline-flex', verticalAlign: 'middle' }}
                      >
                        {signs.map((sign) => (
                          <span key={sign} className="fact-pill">
                            {sign}
                          </span>
                        ))}
                      </div>
                    </div>

                    {latestHandover && (
                      <div className="handover-box" style={{ fontSize: '0.86rem' }}>
                        <span style={{ fontWeight: 600 }}>直近の引き継ぎ</span>
                        <span className="text-muted" style={{ marginLeft: '8px' }}>
                          （{formatDateJa(latestHandover.dateKey)}・{latestHandover.authorName}）
                        </span>
                        <div style={{ marginTop: '2px' }}>{latestHandover.handover}</div>
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-soft"
                      onClick={() => onSelectChild(child.id)}
                    >
                      詳細をみる
                    </button>
                  </div>
                </div>
              </article>
            )
          )}
        </div>
      )}

      {/* Add Child Modal */}
      {isAddOpen && (
        <div className="modal-backdrop" onClick={() => setIsAddOpen(false)}>
          <div
            className="modal-panel"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="こどもを追加"
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingBottom: '12px',
                marginBottom: '16px',
                borderBottom: '1px solid var(--border-light)',
              }}
            >
              <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 600 }}>
                こどもを新しく登録する
              </h3>
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => setIsAddOpen(false)}
              >
                とじる
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="grid-2">
                <div>
                  <label className="field-label" htmlFor="add-child-name">
                    名前・呼び名
                  </label>
                  <input
                    id="add-child-name"
                    type="text"
                    className="input-field"
                    placeholder="例：ゆう"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="add-child-affiliation">
                    所属
                  </label>
                  <select
                    id="add-child-affiliation"
                    className="select-field"
                    value={newAffiliationId}
                    onChange={(e) => setNewAffiliationId(e.target.value)}
                  >
                    <option value="">未所属</option>
                    {data.affiliations.map((aff) => (
                      <option key={aff.id} value={aff.id}>
                        {aff.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="field-label" htmlFor="add-child-grade">
                  学年・区分（任意）
                </label>
                <select
                  id="add-child-grade"
                  className="select-field"
                  value={newGrade}
                  onChange={(e) => setNewGrade(e.target.value)}
                >
                  <option value="">選択してください（任意）</option>
                  {GRADE_OPTIONS.map((grade) => (
                    <option key={grade} value={grade}>
                      {grade}
                    </option>
                  ))}
                </select>
              </div>

              {newGrade === '未就学児' && (
                <div>
                  <label className="field-label" htmlFor="add-child-preschool-age">
                    未就学児の年齢（0〜5歳）
                  </label>
                  <select
                    id="add-child-preschool-age"
                    className="select-field"
                    style={{ maxWidth: '200px' }}
                    value={newPreschoolAge}
                    onChange={(e) => setNewPreschoolAge(Number(e.target.value))}
                  >
                    {PRESCHOOL_AGE_OPTIONS.map((age) => (
                      <option key={age} value={age}>
                        {age}歳
                      </option>
                    ))}
                  </select>
                  <p className="text-muted" style={{ margin: '6px 0 0', fontSize: '0.8rem' }}>
                    年度（4月1日）ごとに年齢が繰り上がり、6歳になると「小学1年」へ進みます。
                  </p>
                </div>
              )}

              {newGrade && newGrade !== '未就学児' && newGrade !== '成人' && (
                <p className="text-muted" style={{ margin: 0, fontSize: '0.8rem' }}>
                  ※学年・区分は年度（4月1日）ごとに自動で繰り上がります（高校3年は「成人」へ進みます）。
                </p>
              )}

              <hr className="hairline-divider" style={{ margin: '4px 0' }} />

              <PasscodePad
                mode="create"
                title="最初の絵の合言葉（3つ）"
                description={
                  newName.trim()
                    ? `${newName.trim()} さんと一緒に3つえらんでください`
                    : '名前を入力してから3つの絵をえらんでください'
                }
                submitLabel="この内容で登録する"
                initialPasscode={newPasscode ?? []}
                onSelectComplete={(passcode) => {
                  if (!newName.trim()) {
                    setNewPasscode(passcode);
                    return;
                  }
                  handleCreateChild(passcode);
                }}
              />
              {!newName.trim() && newPasscode && (
                <p className="text-muted" style={{ textAlign: 'center', margin: 0 }}>
                  名前を入力してから「この内容で登録する」を押してください。
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Batch Edit Children Modal (Grouped by Grade) */}
      {isEditModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsEditModalOpen(false)}>
          <div
            className="modal-panel"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="こどもを編集"
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingBottom: '12px',
                marginBottom: '16px',
                borderBottom: '1px solid var(--border-light)',
              }}
            >
              <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 600 }}>
                {editingChild
                  ? `${editingChild.name} さんの情報を編集`
                  : 'こどもを編集（学年別）'}
              </h3>
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => {
                  setEditingChild(null);
                  setIsEditModalOpen(false);
                }}
              >
                とじる
              </button>
            </div>

            {editingChild ? (
              <form
                onSubmit={handleSaveEditedChild}
                style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}
              >
                <div className="grid-2">
                  <div>
                    <label className="field-label" htmlFor="batch-edit-child-name">
                      名前・呼び名
                    </label>
                    <input
                      id="batch-edit-child-name"
                      type="text"
                      className="input-field"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label className="field-label" htmlFor="batch-edit-child-aff">
                      所属
                    </label>
                    <select
                      id="batch-edit-child-aff"
                      className="select-field"
                      value={editAffiliationId}
                      onChange={(e) => setEditAffiliationId(e.target.value)}
                    >
                      <option value="">未所属</option>
                      {data.affiliations.map((aff) => (
                        <option key={aff.id} value={aff.id}>
                          {aff.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid-2">
                  <div>
                    <label className="field-label" htmlFor="batch-edit-child-grade">
                      学年・区分
                    </label>
                    <select
                      id="batch-edit-child-grade"
                      className="select-field"
                      value={editGrade}
                      onChange={(e) => setEditGrade(e.target.value)}
                    >
                      <option value="">未設定</option>
                      {GRADE_OPTIONS.map((grade) => (
                        <option key={grade} value={grade}>
                          {grade}
                        </option>
                      ))}
                    </select>
                  </div>

                  {editGrade === '未就学児' && (
                    <div>
                      <label className="field-label" htmlFor="batch-edit-child-age">
                        未就学児の年齢（0〜5歳）
                      </label>
                      <select
                        id="batch-edit-child-age"
                        className="select-field"
                        value={editPreschoolAge}
                        onChange={(e) => setEditPreschoolAge(Number(e.target.value))}
                      >
                        {PRESCHOOL_AGE_OPTIONS.map((age) => (
                          <option key={age} value={age}>
                            {age}歳
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                    paddingTop: '10px',
                    borderTop: '1px solid var(--border-light)',
                  }}
                >
                  <button
                    type="button"
                    className="btn-link-quiet"
                    onClick={() => setPendingDeleteChild(editingChild)}
                  >
                    このこどもを削除
                  </button>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      onClick={() => setEditingChild(null)}
                    >
                      一覧へもどる
                    </button>
                    <button
                      type="submit"
                      className="btn btn-sm btn-primary"
                      disabled={!editName.trim()}
                    >
                      変更を保存する
                    </button>
                  </div>
                </div>
              </form>
            ) : childrenGroupedByGrade.length === 0 ? (
              <p className="text-muted" style={{ margin: 0 }}>
                登録されているこどもはいません。
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {childrenGroupedByGrade.map(({ groupLabel, items }) => (
                  <div key={groupLabel}>
                    <div
                      style={{
                        fontSize: '0.86rem',
                        fontWeight: 600,
                        color: 'var(--green-800)',
                        paddingBottom: '6px',
                        marginBottom: '8px',
                        borderBottom: '1px solid var(--border-light)',
                      }}
                    >
                      {groupLabel}（{items.length}名）
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {items.map(({ child, currentGrade, affiliationName }) => (
                        <div
                          key={child.id}
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '10px',
                            padding: '10px 14px',
                            borderRadius: '10px',
                            border: '1px solid var(--border-light)',
                            backgroundColor: 'var(--bg-page)',
                          }}
                        >
                          <div>
                            <span style={{ fontWeight: 600 }}>{child.name}</span>
                            {currentGrade && currentGrade.startsWith('未就学児（') && (
                              <span
                                className="text-muted"
                                style={{ marginLeft: '8px', fontSize: '0.84rem' }}
                              >
                                {currentGrade}
                              </span>
                            )}
                            <span
                              className="fact-pill"
                              style={{ marginLeft: '8px', fontSize: '0.76rem' }}
                            >
                              {affiliationName}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={() => startEditingChild(child)}
                          >
                            編集
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={pendingDeleteChild !== null}
        title="こどもの削除"
        message={
          pendingDeleteChild
            ? `「${pendingDeleteChild.name}」の登録情報および関連するすべての記録（夜空・秘密ポケット・育成記録）を削除しますか？`
            : ''
        }
        confirmLabel="削除する"
        onConfirm={() => {
          if (pendingDeleteChild) {
            deleteChild(pendingDeleteChild.id);
            setEditingChild(null);
          }
          setPendingDeleteChild(null);
        }}
        onCancel={() => setPendingDeleteChild(null)}
      />
    </div>
  );
}
