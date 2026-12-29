import { useEffect, useMemo, useState } from 'react';
import { useAppData } from '../../context/AppDataContext';
import {
  ChildProfile,
  StaffNote,
  StaffNoteComment,
  StaffNoteReply,
} from '../../types/models';
import { formatDateJa, formatDateTimeJa, toDateKey } from '../../utils/dateUtils';
import {
  hasUnreadCommentsForNote,
  hasUnreadRepliesForNote,
} from '../../utils/notificationState';
import { ConfirmDialog } from '../common/ConfirmDialog';

interface StaffNotesPanelProps {
  child: ChildProfile;
  notes: StaffNote[];
  activeStaffId: string;
  activeStaffName: string;
  focusNoteId?: string;
  autoOpenComments?: boolean;
}

type NotesFilterMode = 'recent' | 'date' | 'all';

type PendingDeleteTarget =
  | { kind: 'note'; note: StaffNote }
  | { kind: 'comment'; noteId: string; comment: StaffNoteComment }
  | { kind: 'reply'; noteId: string; commentId: string; reply: StaffNoteReply };

const RECENT_LIMIT = 3;

export function StaffNotesPanel({
  child,
  notes,
  activeStaffId,
  activeStaffName,
  focusNoteId,
  autoOpenComments,
}: StaffNotesPanelProps) {
  const {
    data,
    addStaffNote,
    updateStaffNote,
    deleteStaffNote,
    addStaffNoteComment,
    deleteStaffNoteComment,
    addStaffNoteReply,
    deleteStaffNoteReply,
    markNoteCommentsAndRepliesRead,
  } = useAppData();

  const [editingNote, setEditingNote] = useState<StaffNote | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDeleteTarget | null>(null);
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

  // Comment & reply UI state per note
  const [expandedNoteIds, setExpandedNoteIds] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [replyingTo, setReplyingTo] = useState<{
    noteId: string;
    commentId: string;
  } | null>(null);
  const [replyDraft, setReplyDraft] = useState('');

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

  // Deep-link to a specific note / comment thread from notifications
  useEffect(() => {
    if (!focusNoteId) return;
    const target = notes.find((n) => n.id === focusNoteId);
    if (!target) return;

    if (onlyHandover && target.handover.trim().length === 0) {
      setOnlyHandover(false);
    }

    const isInRecent = notes
      .slice()
      .sort(
        (a, b) =>
          b.dateKey.localeCompare(a.dateKey) || b.createdAt.localeCompare(a.createdAt)
      )
      .slice(0, RECENT_LIMIT)
      .some((n) => n.id === focusNoteId);

    if (!isInRecent) {
      setFilterMode('all');
    }

    if (autoOpenComments) {
      setExpandedNoteIds((prev) => ({ ...prev, [focusNoteId]: true }));
      if (
        hasUnreadCommentsForNote(target, data.noteCommentReadState, activeStaffId) ||
        hasUnreadRepliesForNote(target, data.noteCommentReadState, activeStaffId)
      ) {
        markNoteCommentsAndRepliesRead(activeStaffId, focusNoteId);
      }
    }

    const timer = window.setTimeout(() => {
      const el = document.getElementById(`staff-note-${focusNoteId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);

    return () => window.clearTimeout(timer);
  }, [
    activeStaffId,
    autoOpenComments,
    data.noteCommentReadState,
    focusNoteId,
    markNoteCommentsAndRepliesRead,
    notes,
    onlyHandover,
  ]);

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

  const handleToggleComments = (note: StaffNote) => {
    const isCurrentlyOpen = Boolean(expandedNoteIds[note.id]);
    const nextOpen = !isCurrentlyOpen;
    setExpandedNoteIds((prev) => ({ ...prev, [note.id]: nextOpen }));
    if (
      nextOpen &&
      (hasUnreadCommentsForNote(note, data.noteCommentReadState, activeStaffId) ||
        hasUnreadRepliesForNote(note, data.noteCommentReadState, activeStaffId))
    ) {
      markNoteCommentsAndRepliesRead(activeStaffId, note.id);
    }
  };

  const handleSubmitComment = (e: React.FormEvent, noteId: string) => {
    e.preventDefault();
    const body = (commentDrafts[noteId] ?? '').trim();
    if (!body) return;
    addStaffNoteComment(noteId, activeStaffId, activeStaffName, body);
    setCommentDrafts((prev) => ({ ...prev, [noteId]: '' }));
    setExpandedNoteIds((prev) => ({ ...prev, [noteId]: true }));
  };

  const handleSubmitReply = (
    e: React.FormEvent,
    noteId: string,
    commentId: string
  ) => {
    e.preventDefault();
    const body = replyDraft.trim();
    if (!body) return;
    addStaffNoteReply(noteId, commentId, activeStaffId, activeStaffName, body);
    setReplyDraft('');
    setReplyingTo(null);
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
              {editingNote ? '育成記録を編集' : '新しい育成記録'}
            </h2>
            <div className="text-muted" style={{ fontSize: '0.82rem', marginTop: '2px' }}>
              こども画面には表示されず、職員同士で引き継ぎます。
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
              placeholder="次の担当職員へ伝えたい配慮・予定・見守りポイント"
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
              {editingNote ? '変更を保存する' : '育成記録を保存する'}
            </button>
          </div>
        </div>
      </form>

      {/* Existing Notes with Date Filter */}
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
            これまでの育成記録（全 {sortedAllNotes.length} 件）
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
            <label
              htmlFor="staff-notes-date-picker"
              className="text-muted"
              style={{ fontSize: '0.84rem' }}
            >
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
              ? `${formatDateJa(selectedDateKey)} の育成記録はありません。`
              : '表示できる育成記録はまだありません。'}
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {visibleNotes.map((note) => {
              const comments = note.comments ?? [];
              const totalCommentAndReplyCount =
                comments.length +
                comments.reduce((acc, c) => acc + (c.replies?.length ?? 0), 0);
              const unreadComments = hasUnreadCommentsForNote(
                note,
                data.noteCommentReadState,
                activeStaffId
              );
              const unreadReplies = hasUnreadRepliesForNote(
                note,
                data.noteCommentReadState,
                activeStaffId
              );
              const isCommentsOpen = Boolean(expandedNoteIds[note.id]);
              const isFocused = focusNoteId === note.id;

              return (
                <article
                  key={note.id}
                  id={`staff-note-${note.id}`}
                  style={{
                    padding: '15px 18px',
                    border: isFocused
                      ? '1.5px solid var(--green-600)'
                      : '1px solid var(--border-light)',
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
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: '8px',
                        fontWeight: 600,
                      }}
                    >
                      <span>{formatDateJa(note.dateKey)}</span>
                      <span className="text-muted" style={{ fontWeight: 400 }}>
                        記録者：{note.authorName}
                      </span>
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
                        onClick={() => setPendingDelete({ kind: 'note', note })}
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
                    <div
                      className="handover-box"
                      style={{ marginBottom: note.freeNote ? '8px' : 0 }}
                    >
                      <div style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                        引き継ぎ
                      </div>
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

                  {/* Comment & Reply Toggle */}
                  <div
                    style={{
                      marginTop: '12px',
                      paddingTop: '10px',
                      borderTop: '1px solid var(--border-light)',
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                    }}
                  >
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      onClick={() => handleToggleComments(note)}
                    >
                      {isCommentsOpen
                        ? `コメント・返信をとじる（${totalCommentAndReplyCount}件）`
                        : totalCommentAndReplyCount > 0
                        ? `コメント・返信をみる（${totalCommentAndReplyCount}件）`
                        : 'コメントを書く'}
                    </button>
                    {!isCommentsOpen && (unreadComments || unreadReplies) && (
                      <span className="text-muted" style={{ fontSize: '0.78rem' }}>
                        未読のやりとりがあります
                      </span>
                    )}
                  </div>

                  {/* Expanded Comment Thread */}
                  {isCommentsOpen && (
                    <div
                      style={{
                        marginTop: '12px',
                        padding: '14px',
                        borderRadius: '10px',
                        backgroundColor: 'var(--bg-card)',
                        border: '1px solid var(--border-light)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '12px',
                      }}
                    >
                      {comments.length === 0 ? (
                        <p className="text-muted" style={{ margin: 0, fontSize: '0.84rem' }}>
                          まだコメントはありません。
                        </p>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          {comments.map((comment) => {
                            const isOwnComment = comment.authorStaffId === activeStaffId;
                            const isReplyingHere =
                              replyingTo?.noteId === note.id &&
                              replyingTo?.commentId === comment.id;

                            return (
                              <div
                                key={comment.id}
                                style={{
                                  padding: '10px 12px',
                                  borderRadius: '8px',
                                  border: '1px solid var(--border-light)',
                                  backgroundColor: 'var(--bg-page)',
                                }}
                              >
                                <div
                                  style={{
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    gap: '6px',
                                    marginBottom: '4px',
                                  }}
                                >
                                  <div style={{ fontSize: '0.84rem' }}>
                                    <strong>{comment.authorName}</strong>
                                    <span
                                      className="text-muted num-tabular"
                                      style={{ marginLeft: '8px', fontSize: '0.78rem' }}
                                    >
                                      {formatDateTimeJa(comment.createdAt)}
                                    </span>
                                  </div>
                                  <div style={{ display: 'flex', gap: '10px' }}>
                                    <button
                                      type="button"
                                      className="btn-link-quiet"
                                      style={{ fontSize: '0.8rem' }}
                                      onClick={() => {
                                        if (isReplyingHere) {
                                          setReplyingTo(null);
                                          setReplyDraft('');
                                        } else {
                                          setReplyingTo({
                                            noteId: note.id,
                                            commentId: comment.id,
                                          });
                                          setReplyDraft('');
                                        }
                                      }}
                                    >
                                      {isReplyingHere ? '返信をとじる' : '返信する'}
                                    </button>
                                    {isOwnComment && (
                                      <button
                                        type="button"
                                        className="btn-link-quiet"
                                        style={{ fontSize: '0.8rem' }}
                                        onClick={() =>
                                          setPendingDelete({
                                            kind: 'comment',
                                            noteId: note.id,
                                            comment,
                                          })
                                        }
                                      >
                                        削除
                                      </button>
                                    )}
                                  </div>
                                </div>

                                <div
                                  style={{
                                    whiteSpace: 'pre-wrap',
                                    fontSize: '0.9rem',
                                  }}
                                >
                                  {comment.body}
                                </div>

                                {/* Replies under this parent comment */}
                                {(comment.replies?.length ?? 0) > 0 && (
                                  <div
                                    style={{
                                      marginTop: '10px',
                                      paddingLeft: '12px',
                                      borderLeft: '2px solid var(--green-200)',
                                      display: 'flex',
                                      flexDirection: 'column',
                                      gap: '8px',
                                    }}
                                  >
                                    {comment.replies.map((reply) => {
                                      const isOwnReply =
                                        reply.authorStaffId === activeStaffId;
                                      return (
                                        <div
                                          key={reply.id}
                                          style={{
                                            padding: '8px 10px',
                                            borderRadius: '8px',
                                            backgroundColor: 'var(--bg-card)',
                                            border: '1px solid var(--border-light)',
                                          }}
                                        >
                                          <div
                                            className="text-muted"
                                            style={{
                                              fontSize: '0.74rem',
                                              marginBottom: '2px',
                                            }}
                                          >
                                            ↳ {comment.authorName}さんのコメントへの返信
                                          </div>
                                          <div
                                            style={{
                                              display: 'flex',
                                              flexWrap: 'wrap',
                                              justifyContent: 'space-between',
                                              alignItems: 'center',
                                              gap: '6px',
                                              marginBottom: '3px',
                                            }}
                                          >
                                            <div style={{ fontSize: '0.82rem' }}>
                                              <strong>{reply.authorName}</strong>
                                              <span
                                                className="text-muted num-tabular"
                                                style={{
                                                  marginLeft: '8px',
                                                  fontSize: '0.76rem',
                                                }}
                                              >
                                                {formatDateTimeJa(reply.createdAt)}
                                              </span>
                                            </div>
                                            {isOwnReply && (
                                              <button
                                                type="button"
                                                className="btn-link-quiet"
                                                style={{ fontSize: '0.78rem' }}
                                                onClick={() =>
                                                  setPendingDelete({
                                                    kind: 'reply',
                                                    noteId: note.id,
                                                    commentId: comment.id,
                                                    reply,
                                                  })
                                                }
                                              >
                                                削除
                                              </button>
                                            )}
                                          </div>
                                          <div
                                            style={{
                                              whiteSpace: 'pre-wrap',
                                              fontSize: '0.88rem',
                                            }}
                                          >
                                            {reply.body}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}

                                {/* Reply composer */}
                                {isReplyingHere && (
                                  <form
                                    onSubmit={(e) =>
                                      handleSubmitReply(e, note.id, comment.id)
                                    }
                                    style={{
                                      marginTop: '10px',
                                      paddingLeft: '12px',
                                      borderLeft: '2px solid var(--green-200)',
                                      display: 'flex',
                                      flexDirection: 'column',
                                      gap: '8px',
                                    }}
                                  >
                                    <div
                                      className="text-muted"
                                      style={{ fontSize: '0.78rem' }}
                                    >
                                      {comment.authorName}さんのコメントへ返信（返信者：
                                      {activeStaffName}）
                                    </div>
                                    <textarea
                                      className="textarea-field"
                                      style={{ minHeight: '64px' }}
                                      placeholder="返信を入力…"
                                      value={replyDraft}
                                      onChange={(e) => setReplyDraft(e.target.value)}
                                    />
                                    <div
                                      style={{
                                        display: 'flex',
                                        justifyContent: 'flex-end',
                                        gap: '8px',
                                      }}
                                    >
                                      <button
                                        type="button"
                                        className="btn btn-sm btn-outline"
                                        onClick={() => {
                                          setReplyingTo(null);
                                          setReplyDraft('');
                                        }}
                                      >
                                        キャンセル
                                      </button>
                                      <button
                                        type="submit"
                                        className="btn btn-sm btn-primary"
                                        disabled={!replyDraft.trim()}
                                      >
                                        返信を保存
                                      </button>
                                    </div>
                                  </form>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* New comment composer */}
                      <form
                        onSubmit={(e) => handleSubmitComment(e, note.id)}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '8px',
                          paddingTop: comments.length > 0 ? '8px' : 0,
                          borderTop:
                            comments.length > 0
                              ? '1px solid var(--border-light)'
                              : 'none',
                        }}
                      >
                        <div className="text-muted" style={{ fontSize: '0.8rem' }}>
                          コメントを追加（記録者：{activeStaffName}・日時自動）
                        </div>
                        <textarea
                          className="textarea-field"
                          style={{ minHeight: '68px' }}
                          placeholder="この育成記録へのコメントを入力…"
                          value={commentDrafts[note.id] ?? ''}
                          onChange={(e) =>
                            setCommentDrafts((prev) => ({
                              ...prev,
                              [note.id]: e.target.value,
                            }))
                          }
                        />
                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                          <button
                            type="submit"
                            className="btn btn-sm btn-primary"
                            disabled={!(commentDrafts[note.id] ?? '').trim()}
                          >
                            コメントを保存
                          </button>
                        </div>
                      </form>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        isOpen={pendingDelete !== null}
        title={
          pendingDelete?.kind === 'comment'
            ? 'コメントの削除'
            : pendingDelete?.kind === 'reply'
            ? '返信の削除'
            : '育成記録の削除'
        }
        message={
          pendingDelete?.kind === 'note'
            ? `${formatDateJa(pendingDelete.note.dateKey)}（記録者：${pendingDelete.note.authorName}）の育成記録を削除しますか？`
            : pendingDelete?.kind === 'comment'
            ? `${pendingDelete.comment.authorName}さんのコメントを削除しますか？（このコメントへの返信も削除されます）`
            : pendingDelete?.kind === 'reply'
            ? `${pendingDelete.reply.authorName}さんの返信を削除しますか？`
            : ''
        }
        confirmLabel="削除する"
        onConfirm={() => {
          if (!pendingDelete) return;
          if (pendingDelete.kind === 'note') {
            deleteStaffNote(pendingDelete.note.id);
            if (editingNote?.id === pendingDelete.note.id) {
              resetForm();
            }
          } else if (pendingDelete.kind === 'comment') {
            deleteStaffNoteComment(pendingDelete.noteId, pendingDelete.comment.id);
          } else {
            deleteStaffNoteReply(
              pendingDelete.noteId,
              pendingDelete.commentId,
              pendingDelete.reply.id
            );
          }
          setPendingDelete(null);
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
