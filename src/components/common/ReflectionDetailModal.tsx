import { useState } from 'react';
import { getDepthLabel, getFeelingEmoji, getWeatherEmoji } from '../../data/options';
import { ReflectionEntry } from '../../types/models';
import { formatDateJa, formatTimeJa } from '../../utils/dateUtils';
import { ConfirmDialog } from './ConfirmDialog';

interface ReflectionDetailModalProps {
  entry: ReflectionEntry | null;
  onClose: () => void;
  allowEdit?: boolean;
  onEdit?: (entry: ReflectionEntry) => void;
  onDelete?: (entry: ReflectionEntry) => void;
}

export function ReflectionDetailModal({
  entry,
  onClose,
  allowEdit = false,
  onEdit,
  onDelete,
}: ReflectionDetailModalProps) {
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  if (!entry) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="記録の詳細"
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '12px',
            borderBottom: '1px solid var(--border-light)',
            paddingBottom: '12px',
            marginBottom: '16px',
          }}
        >
          <div>
            <div style={{ fontSize: '1.08rem', fontWeight: 600 }}>
              {formatDateJa(entry.dateKey)} {formatTimeJa(entry.recordedAt)}
            </div>
            <div className="text-muted" style={{ marginTop: '2px' }}>
              記録の深さ：{getDepthLabel(entry.depth)}
            </div>
          </div>
          <button type="button" className="btn btn-sm btn-outline" onClick={onClose}>
            とじる
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div>
            <div className="field-label">心の天気</div>
            {entry.weathers.length > 0 ? (
              <div className="chip-group">
                {entry.weathers.map((w) => (
                  <span key={w} className="fact-pill">
                    {getWeatherEmoji(w)} {w}
                  </span>
                ))}
              </div>
            ) : (
              <div className="text-muted">記録なし</div>
            )}
          </div>

          <div>
            <div className="field-label">気持ちの言葉</div>
            {entry.feelings.length > 0 ? (
              <div className="chip-group">
                {entry.feelings.map((f) => {
                  const em = getFeelingEmoji(f);
                  return (
                    <span key={f} className="fact-pill">
                      {em ? `${em} ` : ''}
                      {f}
                    </span>
                  );
                })}
              </div>
            ) : (
              <div className="text-muted">記録なし</div>
            )}
          </div>

          {(entry.scenes.length > 0 || entry.sceneNote) && (
            <div>
              <div className="field-label">あったこと（場面）</div>
              {entry.scenes.length > 0 && (
                <div className="chip-group" style={{ marginBottom: '6px' }}>
                  {entry.scenes.map((s) => (
                    <span key={s} className="fact-pill">
                      {s}
                    </span>
                  ))}
                </div>
              )}
              {entry.sceneNote && <p style={{ margin: 0 }}>{entry.sceneNote}</p>}
            </div>
          )}

          {(entry.bodyFeelings.length > 0 || entry.bodyNote) && (
            <div>
              <div className="field-label">からだの感じ</div>
              {entry.bodyFeelings.length > 0 && (
                <div className="chip-group" style={{ marginBottom: '6px' }}>
                  {entry.bodyFeelings.map((b) => (
                    <span key={b} className="fact-pill">
                      {b}
                    </span>
                  ))}
                </div>
              )}
              {entry.bodyNote && <p style={{ margin: 0 }}>{entry.bodyNote}</p>}
            </div>
          )}

          {entry.innerAnswer && (
            <div>
              <div className="field-label">こころに聞く一問</div>
              {entry.innerPrompt && (
                <div className="text-muted" style={{ marginBottom: '4px' }}>
                  問い：{entry.innerPrompt}
                </div>
              )}
              <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{entry.innerAnswer}</p>
            </div>
          )}

          {(entry.helpOrShowTags.length > 0 || entry.helpOrShowNote) && (
            <div>
              <div className="field-label">助けてほしいこと／見せたいもの</div>
              {entry.helpOrShowTags.length > 0 && (
                <div className="chip-group" style={{ marginBottom: '6px' }}>
                  {entry.helpOrShowTags.map((t) => (
                    <span key={t} className="fact-pill">
                      {t}
                    </span>
                  ))}
                </div>
              )}
              {entry.helpOrShowNote && (
                <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{entry.helpOrShowNote}</p>
              )}
            </div>
          )}

          {(entry.tomorrowWishTags.length > 0 || entry.tomorrowWishNote) && (
            <div>
              <div className="field-label">明日の小さな願い</div>
              {entry.tomorrowWishTags.length > 0 && (
                <div className="chip-group" style={{ marginBottom: '6px' }}>
                  {entry.tomorrowWishTags.map((t) => (
                    <span key={t} className="fact-pill">
                      {t}
                    </span>
                  ))}
                </div>
              )}
              {entry.tomorrowWishNote && (
                <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{entry.tomorrowWishNote}</p>
              )}
            </div>
          )}

          {entry.freeNote && (
            <div>
              <div className="field-label">自由記述</div>
              <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{entry.freeNote}</p>
            </div>
          )}
        </div>

        {allowEdit && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: '22px',
              paddingTop: '14px',
              borderTop: '1px solid var(--border-light)',
            }}
          >
            {onDelete ? (
              <button
                type="button"
                className="btn-link-quiet"
                onClick={() => setConfirmDeleteOpen(true)}
              >
                この記録を消す
              </button>
            ) : (
              <span />
            )}
            {onEdit && (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => onEdit(entry)}
              >
                この記録を書き直す
              </button>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={confirmDeleteOpen}
        title="記録の削除"
        message={`${formatDateJa(entry.dateKey)} ${formatTimeJa(entry.recordedAt)} の記録を削除しますか？`}
        confirmLabel="削除する"
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          onDelete?.(entry);
        }}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
