import { useEffect, useState } from 'react';
import { useAppData } from '../../context/AppDataContext';
import { formatFirebaseAuthError } from '../../services/firebase';
import { BrandMark } from '../common/BrandMark';

type AuthMode = 'login' | 'register';

export function StaffLoginScreen() {
  const {
    authReady,
    postResetNotice,
    clearPostResetNotice,
    loginStaff,
    registerFacilityAndAdmin,
  } = useAppData();

  const [mode, setMode] = useState<AuthMode>(() =>
    postResetNotice ? 'register' : 'login'
  );
  const [facilityName, setFacilityName] = useState('');
  const [staffName, setStaffName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (postResetNotice) {
      setMode('register');
    }
  }, [postResetNotice]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    clearPostResetNotice();
    setIsSubmitting(true);
    try {
      if (mode === 'register') {
        if (!facilityName.trim() || !staffName.trim()) {
          setErrorMessage('施設名と職員名を入力してください。');
          return;
        }
        await registerFacilityAndAdmin(facilityName, staffName, email, password);
      } else {
        await loginStaff(email, password);
      }
      setPassword('');
    } catch (err) {
      setErrorMessage(formatFirebaseAuthError(err));
    } finally {
      setIsSubmitting(false);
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
          {/* Mode switch */}
          <div
            style={{
              display: 'flex',
              gap: '8px',
              marginBottom: '20px',
              paddingBottom: '12px',
              borderBottom: '1px solid var(--border-light)',
            }}
          >
            <button
              type="button"
              className={`btn btn-sm ${mode === 'login' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => {
                setMode('login');
                setErrorMessage(null);
              }}
            >
              ログイン
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'register' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => {
                setMode('register');
                setErrorMessage(null);
              }}
            >
              新規登録（施設を作成）
            </button>
          </div>

          {postResetNotice && (
            <div
              className="notice-box notice-box-green"
              style={{ marginBottom: '16px', fontSize: '0.88rem' }}
            >
              {postResetNotice}
            </div>
          )}

          {!authReady ? (
            <p className="text-muted" style={{ margin: 0 }}>
              認証状態を確認しています…
            </p>
          ) : mode === 'login' ? (
            <>
              <h2 className="heading-section">職員ログイン</h2>
              <p className="text-muted" style={{ marginTop: 0, marginBottom: '18px' }}>
                登録済みのメールアドレスとパスワードを入力してログインしてください。
              </p>

              <form
                onSubmit={(e) => void handleSubmit(e)}
                style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
              >
                <div>
                  <label className="field-label" htmlFor="staff-login-email">
                    メールアドレス
                  </label>
                  <input
                    id="staff-login-email"
                    type="email"
                    className="input-field"
                    placeholder="example@facility.jp"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setErrorMessage(null);
                    }}
                    autoComplete="email"
                    required
                  />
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
                  disabled={isSubmitting || !email.trim() || !password}
                >
                  {isSubmitting ? 'ログイン中…' : 'ログイン'}
                </button>
              </form>
            </>
          ) : (
            <>
              <h2 className="heading-section">新規施設・管理者登録</h2>
              <p className="text-muted" style={{ marginTop: 0, marginBottom: '18px' }}>
                新しい施設を作成し、最初の職員を管理者として登録します。2人目以降の職員はログイン後に設定画面から追加できます。
              </p>

              <form
                onSubmit={(e) => void handleSubmit(e)}
                style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
              >
                <div>
                  <label className="field-label" htmlFor="init-facility-name">
                    施設名
                  </label>
                  <input
                    id="init-facility-name"
                    type="text"
                    className="input-field"
                    placeholder="例：ひかり児童ホーム"
                    value={facilityName}
                    onChange={(e) => {
                      setFacilityName(e.target.value);
                      setErrorMessage(null);
                    }}
                    required
                  />
                </div>

                <div>
                  <label className="field-label" htmlFor="init-staff-name">
                    職員名（管理者）
                  </label>
                  <input
                    id="init-staff-name"
                    type="text"
                    className="input-field"
                    placeholder="例：山田 太郎"
                    value={staffName}
                    onChange={(e) => {
                      setStaffName(e.target.value);
                      setErrorMessage(null);
                    }}
                    required
                  />
                </div>

                <div>
                  <label className="field-label" htmlFor="init-staff-email">
                    メールアドレス
                  </label>
                  <input
                    id="init-staff-email"
                    type="email"
                    className="input-field"
                    placeholder="example@facility.jp"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setErrorMessage(null);
                    }}
                    autoComplete="email"
                    required
                  />
                </div>

                <div>
                  <label className="field-label" htmlFor="init-staff-password">
                    パスワード（6文字以上）
                  </label>
                  <input
                    id="init-staff-password"
                    type="password"
                    className="input-field"
                    placeholder="6文字以上で設定"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setErrorMessage(null);
                    }}
                    minLength={6}
                    autoComplete="new-password"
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
                  disabled={
                    isSubmitting ||
                    !facilityName.trim() ||
                    !staffName.trim() ||
                    !email.trim() ||
                    password.length < 6
                  }
                >
                  {isSubmitting ? '登録中…' : '施設を作成して登録'}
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
            保存状態：クラウド保存（Firebase）
          </div>
        </section>
      </div>
    </div>
  );
}
