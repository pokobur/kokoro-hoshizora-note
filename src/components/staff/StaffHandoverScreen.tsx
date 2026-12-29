import { useMemo, useState } from 'react';
import { useAppData } from '../../context/AppDataContext';
import { getFeelingEmoji, getWeatherEmoji } from '../../data/options';
import { formatDateJa, formatTimeJa, toDateKey } from '../../utils/dateUtils';
import { getCurrentGradeLabel } from '../../utils/gradeUtils';
import { getAffiliationName } from '../../utils/readState';
import { computeFactualSigns } from '../../utils/signs';

interface StaffHandoverScreenProps {
  onSelectChild: (childId: string) => void;
}

function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return toDateKey(dt);
}

function dateKeyToEndOfDay(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d, 23, 59, 59, 999);
}

export function StaffHandoverScreen({ onSelectChild }: StaffHandoverScreenProps) {
  const { data } = useAppData();
  const todayKey = toDateKey(new Date());

  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [onlyWithStaffNotes, setOnlyWithStaffNotes] = useState(false);

  // All dates that have either a staff note or a child reflection
  const availableDates = useMemo(() => {
    const map = new Map<string, { notes: number; reflections: number }>();
    for (const note of data.staffNotes) {
      const cur = map.get(note.dateKey) ?? { notes: 0, reflections: 0 };
      cur.notes += 1;
      map.set(note.dateKey, cur);
    }
    for (const ref of data.reflections) {
      const cur = map.get(ref.dateKey) ?? { notes: 0, reflections: 0 };
      cur.reflections += 1;
      map.set(ref.dateKey, cur);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([dateKey, counts]) => ({ dateKey, ...counts }));
  }, [data.reflections, data.staffNotes]);

  const referenceDate = useMemo(
    () => dateKeyToEndOfDay(selectedDateKey),
    [selectedDateKey]
  );

  const dayItems = useMemo(() => {
    return data.children.map((child) => {
      const allEntries = data.reflections
        .filter((r) => r.childId === child.id)
        .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));

      // Compute signs up to the selected date so past dates reflect that day's context
      const entriesUpToDate = allEntries.filter((r) => r.dateKey <= selectedDateKey);
      const signs = computeFactualSigns(entriesUpToDate, referenceDate);

      const dayReflections = allEntries.filter((r) => r.dateKey === selectedDateKey);
      const dayStaffNotes = data.staffNotes
        .filter((n) => n.childId === child.id && n.dateKey === selectedDateKey)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      return {
        child,
        gradeLabel: getCurrentGradeLabel(child, referenceDate),
        affiliationName: getAffiliationName(child.affiliationId, data.affiliations),
        signs,
        dayReflections,
        dayStaffNotes,
      };
    });
  }, [
    data.affiliations,
    data.children,
    data.reflections,
    data.staffNotes,
    referenceDate,
    selectedDateKey,
  ]);

  const visibleItems = useMemo(() => {
    const filtered = onlyWithStaffNotes
      ? dayItems.filter((item) => item.dayStaffNotes.length > 0)
      : dayItems;

    // Show children who have staff notes or reflections on that day first
    return [...filtered].sort((a, b) => {
      const aActive = a.dayStaffNotes.length > 0 ? 2 : a.dayReflections.length > 0 ? 1 : 0;
      const bActive = b.dayStaffNotes.length > 0 ? 2 : b.dayReflections.length > 0 ? 1 : 0;
      return bActive - aActive;
    });
  }, [dayItems, onlyWithStaffNotes]);

  const dayNoteTotal = dayItems.reduce((sum, i) => sum + i.dayStaffNotes.length, 0);
  const dayReflectionTotal = dayItems.reduce((sum, i) => sum + i.dayReflections.length, 0);

  return (
    <div className="container">
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: '14px',
          marginBottom: '18px',
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 500 }}>
            引き継ぎ（日別一覧）
          </h1>
          <p className="text-muted" style={{ margin: '4px 0 0' }}>
            選んだ日の支援者記録と変化のサインをこどもごとにまとめて確認できます。
          </p>
        </div>

        <div
          className="num-tabular"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '8px',
            fontSize: '0.84rem',
          }}
        >
          <span className="fact-pill">支援者記録：{dayNoteTotal}件</span>
          <span className="fact-pill">こどもの記録：{dayReflectionTotal}件</span>
        </div>
      </div>

      {/* Date Navigation & Filter Controls */}
      <section className="card-panel" style={{ marginBottom: '20px', padding: '20px 24px' }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <label
            htmlFor="handover-date-input"
            className="field-label"
            style={{ margin: 0 }}
          >
            日付：
          </label>
          <input
            id="handover-date-input"
            type="date"
            className="input-field"
            style={{ width: 'auto' }}
            value={selectedDateKey}
            onChange={(e) => {
              if (e.target.value) setSelectedDateKey(e.target.value);
            }}
          />

          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => setSelectedDateKey((prev) => addDaysToDateKey(prev, -1))}
            >
              ← 前日
            </button>
            <button
              type="button"
              className={`btn btn-sm ${selectedDateKey === todayKey ? 'btn-soft' : 'btn-outline'}`}
              onClick={() => setSelectedDateKey(todayKey)}
            >
              今日
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => setSelectedDateKey((prev) => addDaysToDateKey(prev, 1))}
            >
              翌日 →
            </button>
          </div>

          {availableDates.length > 0 && (
            <select
              aria-label="記録のある日から選ぶ"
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
                  {formatDateJa(d.dateKey)}（支援者 {d.notes} / 記録 {d.reflections}）
                </option>
              ))}
            </select>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            marginTop: '12px',
            paddingTop: '12px',
            borderTop: '1px solid var(--border-light)',
          }}
        >
          <span style={{ fontWeight: 600 }}>{formatDateJa(selectedDateKey)}</span>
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
              checked={onlyWithStaffNotes}
              onChange={(e) => setOnlyWithStaffNotes(e.target.checked)}
            />
            この日に支援者記録があるこどものみ表示
          </label>
        </div>
      </section>

      {/* Per-Child Handover Cards */}
      {data.children.length === 0 ? (
        <div className="card-panel">
          <p className="text-muted" style={{ margin: 0 }}>
            まだこどもが登録されていません。
          </p>
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="card-panel">
          <p className="text-muted" style={{ margin: 0 }}>
            {formatDateJa(selectedDateKey)} の支援者記録はありません。
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {visibleItems.map(
            ({
              child,
              gradeLabel,
              affiliationName,
              signs,
              dayReflections,
              dayStaffNotes,
            }) => (
              <article key={child.id} className="card-panel">
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                    paddingBottom: '12px',
                    marginBottom: '14px',
                    borderBottom: '1px solid var(--border-light)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'baseline',
                      gap: '10px',
                    }}
                  >
                    <h2 style={{ margin: 0, fontSize: '1.16rem', fontWeight: 600 }}>
                      {child.name}
                    </h2>
                    {gradeLabel && <span className="text-muted">{gradeLabel}</span>}
                    <span className="fact-pill" style={{ fontSize: '0.78rem' }}>
                      {affiliationName}
                    </span>
                    {dayReflections.length > 0 && (
                      <span
                        className="fact-pill"
                        style={{
                          backgroundColor: 'var(--green-50)',
                          borderColor: 'var(--green-200)',
                          color: 'var(--green-800)',
                          fontWeight: 600,
                        }}
                      >
                        この日の記録あり（{dayReflections.length}件）
                      </span>
                    )}
                    {dayStaffNotes.length > 0 && (
                      <span
                        className="fact-pill"
                        style={{
                          backgroundColor: 'var(--green-50)',
                          borderColor: 'var(--green-200)',
                          color: 'var(--green-800)',
                          fontWeight: 600,
                        }}
                      >
                        この日の支援者記録あり（{dayStaffNotes.length}件）
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={() => onSelectChild(child.id)}
                  >
                    詳細をみる
                  </button>
                </div>

                {/* Factual Change Signs */}
                <div style={{ marginBottom: '14px' }}>
                  <span
                    className="text-muted"
                    style={{ fontSize: '0.82rem', marginRight: '8px' }}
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

                {/* Child's Reflections on This Day (if any) */}
                {dayReflections.length > 0 && (
                  <div
                    style={{
                      marginBottom: '14px',
                      padding: '12px 16px',
                      borderRadius: '10px',
                      border: '1px solid var(--border-light)',
                      backgroundColor: 'var(--bg-page)',
                    }}
                  >
                    <div
                      className="text-muted"
                      style={{ fontSize: '0.82rem', fontWeight: 600, marginBottom: '6px' }}
                    >
                      この日のこどもの記録
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {dayReflections.map((ref) => (
                        <div key={ref.id} style={{ fontSize: '0.9rem' }}>
                          <span className="text-muted num-tabular" style={{ marginRight: '8px' }}>
                            {formatTimeJa(ref.recordedAt)}
                          </span>
                          {ref.weathers.length > 0 && (
                            <span style={{ marginRight: '8px' }}>
                              {ref.weathers
                                .map((w) => `${getWeatherEmoji(w)}${w}`)
                                .join('・')}
                            </span>
                          )}
                          {ref.feelings.length > 0 && (
                            <span>
                              {ref.feelings
                                .map((f) => {
                                  const em = getFeelingEmoji(f);
                                  return em ? `${em}${f}` : f;
                                })
                                .join('、')}
                            </span>
                          )}
                          {(ref.helpOrShowNote ||
                            ref.helpOrShowTags.some((t) => t !== 'いまはとくにない')) && (
                            <div
                              className="text-muted"
                              style={{ fontSize: '0.84rem', marginTop: '3px' }}
                            >
                              助けてほしいこと／見せたいもの：
                              {[
                                ...ref.helpOrShowTags.filter(
                                  (t) => t !== 'いまはとくにない'
                                ),
                                ref.helpOrShowNote,
                              ]
                                .filter(Boolean)
                                .join(' ／ ')}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Staff Notes on This Day */}
                {dayStaffNotes.length === 0 ? (
                  <p className="text-muted" style={{ margin: 0, fontSize: '0.88rem' }}>
                    この日の支援者記録はありません。
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {dayStaffNotes.map((note) => (
                      <div
                        key={note.id}
                        style={{
                          padding: '14px 16px',
                          borderRadius: '10px',
                          border: '1px solid var(--border-light)',
                          backgroundColor: 'var(--bg-page)',
                        }}
                      >
                        <div
                          className="text-muted"
                          style={{ fontSize: '0.82rem', marginBottom: '6px' }}
                        >
                          記録者：<strong>{note.authorName}</strong>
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
                      </div>
                    ))}
                  </div>
                )}
              </article>
            )
          )}
        </div>
      )}
    </div>
  );
}
