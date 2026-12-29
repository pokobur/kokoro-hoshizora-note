import { useEffect, useMemo, useState } from 'react';
import { useAppData } from '../../context/AppDataContext';
import {
  formatPasscodeLabels,
  getDepthLabel,
  getFeelingEmoji,
  getWeatherEmoji,
  GRADE_OPTIONS,
  PRESCHOOL_AGE_OPTIONS,
  WEATHER_OPTIONS,
} from '../../data/options';
import { ChildProfile, ReflectionEntry } from '../../types/models';
import { formatDateJa, formatTimeJa } from '../../utils/dateUtils';
import {
  exportChildrenJson,
  exportReflectionsCsv,
  exportStaffNotesCsv,
} from '../../utils/exportData';
import { getCurrentGradeLabel, getCurrentGradeState } from '../../utils/gradeUtils';
import {
  hasUnreadCommentsForChild,
  hasUnreadRepliesForChild,
} from '../../utils/notificationState';
import {
  getAffiliationName,
  getLatestReflectionTimestamp,
  getLatestStaffNoteTimestamp,
  hasUnreadReflections,
  hasUnreadStaffNotes,
} from '../../utils/readState';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { NightSkyCanvas } from '../common/NightSkyCanvas';
import { PasscodePad } from '../common/PasscodePad';
import { ReflectionDetailModal } from '../common/ReflectionDetailModal';
import { MonthlySummaryPanel } from './MonthlySummaryPanel';
import { SecretAccessPanel } from './SecretAccessPanel';
import { StaffNotesPanel } from './StaffNotesPanel';

export type StaffChildTab = 'sky' | 'records' | 'monthly' | 'notes' | 'secret';

interface StaffChildDetailScreenProps {
  child: ChildProfile;
  activeStaffId: string;
  activeStaffName: string;
  onBackToList: () => void;
  initialTab?: StaffChildTab;
  focusNoteId?: string;
  focusReflectionId?: string;
  autoOpenComments?: boolean;
}

export function StaffChildDetailScreen({
  child,
  activeStaffId,
  activeStaffName,
  onBackToList,
  initialTab,
  focusNoteId,
  focusReflectionId,
  autoOpenComments,
}: StaffChildDetailScreenProps) {
  const {
    data,
    updateChildProfile,
    deleteChild,
    updateChildPasscode,
    markChildReflectionsRead,
    markChildStaffNotesRead,
  } = useAppData();

  const [activeTab, setActiveTab] = useState<StaffChildTab>(initialTab ?? 'sky');
  const [selectedEntry, setSelectedEntry] = useState<ReflectionEntry | null>(null);
  const [weatherFilter, setWeatherFilter] = useState<string>('all');
  const [showPasscodeManager, setShowPasscodeManager] = useState(false);

  // Child edit panel state
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [editName, setEditName] = useState(child.name);
  const [editGrade, setEditGrade] = useState('');
  const [editPreschoolAge, setEditPreschoolAge] = useState<number>(0);
  const [editAffiliationId, setEditAffiliationId] = useState('');
  const [confirmDeleteChild, setConfirmDeleteChild] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeTab, child.id]);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [child.id, initialTab]);

  // Reset edit state when switching child
  useEffect(() => {
    setShowEditProfile(false);
    setShowPasscodeManager(false);
  }, [child.id]);

  const childReflections = useMemo(
    () =>
      data.reflections
        .filter((r) => r.childId === child.id)
        .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)),
    [child.id, data.reflections]
  );

  const filteredReflections = useMemo(() => {
    if (weatherFilter === 'all') return childReflections;
    return childReflections.filter((r) => r.weathers.includes(weatherFilter));
  }, [childReflections, weatherFilter]);

  const childNotes = useMemo(
    () => data.staffNotes.filter((n) => n.childId === child.id),
    [child.id, data.staffNotes]
  );

  const childSecretEntries = useMemo(
    () => data.secretEntries.filter((s) => s.childId === child.id),
    [child.id, data.secretEntries]
  );

  const latestReflectionTs = useMemo(
    () => getLatestReflectionTimestamp(childReflections),
    [childReflections]
  );
  const latestStaffNoteTs = useMemo(
    () => getLatestStaffNoteTimestamp(childNotes),
    [childNotes]
  );

  const unreadReflections = hasUnreadReflections(
    childReflections,
    data.staffReadState,
    activeStaffId,
    child.id
  );
  const unreadStaffNotes = hasUnreadStaffNotes(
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

  // Open targeted reflection modal when deep-linked from a notification
  useEffect(() => {
    if (!focusReflectionId) return;
    const target = childReflections.find((r) => r.id === focusReflectionId);
    if (target) {
      setWeatherFilter('all');
      setSelectedEntry(target);
    }
  }, [childReflections, focusReflectionId]);

  // Mark reflections read for this staff member when viewing 夜空 or 記録
  useEffect(() => {
    if ((activeTab === 'sky' || activeTab === 'records') && latestReflectionTs) {
      markChildReflectionsRead(activeStaffId, child.id, latestReflectionTs);
    }
  }, [activeStaffId, activeTab, child.id, latestReflectionTs, markChildReflectionsRead]);

  // Mark staff notes read for this staff member when viewing 育成記録
  useEffect(() => {
    if (activeTab === 'notes' && latestStaffNoteTs) {
      markChildStaffNotesRead(activeStaffId, child.id, latestStaffNoteTs);
    }
  }, [activeStaffId, activeTab, child.id, latestStaffNoteTs, markChildStaffNotesRead]);

  const openEditProfile = () => {
    if (showEditProfile) {
      setShowEditProfile(false);
      return;
    }
    const gradeState = getCurrentGradeState(child);
    setEditName(child.name);
    setEditGrade(gradeState.gradeLabel);
    setEditPreschoolAge(gradeState.preschoolAge ?? 0);
    setEditAffiliationId(
      child.affiliationId && data.affiliations.some((a) => a.id === child.affiliationId)
        ? child.affiliationId
        : ''
    );
    setShowPasscodeManager(false);
    setShowEditProfile(true);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) return;
    updateChildProfile(child.id, {
      name: editName,
      gradeLabel: editGrade,
      preschoolAge: editGrade === '未就学児' ? editPreschoolAge : undefined,
      affiliationId: editAffiliationId || undefined,
    });
    setShowEditProfile(false);
  };

  const affiliationName = getAffiliationName(child.affiliationId, data.affiliations);

  return (
    <div className="container">
      {/* Child Header */}
      <div className="card-panel" style={{ marginBottom: '22px' }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '14px',
          }}
        >
          <div>
            <button
              type="button"
              className="btn-link-quiet"
              style={{ marginBottom: '6px', paddingLeft: 0 }}
              onClick={onBackToList}
            >
              ← こども一覧へもどる
            </button>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <h1 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 600 }}>
                {child.name}
              </h1>
              {getCurrentGradeLabel(child) && (
                <span className="text-muted">{getCurrentGradeLabel(child)}</span>
              )}
              <span className="fact-pill" style={{ fontSize: '0.8rem' }}>
                {affiliationName}
              </span>
            </div>
            <div
              className="text-muted num-tabular"
              style={{ marginTop: '4px', fontSize: '0.86rem' }}
            >
              夜空の記録：{childReflections.length}件 ／ 育成記録：{childNotes.length}件
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => exportChildrenJson(data, child.id)}
            >
              JSON出力
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => exportReflectionsCsv(data, child.id)}
            >
              記録CSV出力
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => exportStaffNotesCsv(data, child.id)}
            >
              育成記録CSV出力
            </button>
            <button
              type="button"
              className="btn btn-sm btn-soft"
              onClick={openEditProfile}
            >
              こども情報を編集
            </button>
            <button
              type="button"
              className="btn btn-sm btn-soft"
              onClick={() => {
                setShowEditProfile(false);
                setShowPasscodeManager((prev) => !prev);
              }}
            >
              絵の合言葉の確認・再設定
            </button>
          </div>
        </div>

        {/* Edit Child Profile Panel */}
        {showEditProfile && (
          <form
            onSubmit={handleSaveProfile}
            style={{
              marginTop: '18px',
              paddingTop: '18px',
              borderTop: '1px solid var(--border-light)',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <h2 style={{ margin: 0, fontSize: '1.04rem', fontWeight: 600 }}>
              こども情報の編集
            </h2>

            <div className="grid-2">
              <div>
                <label className="field-label" htmlFor="edit-child-name">
                  名前・呼び名
                </label>
                <input
                  id="edit-child-name"
                  type="text"
                  className="input-field"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="field-label" htmlFor="edit-child-affiliation">
                  所属
                </label>
                <select
                  id="edit-child-affiliation"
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
                <label className="field-label" htmlFor="edit-child-grade">
                  学年・区分
                </label>
                <select
                  id="edit-child-grade"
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
                  <label className="field-label" htmlFor="edit-child-preschool-age">
                    未就学児の年齢（0〜5歳）
                  </label>
                  <select
                    id="edit-child-preschool-age"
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
                paddingTop: '8px',
              }}
            >
              <button
                type="button"
                className="btn-link-quiet"
                onClick={() => setConfirmDeleteChild(true)}
              >
                このこどもを削除
              </button>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() => setShowEditProfile(false)}
                >
                  キャンセル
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
        )}

        {showPasscodeManager && (
          <div
            style={{
              marginTop: '18px',
              paddingTop: '16px',
              borderTop: '1px solid var(--border-light)',
            }}
          >
            <div className="notice-box" style={{ marginBottom: '14px' }}>
              現在の絵の合言葉：<strong>{formatPasscodeLabels(child.passcode)}</strong>
            </div>
            <PasscodePad
              mode="create"
              title="新しい絵の合言葉を設定する"
              description="こどもが合言葉を忘れた場合などに、新しい3つの絵を設定できます"
              submitLabel="合言葉を書き換える"
              onSelectComplete={(passcode) => {
                updateChildPasscode(child.id, passcode);
                setShowPasscodeManager(false);
              }}
              onCancel={() => setShowPasscodeManager(false)}
            />
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="tab-bar" role="tablist" aria-label="詳細タブ">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'sky'}
          className={`tab-item ${activeTab === 'sky' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('sky')}
        >
          夜空
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'records'}
          className={`tab-item ${activeTab === 'records' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('records')}
        >
          記録（{childReflections.length}）
          {unreadReflections && (
            <span
              className="fact-pill"
              style={{
                marginLeft: '6px',
                padding: '1px 7px',
                fontSize: '0.72rem',
                backgroundColor: 'var(--green-50)',
                borderColor: 'var(--green-200)',
                color: 'var(--green-800)',
              }}
            >
              未読
            </span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'monthly'}
          className={`tab-item ${activeTab === 'monthly' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('monthly')}
        >
          月まとめ
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'notes'}
          className={`tab-item ${activeTab === 'notes' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('notes')}
        >
          育成記録（{childNotes.length}）
          {unreadStaffNotes && (
            <span
              className="fact-pill"
              style={{
                marginLeft: '6px',
                padding: '1px 7px',
                fontSize: '0.72rem',
                backgroundColor: 'var(--green-50)',
                borderColor: 'var(--green-200)',
                color: 'var(--green-800)',
              }}
            >
              未読
            </span>
          )}
          {unreadComments && (
            <span
              className="fact-pill"
              style={{
                marginLeft: '6px',
                padding: '1px 7px',
                fontSize: '0.72rem',
                backgroundColor: 'var(--green-50)',
                borderColor: 'var(--green-200)',
                color: 'var(--green-800)',
              }}
            >
              コメントあり
            </span>
          )}
          {unreadReplies && (
            <span
              className="fact-pill"
              style={{
                marginLeft: '6px',
                padding: '1px 7px',
                fontSize: '0.72rem',
                backgroundColor: 'var(--green-50)',
                borderColor: 'var(--green-200)',
                color: 'var(--green-800)',
              }}
            >
              返信あり
            </span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'secret'}
          className={`tab-item ${activeTab === 'secret' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('secret')}
        >
          秘密ポケット参照
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'sky' && (
        <section className="card-panel">
          <h2 className="heading-section">{child.name} さんの夜空</h2>
          <p className="field-hint">
            星をクリックすると、その回の記録内容を確認できます。
          </p>
          <NightSkyCanvas
            entries={childReflections}
            onSelectEntry={(entry) => setSelectedEntry(entry)}
            emptyMessage="まだ記録の星はありません。"
          />
        </section>
      )}

      {activeTab === 'records' && (
        <section className="card-panel">
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px',
              marginBottom: '16px',
              paddingBottom: '10px',
              borderBottom: '1px solid var(--border-light)',
            }}
          >
            <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600 }}>
              記録一覧
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <label htmlFor="staff-weather-filter" className="text-muted">
                天気で絞り込み：
              </label>
              <select
                id="staff-weather-filter"
                className="select-field"
                style={{ width: 'auto' }}
                value={weatherFilter}
                onChange={(e) => setWeatherFilter(e.target.value)}
              >
                <option value="all">すべて</option>
                {WEATHER_OPTIONS.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.emoji} {w.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredReflections.length === 0 ? (
            <p className="text-muted" style={{ margin: 0 }}>
              該当する記録はありません。
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {filteredReflections.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedEntry(entry)}
                  style={{
                    textAlign: 'left',
                    padding: '15px 18px',
                    border: '1px solid var(--border-light)',
                    borderRadius: '12px',
                    backgroundColor: 'var(--bg-page)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '8px',
                      marginBottom: '6px',
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>
                      {formatDateJa(entry.dateKey)} {formatTimeJa(entry.recordedAt)}
                    </span>
                    <span className="text-muted" style={{ fontSize: '0.82rem' }}>
                      深さ：{getDepthLabel(entry.depth)}
                    </span>
                  </div>
                  <div className="chip-group" style={{ marginBottom: '6px' }}>
                    {entry.weathers.map((w) => (
                      <span key={w} className="fact-pill">
                        {getWeatherEmoji(w)} {w}
                      </span>
                    ))}
                    {entry.feelings.map((f) => {
                      const em = getFeelingEmoji(f);
                      return (
                        <span key={f} className="fact-pill">
                          {em ? `${em} ` : ''}
                          {f}
                        </span>
                      );
                    })}
                    {entry.scenes.map((s) => (
                      <span key={s} className="fact-pill">
                        場面：{s}
                      </span>
                    ))}
                  </div>
                  {(entry.helpOrShowNote ||
                    entry.helpOrShowTags.some((t) => t !== 'いまはとくにない')) && (
                    <div className="handover-box" style={{ fontSize: '0.84rem' }}>
                      助けてほしいこと／見せたいもの：
                      {[
                        ...entry.helpOrShowTags.filter((t) => t !== 'いまはとくにない'),
                        entry.helpOrShowNote,
                      ]
                        .filter(Boolean)
                        .join(' ／ ')}
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === 'monthly' && (
        <MonthlySummaryPanel child={child} entries={data.reflections} />
      )}

      {activeTab === 'notes' && (
        <StaffNotesPanel
          child={child}
          notes={childNotes}
          activeStaffId={activeStaffId}
          activeStaffName={activeStaffName}
          focusNoteId={focusNoteId}
          autoOpenComments={autoOpenComments}
        />
      )}

      {activeTab === 'secret' && (
        <SecretAccessPanel
          child={child}
          secretEntries={childSecretEntries}
          accessLogs={data.secretAccessLogs}
          activeStaffName={activeStaffName}
        />
      )}

      <ReflectionDetailModal
        entry={selectedEntry}
        onClose={() => setSelectedEntry(null)}
        allowEdit={false}
      />

      <ConfirmDialog
        isOpen={confirmDeleteChild}
        title="こどもの削除"
        message={`「${child.name}」の登録情報および関連するすべての記録（夜空・秘密ポケット・育成記録）を削除しますか？`}
        confirmLabel="削除する"
        onConfirm={() => {
          setConfirmDeleteChild(false);
          deleteChild(child.id);
          onBackToList();
        }}
        onCancel={() => setConfirmDeleteChild(false)}
      />
    </div>
  );
}
