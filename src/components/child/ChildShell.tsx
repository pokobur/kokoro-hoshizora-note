import { ReactNode } from 'react';
import { ChildProfile } from '../../types/models';
import { getCurrentGradeLabel } from '../../utils/gradeUtils';
import { BrandMark } from '../common/BrandMark';

export type ChildTab = 'home' | 'record' | 'sky' | 'secret';

interface ChildShellProps {
  child: ChildProfile;
  activeTab: ChildTab;
  onChangeTab: (tab: ChildTab) => void;
  onExit: () => void;
  children: ReactNode;
}

export function ChildShell({
  child,
  activeTab,
  onChangeTab,
  onExit,
  children,
}: ChildShellProps) {
  return (
    <div className="surface-page">
      <header className="top-header-bar">
        <div className="top-header-inner">
          <div className="brand-lockup">
            <BrandMark size={14} />
            <span className="brand-title">こころの星空ノート</span>
            <span className="brand-sub">
              {child.name}
              {getCurrentGradeLabel(child) ? `（${getCurrentGradeLabel(child)}）` : ''}
            </span>
          </div>

          <nav className="nav-links" aria-label="こどものメニュー">
            <button
              type="button"
              className={`nav-link ${activeTab === 'home' ? 'is-active' : ''}`}
              onClick={() => onChangeTab('home')}
            >
              ホーム
            </button>
            <button
              type="button"
              className={`nav-link ${activeTab === 'record' ? 'is-active' : ''}`}
              onClick={() => onChangeTab('record')}
            >
              記録を書く
            </button>
            <button
              type="button"
              className={`nav-link ${activeTab === 'sky' ? 'is-active' : ''}`}
              onClick={() => onChangeTab('sky')}
            >
              夜空
            </button>
            <button
              type="button"
              className={`nav-link ${activeTab === 'secret' ? 'is-active' : ''}`}
              onClick={() => onChangeTab('secret')}
            >
              秘密ポケット
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              style={{ marginLeft: '6px' }}
              onClick={onExit}
            >
              とじる
            </button>
          </nav>
        </div>
      </header>

      <main>{children}</main>
    </div>
  );
}
