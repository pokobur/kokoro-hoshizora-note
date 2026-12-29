import { useDriveSync } from '../../context/DriveSyncContext';

interface DriveStatusBadgeProps {
  onClick?: () => void;
}

export function DriveStatusBadge({ onClick }: DriveStatusBadgeProps) {
  const { isConnected, isConnecting, isSyncing, hasPendingSync } = useDriveSync();

  let label = 'クラウド保存中（Drive未連携）';
  let dotClass = 'status-dot';

  if (isConnecting || isSyncing) {
    label = 'Drive同期中…';
    dotClass = 'status-dot is-online';
  } else if (isConnected && hasPendingSync) {
    label = 'Googleドライブ連携中（未同期あり）';
    dotClass = 'status-dot is-pending';
  } else if (isConnected) {
    label = 'Googleドライブ連携中';
    dotClass = 'status-dot is-online';
  } else if (hasPendingSync) {
    label = 'クラウド保存中（Drive未同期）';
    dotClass = 'status-dot is-pending';
  }

  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '7px',
        padding: '6px 12px',
        borderRadius: '999px',
        backgroundColor: isConnected ? 'var(--green-50)' : 'var(--bg-subtle)',
        border: `1px solid ${isConnected ? 'var(--green-200)' : 'var(--border-light)'}`,
        color: isConnected ? 'var(--green-800)' : 'var(--text-secondary)',
        fontSize: '0.8rem',
        fontWeight: 500,
      }}
      title="Googleドライブ連携とバックアップ設定をひらく"
    >
      <span className={dotClass} />
      <span>{label}</span>
    </button>
  );
}
