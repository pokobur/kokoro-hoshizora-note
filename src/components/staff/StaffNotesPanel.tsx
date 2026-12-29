import { useEffect, useMemo, useState } from 'react';
import { useAppData } from '../../context/AppDataContext';
import { ChildProfile, StaffNote } from '../../types/models';
import { formatDateJa, toDateKey } from '../../utils/dateUtils';
import { ConfirmDialog } from '../common/ConfirmDialog';

interface StaffNotesPanelProps {
  child: ChildProfile;
  notes: StaffNote[];
  activeStaffId: string;
  activeStaffName: string;
}

type NotesFilterMode = 'recent' | 'date' | 'all';

const RECENT_LIMIT = 3;

export function StaffNotesPanel({
  child,
  notes,
  activeStaffId,
  activeStaffName,
}: StaffNotesPanelProps) {
  const { addStaffNote, updateStaffNote, deleteStaffNote } = useAppData();

  const [editingNote, setEditingNote] = useState<StaffNote | null>(null);
  const [pendingDeleteNote, setPendingDeleteNote] = useState<StaffNote | null>(null);
  const [dateKey, setDateKey] = useState(() => toDateKey(new Date()));
  const [observation, setObservation] = useState('');
  const [interaction, setInteraction] = useState('');
  const [handover, setHandover] = useState('');
  const [freeNote, setFreeNote] = useState('');
  const [onlyHandover, setOnlyHandover] = useState(false);

  // Filter state: default to recent only so long history does not stack vertically
  const [filterMode, setFilterMode] = useState<NotesFilterMode>('recent');
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => {
    const sorted = [...notes].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
    return sorted[0]?.dateKey ?? toDateKey(new Date());
  });

  const sortedAllNotes = useMemo(() => {
    const base = [...notes].sort(
      (a, b) =>
        b.dateKey.localeCompare(a.dateKey) || b.createdAt.localeCompare(a.createdAt)
    );
    return onlyHandover ? base.filter((n) => n.handover.trim().length > 0) : base;
  }, [notes, onlyHandover]);

  const availableDates = useMemo(() => {
    const countMap = new Map<string, number>();
    for (const note of sortedAllNotes) {
      countMap.set(note.dateKey, (countMap.get(note.dateKey) ?? 0) + 1);
    }
    return Array.from(countMap.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([dk, count]) => ({ dateKey: dk, count }));
  }, [sortedAllNotes]);

  useEffect(() => {
    if (availableDates.length === 0) return;
    if (!availableDates.some((d) => d.dateKey === selectedDateKey)) {
      setSelectedDateKey(availableDates[0].dateKey);
    }
  }, [availableDates, selectedDateKey]);

  const visibleNotes = useMemo(() => {
    if (filterMode === 'recent') {
      return sortedAllNotes.slice(0, RECENT_LIMIT);
    }
    if (filterMode === 'date') {
      return sortedAllNotes.filter((n) => n.dateKey === selectedDateKey);
    }
    return sortedAllNotes;
  }, [filterMode, selectedDateKey, sortedAllNotes]);

  const currentDateIdx = availableDates.findIndex((d) => d.dateKey === selectedDateKey);
  const hasOlderDate =
    currentDateIdx !== -1 && currentDateIdx < availableDates.length - 1;
  const hasNewerDate = currentDateIdx > 0;

  const resetForm = () => {
    setEditingNote(null);
    setDateKey(toDateKey(new Date()));
    setObservation('');
    setInteraction('');
    setHandover('');
    setFreeNote('');
  };

  const handleStartEdit = (note: StaffNote) => {
    setEditingNote(note);
    setDateKey(note.dateKey);
    setObservation(note.observation);
    setInteraction(note.interaction);
    setHandover(note.handover);
    setFreeNote(note.freeNote);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !observation.trim() &&
      !interaction.trim() &&
      !handover.trim() &&
      !freeNote.trim()
    ) {
      return;
    }

    if (editingNote) {
      updateStaffNote(
        editingNote.id,
        {
          dateKey,
          observation,
          interaction,
          handover,
          freeNote,
        },
        activeStaffId
      );
      if (filterMode === 'date') {
        setSelectedDateKey(dateKey);
      }
      resetForm();
      return;
    }

    addStaffNote(
      {
        childId: child.id,
        dateKey,
        authorName: activeStaffName,
        observation,
        interaction,
        handover,
        freeNote,
      },
      activeStaffId
    );
    if (filterMode === 'date') {
      setSelectedDateKey(dateKey);
    }
    resetForm();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <form onSubmit={handleSubmit} className="card-panel">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            marginBottom: '12px',
            paddingBottom: '10px',
            borderBottom: '1px solid var(--border-light)',
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600 }}>
              {editingNote ? '支援者記録を編集' : '新しい支援者記録'}
            </h2>
            <div className="text-muted" style={{ fontSize: '0.82rem', marginTop: '2px' }}>
              こども画面には表示されず、支援者同士で引き継ぎます。
            </div>
          </div>
          <div className="text-muted" style={{ fontSize: '0.86rem' }}>
            記録者：{editingNote ? editingNote.authorName : activeStaffName}（自動）
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ maxWidth: '220px' }}>
            <label className="field-label" htmlFor="staff-note-date">
              日付（自動・変更可）
            </label>
            <input
              id="staff-note-date"
              type="date"
              className="input-field"
              value={dateKey}
              onChange={(e) => setDateKey(e.target.value)}
            />
          </div>

          <div>
            <label className="field-label" htmlFor="staff-note-obs">
              様子（事実）
            </label>
            <textarea
              id="staff-note-obs"
              className="textarea-field"
              placeholder="見られた行動や表情、生活リズムなど、事実を中心に記入します"
              value={observation}
              onChange={(e) => setObservation(e.target.value)}
            />
          </div>

          <div>
            <label className="field-label" htmlFor="staff-note-int">
              関わり・反応・気になったこと
            </label>
            <textarea
              id="staff-note-int"
              className="textarea-field"
              placeholder="声かけや対応、その後の本人の反応など"
              value={interaction}
              onChange={(e) => setInteraction(e.target.value)}
            />
          </div>

          <div>
            <label className="field-label" htmlFor="staff-note-handover">
              引き継ぎ
            </label>
            <textarea
              id="staff-note-handover"
              className="textarea-field"
              placeholder="次の担当支援者へ伝えたい配慮・予定・見守りポイント"
              value={handover}
              onChange={(e) => setHandover(e.target.value)}
            />
          </div>

          <div>
            <label className="field-label" htmlFor="staff-note-free">
              自由記述
            </label>
            <textarea
              id="staff-note-free"
              className="textarea-field"
              placeholder="補足事項があれば記入します（任意）"
              value={freeNote}
              onChange={(e) => setFreeNote(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            {editingNote && (
              <button
                type="button"
                className="btn btn-outline"
                onClick={resetForm}
              >
                キャンセル
              </button>
            )}
            <button type="submit" className="btn btn-primary">
              {editingNote ? '変更を保存する' : '支援者記録を保存する'}
            </button>
          </div>
        </div>
      </form>

      {/* Existing Staff Notes with Date Filter */}
      <section className="card-panel">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            marginBottom: '14px',
            paddingBottom: '10px',
            borderBottom: '1px solid var(--border-light)',
          }}
        >
          <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600 }}>
            これまでの支援者記録（全 {sortedAllNotes.length} 件）
          </h2>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '0.86rem',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={onlyHandover}
              onChange={(e) => setOnlyHandover(e.target.checked)}
            />
            引き継ぎありのみ表示
          </label>
        </div>

        {/* Filter Controls */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            marginBottom: '16px',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            <button
              type="button"
              className={`btn btn-sm ${filterMode === 'recent' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setFilterMode('recent')}
            >
              直近分
            </button>
            <button
              type="button"
              className={`btn btn-sm ${filterMode === 'date' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setFilterMode('date')}
            >
              日ごとにみる
            </button>
            <button
              type="button"
              className={`btn btn-sm ${filterMode === 'all' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setFilterMode('all')}
            >
              すべて表示
            </button>
          </div>

          <span className="text-muted num-tabular" style={{ fontSize: '0.84rem' }}>
            {filterMode === 'recent' &&
              `直近 ${Math.min(RECENT_LIMIT, sortedAllNotes.length)} 件を表示中`}
            {filterMode === 'date' &&
              `${formatDateJa(selectedDateKey)} の記録：${visibleNotes.length} 件`}
            {filterMode === 'all' && `全 ${visibleNotes.length} 件を表示中`}
          </span>
        </div>

        {filterMode === 'date' && (
          <div
            className="notice-box"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '10px',
              marginBottom: '16px',
            }}
          >
            <label htmlFor="staff-notes-date-picker" className="text-muted" style={{ fontSize: '0.84rem' }}>
              日付を選択：
            </label>
            <input
              id="staff-notes-date-picker"
              type="date"
              className="input-field"
              style={{ width: 'auto' }}
              value={selectedDateKey}
              onChange={(e) => setSelectedDateKey(e.target.value)}
            />

            {availableDates.length > 0 && (
              <>
                <select
                  aria-label="記録のある日付から選ぶ"
                  className="select-field"
                  style={{ width: 'auto' }}
                  value={
                    availableDates.some((d) => d.dateKey === selectedDateKey)
                      ? selectedDateKey
                      : ''
                  }
                  onChange={(e) => {
                    if (e.target.value) setSelectedDateKey(e.target.value);
                  }}
                >
                  {!availableDates.some((d) => d.dateKey === selectedDateKey) && (
                    <option value="">記録のある日から選ぶ…</option>
                  )}
                  {availableDates.map((d) => (
                    <option key={d.dateKey} value={d.dateKey}>
                      {formatDateJa(d.dateKey)}（{d.count}件）
                    </option>
                  ))}
                </select>

                <div style={{ display: 'flex', gap: '6px', marginLeft: 'auto' }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    disabled={!hasOlderDate}
                    onClick={() => {
                      if (hasOlderDate) {
                        setSelectedDateKey(availableDates[currentDateIdx + 1].dateKey);
                      }
                    }}
                  >
                    ← 前の記録日
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    disabled={!hasNewerDate}
                    onClick={() => {
                      if (hasNewerDate) {
                        setSelectedDateKey(availableDates[currentDateIdx - 1].dateKey);
                      }
                    }}
                  >
                    次の記録日 →
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {visibleNotes.length === 0 ? (
          <p className="text-muted" style={{ margin: 0 }}>
            {filterMode === 'date'
              ? `${formatDateJa(selectedDateKey)} の支援者記録はありません。`
              : '表示できる支援者記録はまだありません。'}
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {visibleNotes.map((note) => (
              <article
                key={note.id}
                style={{
                  padding: '15px 18px',
                  border: '1px solid var(--border-light)',
                  borderRadius: '12px',
                  backgroundColor: 'var(--bg-page)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '8px',
                    marginBottom: '8px',
                  }}
                >
                  <div style={{ fontWeight: 600 }}>
                    {formatDateJa(note.dateKey)}
                    <span className="text-muted" style={{ marginLeft: '10px', fontWeight: 400 }}>
                      記録者：{note.authorName}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button
                      type="button"
                      className="btn-link-quiet"
                      onClick={() => handleStartEdit(note)}
                    >
                      編集
                    </button>
                    <button
                      type="button"
                      className="btn-link-quiet"
                      onClick={() => setPendingDeleteNote(note)}
                    >
                      削除
                    </button>
                  </div>
                </div>

                {note.observation && (
                  <div style={{ marginBottom: '8px' }}>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>
                      様子（事実）
                    </div>
                    <div style={{ whiteSpace: 'pre-wrap' }}>{note.observation}</div>
                  </div>
                )}

                {note.interaction && (
                  <div style={{ marginBottom: '8px' }}>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>
                      関わり・反応・気になったこと
                    </div>
                    <div style={{ whiteSpace: 'pre-wrap' }}>{note.interaction}</div>
                  </div>
                )}

                {note.handover && (
                  <div className="handover-box" style={{ marginBottom: note.freeNote ? '8px' : 0 }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 600 }}>引き継ぎ</div>
                    <div style={{ whiteSpace: 'pre-wrap' }}>{note.handover}</div>
                  </div>
                )}

                {note.freeNote && (
                  <div>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>
                      自由記述
                    </div>
                    <div style={{ whiteSpace: 'pre-wrap' }}>{note.freeNote}</div>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        isOpen={pendingDeleteNote !== null}
        title="支援者記録の削除"
        message={
          pendingDeleteNote
            ? `${formatDateJa(pendingDeleteNote.dateKey)}（記録者：${pendingDeleteNote.authorName}）の支援者記録を削除しますか？`
            : ''
        }
        confirmLabel="削除する"
        onConfirm={() => {
          if (pendingDeleteNote) {
            deleteStaffNote(pendingDeleteNote.id);
            if (editingNote?.id === pendingDeleteNote.id) {
              resetForm();
            }
          }
          setPendingDeleteNote(null);
        }}
        onCancel={() => setPendingDeleteNote(null)}
      />
    </div>
  );
}
