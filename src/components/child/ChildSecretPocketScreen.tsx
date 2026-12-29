import { useMemo, useState } from 'react';
import { useAppData } from '../../context/AppDataContext';
import { ChildProfile, SecretPocketEntry } from '../../types/models';
import { formatDateJa, formatTimeJa } from '../../utils/dateUtils';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { PasscodePad } from '../common/PasscodePad';

interface ChildSecretPocketScreenProps {
  child: ChildProfile;
  entries: SecretPocketEntry[];
}

export function ChildSecretPocketScreen({
  child,
  entries,
}: ChildSecretPocketScreenProps) {
  const { addSecretEntry, deleteSecretEntry } = useAppData();
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [title, setTitle] = useState('');
  const [feelingTag, setFeelingTag] = useState('');
  const [body, setBody] = useState('');
  const [pendingDeleteEntry, setPendingDeleteEntry] = useState<SecretPocketEntry | null>(
    null
  );

  const sortedEntries = useMemo(
    () => [...entries].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)),
    [entries]
  );

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return;
    addSecretEntry(child.id, title, body, feelingTag);
    setTitle('');
    setFeelingTag('');
    setBody('');
  };

  if (!isUnlocked) {
    return (
      <div className="container-narrow">
        <section
          className="card-panel-accent"
          style={{ maxWidth: '500px', margin: '0 auto' }}
        >
          <div style={{ textAlign: 'center', marginBottom: '20px' }}>
            <div
              style={{
                display: 'inline-block',
                padding: '3px 12px',
                borderRadius: '999px',
                backgroundColor: 'var(--green-50)',
                color: 'var(--green-800)',
                fontSize: '0.78rem',
                fontWeight: 600,
                marginBottom: '10px',
              }}
            >
              絵の合言葉で開けるポケット
            </div>
            <h1 style={{ margin: '0 0 8px', fontSize: '1.28rem', fontWeight: 600 }}>
              秘密ポケット
            </h1>
            <p className="text-muted" style={{ margin: 0, fontSize: '0.92rem' }}>
              絵の合言葉で開けるポケットです。
            </p>
          </div>

          <PasscodePad
            mode="verify"
            expectedPasscode={child.passcode}
            description="絵の合言葉を3つえらんで開いてください"
            onSuccess={() => setIsUnlocked(true)}
          />
        </section>
      </div>
    );
  }

  return (
    <div className="container-narrow">
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          marginBottom: '20px',
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '1.28rem', fontWeight: 600 }}>
            秘密ポケット
          </h1>
          <p className="text-muted" style={{ margin: '4px 0 0', fontSize: '0.88rem' }}>
            絵の合言葉で開けるポケットです。書き終えたら「ポケットをとじる」を押してください。
          </p>
        </div>
        <button
          type="button"
          className="btn btn-sm btn-outline"
          onClick={() => setIsUnlocked(false)}
        >
          ポケットをとじる
        </button>
      </div>

      {/* Write new entry */}
      <form
        onSubmit={handleSave}
        className="card-panel"
        style={{ marginBottom: '24px' }}
      >
        <h2 className="heading-section">ポケットにしまっておくメモ</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="grid-2">
            <div>
              <label className="field-label" htmlFor="secret-title">
                タイトル（書かなくても可）
              </label>
              <input
                id="secret-title"
                type="text"
                className="input-field"
                placeholder="例：まだ言葉にならないこと"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="secret-feeling">
                ひとこと気持ち（任意）
              </label>
              <input
                id="secret-feeling"
                type="text"
                className="input-field"
                placeholder="例：そわそわ、モヤモヤ"
                value={feelingTag}
                onChange={(e) => setFeelingTag(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="secret-body">
              内容
            </label>
            <textarea
              id="secret-body"
              className="textarea-field"
              style={{ minHeight: '110px' }}
              placeholder="夜空の一覧には出さず、ここにしまっておけます"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              required
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary" disabled={!body.trim()}>
              ポケットにしまう
            </button>
          </div>
        </div>
      </form>

      {/* Past secret entries */}
      <section className="card-panel">
        <h2 className="heading-section">
          しまっているメモ（{sortedEntries.length} 件）
        </h2>
        {sortedEntries.length === 0 ? (
          <p className="text-muted" style={{ margin: 0 }}>
            まだ何も入っていません。
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {sortedEntries.map((item) => (
              <article
                key={item.id}
                style={{
                  padding: '15px 18px',
                  borderRadius: '12px',
                  border: '1px solid var(--border-light)',
                  backgroundColor: 'var(--bg-page)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '8px',
                    marginBottom: '6px',
                  }}
                >
                  <div
                    style={{
                      fontSize: '0.84rem',
                      color: 'var(--green-800)',
                      fontWeight: 600,
                    }}
                  >
                    {formatDateJa(item.dateKey)} {formatTimeJa(item.recordedAt)}
                    {item.feelingTag && (
                      <span className="fact-pill" style={{ marginLeft: '10px' }}>
                        {item.feelingTag}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn-link-quiet"
                    onClick={() => setPendingDeleteEntry(item)}
                  >
                    消す
                  </button>
                </div>
                {item.title && (
                  <div style={{ fontWeight: 600, marginBottom: '4px' }}>{item.title}</div>
                )}
                <p style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: '0.94rem' }}>
                  {item.body}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        isOpen={pendingDeleteEntry !== null}
        title="秘密ポケットのメモ削除"
        message={
          pendingDeleteEntry
            ? `${formatDateJa(pendingDeleteEntry.dateKey)} のメモ${pendingDeleteEntry.title ? `「${pendingDeleteEntry.title}」` : ''}を削除しますか？`
            : ''
        }
        confirmLabel="削除する"
        onConfirm={() => {
          if (pendingDeleteEntry) {
            deleteSecretEntry(pendingDeleteEntry.id);
          }
          setPendingDeleteEntry(null);
        }}
        onCancel={() => setPendingDeleteEntry(null)}
      />
    </div>
  );
}
