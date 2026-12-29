import { useEffect, useMemo, useState } from 'react';
import { useAppData } from '../../context/AppDataContext';
import { getCurrentGradeLabel } from '../../utils/gradeUtils';
import {
  hasUnreadCommentsForChild,
  hasUnreadRepliesForChild,
} from '../../utils/notificationState';
import {
  getAffiliationName,
  getLatestStaffNoteTimestamp,
  hasUnreadStaffNotes,
} from '../../utils/readState';
import { StaffNotesPanel } from './StaffNotesPanel';

interface StaffGrowthScreenProps {
  activeStaffId: string;
  activeStaffName: string;
  onBackToList: () => void;
  onOpenChildDetail: (childId: string) => void;
}

const UNASSIGNED_AFFILIATION_KEY = '__unassigned__';

export function StaffGrowthScreen({
  activeStaffId,
  activeStaffName,
  onBackToList,
  onOpenChildDetail,
}: StaffGrowthScreenProps) {
  const { data, markChildStaffNotesRead } = useAppData();

  const [selectedAffiliationKey, setSelectedAffiliationKey] = useState<string | null>(
    null
  );
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [selectedAffiliationKey, selectedChildId]);

  const selectedChild = useMemo(
    () => data.children.find((c) => c.id === selectedChildId) ?? null,
    [data.children, selectedChildId]
  );

  // If selected child gets deleted, reset selection cleanly
  useEffect(() => {
    if (selectedChildId && !selectedChild) {
      setSelectedChildId(null);
    }
  }, [selectedChild, selectedChildId]);

  const validAffiliationIds = useMemo(
    () => new Set(data.affiliations.map((a) => a.id)),
    [data.affiliations]
  );

  const affiliationOptions = useMemo(() => {
    const list = data.affiliations.map((aff) => ({
      key: aff.id,
      label: aff.name,
      count: data.children.filter((c) => c.affiliationId === aff.id).length,
    }));
    const unassignedCount = data.children.filter(
      (c) => !c.affiliationId || !validAffiliationIds.has(c.affiliationId)
    ).length;
    list.push({
      key: UNASSIGNED_AFFILIATION_KEY,
      label: '未所属',
      count: unassignedCount,
    });
    return list;
  }, [data.affiliations, data.children, validAffiliationIds]);

  const filteredChildren = useMemo(() => {
    if (!selectedAffiliationKey) return [];
    const list =
      selectedAffiliationKey === UNASSIGNED_AFFILIATION_KEY
        ? data.children.filter(
            (c) => !c.affiliationId || !validAffiliationIds.has(c.affiliationId)
          )
        : data.children.filter((c) => c.affiliationId === selectedAffiliationKey);
    return [...list].sort((a, b) => a.name.localeCompare(b.name, 'ja'));
  }, [data.children, selectedAffiliationKey, validAffiliationIds]);

  const selectedChildNotes = useMemo(() => {
    if (!selectedChild) return [];
    return data.staffNotes.filter((n) => n.childId === selectedChild.id);
  }, [data.staffNotes, selectedChild]);

  const latestStaffNoteTs = useMemo(
    () => getLatestStaffNoteTimestamp(selectedChildNotes),
    [selectedChildNotes]
  );

  useEffect(() => {
    if (selectedChild && latestStaffNoteTs) {
      markChildStaffNotesRead(activeStaffId, selectedChild.id, latestStaffNoteTs);
    }
  }, [activeStaffId, latestStaffNoteTs, markChildStaffNotesRead, selectedChild]);

  if (selectedChild) {
    const affName = getAffiliationName(selectedChild.affiliationId, data.affiliations);
    const gradeLabel = getCurrentGradeLabel(selectedChild);

    return (
      <div className="container">
        <div className="card-panel" style={{ marginBottom: '20px' }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px',
              marginBottom: '10px',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
              <button
                type="button"
                className="btn-link-quiet"
                style={{ paddingLeft: 0 }}
                onClick={() => setSelectedChildId(null)}
              >
                ← 所属・こども選択にもどる
              </button>
              <button
                type="button"
                className="btn-link-quiet"
                onClick={onBackToList}
              >
                ← こども一覧へもどる
              </button>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-soft"
              onClick={() => onOpenChildDetail(selectedChild.id)}
            >
              この子の詳細画面をみる →
            </button>
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 600 }}>
              {selectedChild.name} の育成記録
            </h1>
            {gradeLabel && <span className="text-muted">{gradeLabel}</span>}
            <span className="fact-pill" style={{ fontSize: '0.8rem' }}>
              {affName}
            </span>
          </div>
          <div
            className="text-muted num-tabular"
            style={{ marginTop: '4px', fontSize: '0.86rem' }}
          >
            登録済みの育成記録：{selectedChildNotes.length}件
          </div>
        </div>

        <StaffNotesPanel
          child={selectedChild}
          notes={selectedChildNotes}
          activeStaffId={activeStaffId}
          activeStaffName={activeStaffName}
        />
      </div>
    );
  }

  const selectedAffLabel =
    affiliationOptions.find((o) => o.key === selectedAffiliationKey)?.label ?? '';

  return (
    <div className="container">
      <div className="card-panel" style={{ marginBottom: '20px' }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '12px',
          }}
        >
          <div>
            <h1 style={{ margin: 0, fontSize: '1.38rem', fontWeight: 600 }}>
              育成記録
            </h1>
            <p className="text-muted" style={{ margin: '4px 0 0', fontSize: '0.88rem' }}>
              所属を選んでから、対象のこどもを選ぶと育成記録の入力と確認ができます。
            </p>
          </div>
          <button
            type="button"
            className="btn btn-outline"
            onClick={onBackToList}
          >
            ← こども一覧へもどる
          </button>
        </div>
      </div>

      {/* Step 1: Select Affiliation */}
      <section className="card-panel" style={{ marginBottom: '20px' }}>
        <h2 style={{ margin: '0 0 12px', fontSize: '1.08rem', fontWeight: 600 }}>
          1. 所属を選ぶ
        </h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {affiliationOptions.map((opt) => {
            const isActive = selectedAffiliationKey === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                className={`btn ${isActive ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => {
                  setSelectedAffiliationKey(opt.key);
                  setSelectedChildId(null);
                }}
              >
                {opt.label}（{opt.count}名）
              </button>
            );
          })}
        </div>
      </section>

      {/* Step 2: Select Child in Selected Affiliation */}
      {selectedAffiliationKey !== null && (
        <section className="card-panel">
          <h2 style={{ margin: '0 0 12px', fontSize: '1.08rem', fontWeight: 600 }}>
            2. こどもを選ぶ（{selectedAffLabel}・{filteredChildren.length}名）
          </h2>

          {filteredChildren.length === 0 ? (
            <p className="text-muted" style={{ margin: 0 }}>
              {selectedAffLabel}に登録されているこどもはまだいません。
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {filteredChildren.map((child) => {
                const childNotes = data.staffNotes.filter((n) => n.childId === child.id);
                const gradeLabel = getCurrentGradeLabel(child);
                const unreadNotes = hasUnreadStaffNotes(
                  childNotes,
                  data.staffReadState,
                  activeStaffId,
                  child.id
                );
                const unreadComments = hasUnreadCommentsForChild(
                  childNotes,
                  data.noteCommentReadState,
                  activeStaffId
                );
                const unreadReplies = hasUnreadRepliesForChild(
                  childNotes,
                  data.noteCommentReadState,
                  activeStaffId
                );

                return (
                  <div
                    key={child.id}
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '12px 16px',
                      borderRadius: '12px',
                      border: '1px solid var(--border-light)',
                      backgroundColor: 'var(--bg-page)',
                    }}
                  >
                    <div>
                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          gap: '8px',
                        }}
                      >
                        <strong style={{ fontSize: '1.02rem' }}>{child.name}</strong>
                        {gradeLabel && (
                          <span className="text-muted" style={{ fontSize: '0.86rem' }}>
                            {gradeLabel}
                          </span>
                        )}
                        {unreadNotes && (
                          <span
                            className="fact-pill"
                            style={{
                              backgroundColor: 'var(--green-50)',
                              borderColor: 'var(--green-200)',
                              color: 'var(--green-800)',
                              fontWeight: 600,
                              fontSize: '0.76rem',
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
                              fontSize: '0.76rem',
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
                              fontSize: '0.76rem',
                            }}
                          >
                            返信あり
                          </span>
                        )}
                      </div>
                      <div
                        className="text-muted num-tabular"
                        style={{ fontSize: '0.82rem', marginTop: '3px' }}
                      >
                        育成記録：{childNotes.length}件
                      </div>
                    </div>

                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => setSelectedChildId(child.id)}
                    >
                      育成記録をひらく
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
