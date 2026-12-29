import { useEffect, useState } from 'react';
import { useAppData } from '../../context/AppDataContext';
import { useDriveSync } from '../../context/DriveSyncContext';
import { StaffMember } from '../../types/models';
import { getAffiliationName } from '../../utils/readState';
import { BrandMark } from '../common/BrandMark';

interface StaffLoginScreenProps {
  onAuthenticated: (member: StaffMember) => void;
}

export function StaffLoginScreen({ onAuthenticated }: StaffLoginScreenProps) {
  const { data, addStaffMember } = useAppData();
  const { isConnected, hasPendingSync } = useDriveSync();

  const [selectedStaffId, setSelectedStaffId] = useState<string>(
    () => data.staffMembers[0]?.id ?? ''
  );
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Initial setup form when no staff members exist yet
  const [initName, setInitName] = useState('');
  const [initPassword, setInitPassword] = useState('');

  useEffect(() => {
    if (
      data.staffMembers.length > 0 &&
      !data.staffMembers.some((m) => m.id === selectedStaffId)
    ) {
      setSelectedStaffId(data.staffMembers[0].id);
    }
  }, [data.staffMembers, selectedStaffId]);

  const handleSubmitLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    const member = data.staffMembers.find((m) => m.id === selectedStaffId);
    if (!member) {
      setErrorMessage('職員を選択してください。');
      return;
    }
    if (member.password !== password) {
      setErrorMessage('パスワードが一致しませんでした。');
      return;
    }
    setPassword('');
    onAuthenticated(member);
  };

  const handleInitialRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (!initName.trim() || !initPassword.trim()) return;
    const created = addStaffMember(initName, initPassword);
    if (created) {
      setInitName('');
      setInitPassword('');
      onAuthenticated(created);
    }
  };

  return (
    <div className="surface-page">
      <div className="container" style={{ paddingTop: '56px', paddingBottom: '64px' }}>
        <header style={{ textAlign: 'center', marginBottom: '36px' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '5px 14px',
              borderRadius: '999px',
              backgroundColor: 'var(--green-50)',
              border: '1px solid var(--green-200)',
              color: 'var(--green-800)',
              fontSize: '0.78rem',
              fontWeight: 600,
              letterSpacing: '0.04em',
              marginBottom: '14px',
            }}
          >
            <BrandMark size={13} />
            <span>施設・支援者用ページ</span>
          </div>
          <h1 className="heading-display">こころの星空ノート</h1>
        </header>

        <section
          className="card-panel-accent"
          style={{ maxWidth: '460px', margin: '0 auto' }}
        >
          {data.staffMembers.length === 0 ? (
            <>
              <h2 className="heading-section">最初の職員を登録</h2>
              <p className="text-muted" style={{ marginTop: 0, marginBottom: '18px' }}>
                まだ職員アカウントが登録されていません。はじめに職員名とパスワードを登録してください。
              </p>

              <form
                onSubmit={handleInitialRegister}
                style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
              >
                <div>
                  <label className="field-label" htmlFor="init-staff-name">
                    職員名
                  </label>
                  <input
                    id="init-staff-name"
                    type="text"
                    className="input-field"
                    placeholder="例：山田 太郎"
                    value={initName}
                    onChange={(e) => setInitName(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <label className="field-label" htmlFor="init-staff-password">
                    パスワード
                  </label>
                  <input
                    id="init-staff-password"
                    type="password"
                    className="input-field"
                    placeholder="パスワードを設定"
                    value={initPassword}
                    onChange={(e) => setInitPassword(e.target.value)}
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={!initName.trim() || !initPassword.trim()}
                >
                  登録してログイン
                </button>
              </form>
            </>
          ) : (
            <>
              <h2 className="heading-section">職員ログイン</h2>
              <p className="text-muted" style={{ marginTop: 0, marginBottom: '18px' }}>
                職員名を選び、パスワードを入力してログインしてください。
              </p>

              <form
                onSubmit={handleSubmitLogin}
                style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
              >
                <div>
                  <label className="field-label" htmlFor="staff-login-select">
                    職員名
                  </label>
                  <select
                    id="staff-login-select"
                    className="select-field"
                    value={selectedStaffId}
                    onChange={(e) => {
                      setSelectedStaffId(e.target.value);
                      setErrorMessage(null);
                    }}
                  >
                    {data.staffMembers.map((member) => {
                      const aff = member.affiliationId
                        ? getAffiliationName(member.affiliationId, data.affiliations)
                        : '';
                      return (
                        <option key={member.id} value={member.id}>
                          {member.name}
                          {aff && aff !== '未所属' ? `（${aff}）` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="field-label" htmlFor="staff-login-password">
                    パスワード
                  </label>
                  <input
                    id="staff-login-password"
                    type="password"
                    className="input-field"
                    placeholder="パスワードを入力"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setErrorMessage(null);
                    }}
                    autoComplete="current-password"
                    required
                  />
                </div>

                {errorMessage && (
                  <div
                    className="notice-box"
                    style={{
                      borderColor: '#d9c5be',
                      backgroundColor: '#faf3f0',
                      color: '#7f4c3f',
                      fontSize: '0.88rem',
                    }}
                  >
                    {errorMessage}
                  </div>
                )}

                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={!password}
                >
                  ログイン
                </button>
              </form>
            </>
          )}

          <div
            style={{
              marginTop: '20px',
              paddingTop: '14px',
              borderTop: '1px solid var(--border-light)',
              fontSize: '0.8rem',
              color: 'var(--text-secondary)',
            }}
          >
            保存状態：{isConnected ? 'Googleドライブ連携中' : '端末内に保持中'}
            {hasPendingSync ? '（未同期の変更あり）' : ''}
          </div>
        </section>
      </div>
    </div>
  );
}
