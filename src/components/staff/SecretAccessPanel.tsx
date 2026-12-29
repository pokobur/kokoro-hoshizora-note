import { useEffect, useMemo, useState } from 'react';
import { useAppData } from '../../context/AppDataContext';
import { formatFirebaseAuthError } from '../../services/firebase';
import { ChildProfile, SecretAccessLog, SecretPocketEntry } from '../../types/models';
import { formatDateJa, formatDateTimeJa, formatTimeJa } from '../../utils/dateUtils';

interface SecretAccessPanelProps {
  child: ChildProfile;
  accessLogs: SecretAccessLog[];
  activeStaffName: string;
}

export function SecretAccessPanel({
  child,
  accessLogs,
  activeStaffName,
}: SecretAccessPanelProps) {
  const { currentStaff, unlockChildSecretEntries, lockChildSecretEntries } =
    useAppData();
  const [reason, setReason] = useState('');
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlockedEntries, setUnlockedEntries] = useState<SecretPocketEntry[]>([]);

  const isEligibleStaff =
    currentStaff?.role === 'admin' ||
    !child.affiliationId ||
    currentStaff?.affiliationId === child.affiliationId;

  useEffect(() => {
    setIsUnlocked(false);
    setUnlockedEntries([]);
    setUnlockError(null);
    return () => {
      void lockChildSecretEntries(child.id);
    };
  }, [child.id, lockChildSecretEntries]);

  const sortedEntries = useMemo(
    () =>
      [...unlockedEntries].sort((a, b) =>
        b.recordedAt.localeCompare(a.recordedAt)
      ),
    [unlockedEntries]
  );

  const childLogs = useMemo(
    () =>
      accessLogs
        .filter((l) => l.childId === child.id)
        .sort((a, b) => b.accessedAt.localeCompare(a.accessedAt)),
    [accessLogs, child.id]
  );

  const entryCount = isUnlocked
    ? sortedEntries.length
    : (child.secretEntryCount ?? 0);

  const handleOpenWithReason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim() || !isEligibleStaff) return;
    setIsUnlocking(true);
    setUnlockError(null);
    try {
      const entries = await unlockChildSecretEntries(
        child.id,
        child.name,
        activeStaffName,
        reason
      );
      setUnlockedEntries(entries);
      setReason('');
      setIsUnlocked(true);
    } catch (err) {
      setUnlockError(formatFirebaseAuthError(err));
    } finally {
      setIsUnlocking(false);
    }
  };

  const handleCloseUnlocked = () => {
    setIsUnlocked(false);
    setUnlockedEntries([]);
    void lockChildSecretEntries(child.id);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <section className="card-panel-accent">
        <h2 className="heading-section">秘密ポケットの参照（支援者専用）</h2>
        <p className="text-muted" style={{ marginTop: 0 }}>
          秘密ポケットは本人が「絵の合言葉で開けるポケット」として使っています。安全確認や支援上どうしても必要な場合に限り、担当支援者が参照理由を記録したうえで内容を確認できます。
        </p>
        <p className="text-muted" style={{ marginTop: 0, fontSize: '0.84rem' }}>
          現在の件数：<strong className="num-tabular">{entryCount} 件</strong>
          （参照するたびに「誰が・いつ・どの子を・なぜ」がログに残り、通常のJSON/CSV出力には含まれません）
        </p>

        {!isEligibleStaff ? (
          <div className="notice-box" style={{ marginTop: '14px' }}>
            秘密ポケットの内容は、対象のこどもの所属を担当する支援者または管理者のみ参照できます。
          </div>
        ) : !isUnlocked ? (
          <form
            onSubmit={(e) => void handleOpenWithReason(e)}
            style={{
              marginTop: '14px',
              padding: '18px',
              backgroundColor: 'var(--bg-page)',
              border: '1px solid var(--border-light)',
              borderRadius: '12px',
            }}
          >
            <div className="text-muted" style={{ fontSize: '0.86rem', marginBottom: '10px' }}>
              参照する支援者：<strong>{activeStaffName}</strong>
            </div>
            <label className="field-label" htmlFor="secret-access-reason">
              参照理由（必須）
            </label>
            <textarea
              id="secret-access-reason"
              className="textarea-field"
              placeholder="例：安全面の確認のため、本人の了承のうえ内容を確認する"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
            {unlockError && (
              <div
                className="notice-box"
                style={{
                  marginTop: '10px',
                  borderColor: '#d9c5be',
                  backgroundColor: '#faf3f0',
                  color: '#7f4c3f',
                  fontSize: '0.86rem',
                }}
              >
                {unlockError}
              </div>
            )}
            <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isUnlocking || !reason.trim()}
              >
                {isUnlocking ? '参照ログを記録中…' : '理由を記録して参照する'}
              </button>
            </div>
          </form>
        ) : (
          <div style={{ marginTop: '16px' }}>
            <div
              className="notice-box notice-box-green"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px',
                marginBottom: '14px',
              }}
            >
              <span>参照ログを記録し、内容を表示しています。</span>
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={handleCloseUnlocked}
              >
                参照を終了してとじる
              </button>
            </div>

            {sortedEntries.length === 0 ? (
              <p className="text-muted">秘密ポケットに記録はありません。</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {sortedEntries.map((entry) => (
                  <article
                    key={entry.id}
                    style={{
                      padding: '15px 18px',
                      border: '1px solid var(--border-light)',
                      borderRadius: '12px',
                      backgroundColor: 'var(--bg-page)',
                    }}
                  >
                    <div
                      className="text-muted"
                      style={{ fontSize: '0.84rem', marginBottom: '4px' }}
                    >
                      {formatDateJa(entry.dateKey)} {formatTimeJa(entry.recordedAt)}
                      {entry.feelingTag && (
                        <span className="fact-pill" style={{ marginLeft: '8px' }}>
                          {entry.feelingTag}
                        </span>
                      )}
                    </div>
                    {entry.title && (
                      <div style={{ fontWeight: 600, marginBottom: '4px' }}>
                        {entry.title}
                      </div>
                    )}
                    <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{entry.body}</p>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Audit Log */}
      <section className="card-panel">
        <h3 className="heading-section">
          この子の秘密ポケット参照ログ（{childLogs.length} 件）
        </h3>
        {childLogs.length === 0 ? (
          <p className="text-muted" style={{ margin: 0 }}>
            これまでの参照履歴はありません。
          </p>
        ) : (
          <div className="audit-ledger">
            <div className="audit-ledger-head">
              <span>参照日時</span>
              <span>支援者</span>
              <span>対象</span>
              <span>理由</span>
            </div>
            {childLogs.map((log) => (
              <div key={log.id} className="audit-ledger-row">
                <span className="num-tabular">{formatDateTimeJa(log.accessedAt)}</span>
                <span>{log.staffName}</span>
                <span>{log.childName}</span>
                <span className="audit-ledger-reason">{log.reason}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
