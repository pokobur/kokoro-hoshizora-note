import { ReactNode } from 'react';
import { BrandMark } from '../common/BrandMark';
import { DriveStatusBadge } from '../common/DriveStatusBadge';

export type StaffNavView =
  | 'dashboard'
  | 'list'
  | 'growth'
  | 'handover'
  | 'detail'
  | 'settings';

interface StaffShellProps {
  activeStaffName: string;
  activeView: StaffNavView;
  unreadNotificationCount?: number;
  onNavigate: (
    view: 'dashboard' | 'list' | 'growth' | 'handover' | 'settings'
  ) => void;
  onLogout: () => void;
  children: ReactNode;
}

export function StaffShell({
  activeStaffName,
  activeView,
  unreadNotificationCount = 0,
  onNavigate,
  onLogout,
  children,
}: StaffShellProps) {
  return (
    <div className="surface-page">
      <header className="top-header-bar">
        <div className="top-header-inner">
          <div className="brand-lockup">
            <BrandMark size={14} />
            <span className="brand-title">こころの星空ノート</span>
            <span className="brand-sub">支援者画面</span>
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <span
              className="fact-pill"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-primary)',
                fontWeight: 600,
              }}
            >
              記録者：{activeStaffName}
            </span>

            <DriveStatusBadge onClick={() => onNavigate('settings')} />

            <nav className="nav-links" aria-label="支援者メニュー">
              <button
                type="button"
                className={`nav-link ${activeView === 'dashboard' ? 'is-active' : ''}`}
                onClick={() => onNavigate('dashboard')}
              >
                ダッシュボード
                {unreadNotificationCount > 0 && (
                  <span
                    className="fact-pill num-tabular"
                    style={{
                      marginLeft: '6px',
                      padding: '1px 7px',
                      fontSize: '0.74rem',
                      backgroundColor: 'var(--green-50)',
                      borderColor: 'var(--green-200)',
                      color: 'var(--green-800)',
                      fontWeight: 600,
                    }}
                  >
                    {unreadNotificationCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                className={`nav-link ${
                  activeView === 'list' || activeView === 'detail' ? 'is-active' : ''
                }`}
                onClick={() => onNavigate('list')}
              >
                こども一覧
              </button>
              <button
                type="button"
                className={`nav-link ${activeView === 'growth' ? 'is-active' : ''}`}
                onClick={() => onNavigate('growth')}
              >
                育成記録
              </button>
              <button
                type="button"
                className={`nav-link ${activeView === 'handover' ? 'is-active' : ''}`}
                onClick={() => onNavigate('handover')}
              >
                引き継ぎ
              </button>
              <button
                type="button"
                className={`nav-link ${activeView === 'settings' ? 'is-active' : ''}`}
                onClick={() => onNavigate('settings')}
              >
                データ連携・設定
              </button>
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={onLogout}
              >
                ログアウト
              </button>
            </nav>
          </div>
        </div>
      </header>

      <main>{children}</main>
    </div>
  );
}
