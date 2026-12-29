import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppData } from '../context/AppDataContext';
import { formatFirebaseAuthError } from '../services/firebase';
import { ChildProfile, PasscodeSymbolId } from '../types/models';
import { getCurrentGradeLabel } from '../utils/gradeUtils';
import { getAffiliationName } from '../utils/readState';
import { BrandMark } from './common/BrandMark';
import { PasscodePad } from './common/PasscodePad';

interface TopScreenProps {
  onEnterChild: (childId: string) => void;
}

export function TopScreen({ onEnterChild }: TopScreenProps) {
  const {
    data,
    authReady,
    kioskFacility,
    connectKioskFacility,
    enterKioskChild,
    disconnectKioskFacility,
  } = useAppData();

  const [verifyingChild, setVerifyingChild] = useState<ChildProfile | null>(null);
  const [padOpenCount, setPadOpenCount] = useState(0);
  const [selectedAffiliationFilter, setSelectedAffiliationFilter] =
    useState<string>('all');

  const [facilityCodeInput, setFacilityCodeInput] = useState('');
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [childEnterError, setChildEnterError] = useState<string | null>(null);
  const autoCodeAttemptedRef = useRef(false);

  // Support opening child kiosk directly with ?code=XXXXXXXX
  useEffect(() => {
    if (!authReady || kioskFacility || autoCodeAttemptedRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const codeParam = params.get('code');
    if (codeParam && codeParam.trim().length > 0) {
      autoCodeAttemptedRef.current = true;
      setFacilityCodeInput(codeParam.trim());
      setIsConnecting(true);
      setConnectError(null);
      void connectKioskFacility(codeParam)
        .catch((err) => {
          setConnectError(formatFirebaseAuthError(err));
        })
        .finally(() => {
          setIsConnecting(false);
        });
    }
  }, [authReady, connectKioskFacility, kioskFacility]);

  const hasUnaffiliatedChildren = useMemo(
    () =>
      data.children.some(
        (c) =>
          !c.affiliationId ||
          !data.affiliations.some((a) => a.id === c.affiliationId)
      ),
    [data.affiliations, data.children]
  );

  // Keep filter valid if affiliations change
  const effectiveFilter = useMemo(() => {
    if (selectedAffiliationFilter === 'all') return 'all';
    if (selectedAffiliationFilter === 'none') {
      return hasUnaffiliatedChildren ? 'none' : 'all';
    }
    if (data.affiliations.some((a) => a.id === selectedAffiliationFilter)) {
      return selectedAffiliationFilter;
    }
    return 'all';
  }, [data.affiliations, hasUnaffiliatedChildren, selectedAffiliationFilter]);

  const filteredChildren = useMemo(() => {
    if (effectiveFilter === 'all') return data.children;
    if (effectiveFilter === 'none') {
      return data.children.filter(
        (c) =>
          !c.affiliationId ||
          !data.affiliations.some((a) => a.id === c.affiliationId)
      );
    }
    return data.children.filter((c) => c.affiliationId === effectiveFilter);
  }, [data.affiliations, data.children, effectiveFilter]);

  const handleOpenChild = (child: ChildProfile) => {
    setChildEnterError(null);
    setPadOpenCount((c) => c + 1);
    setVerifyingChild(child);
  };

  const handleConnectFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!facilityCodeInput.trim()) return;
    setConnectError(null);
    setIsConnecting(true);
    try {
      await connectKioskFacility(facilityCodeInput);
    } catch (err) {
      setConnectError(formatFirebaseAuthError(err));
    } finally {
      setIsConnecting(false);
    }
  };

  const handleVerifyChildPasscode = async (entered: PasscodeSymbolId[]) => {
    if (!verifyingChild) return;
    setChildEnterError(null);
    try {
      await enterKioskChild(verifyingChild.id, entered);
      const targetId = verifyingChild.id;
      setVerifyingChild(null);
      onEnterChild(targetId);
    } catch (err) {
      setChildEnterError(formatFirebaseAuthError(err));
    }
  };

  return (
    <div className="surface-page">
      <div className="container" style={{ paddingTop: '52px', paddingBottom: '64px' }}>
        {/* Header Title */}
        <header style={{ textAlign: 'center', marginBottom: '40px' }}>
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
            <span>こころの記録帳</span>
          </div>
          <h1 className="heading-display">こころの星空ノート</h1>
          <p
            className="text-muted"
            style={{ margin: '12px auto 0', maxWidth: '500px', fontSize: '0.96rem' }}
          >
            いまの気持ちや天気をつづる、自分だけのノート
          </p>
        </header>

        {!authReady ? (
          <section
            className="card-panel"
            style={{ maxWidth: '480px', margin: '0 auto', textAlign: 'center' }}
          >
            <p className="text-muted" style={{ margin: 0 }}>
              接続の準備をしています…
            </p>
          </section>
        ) : !kioskFacility ? (
          <section
            className="card-panel-accent"
            style={{ maxWidth: '480px', margin: '0 auto' }}
          >
            <h2 className="heading-section">施設の接続設定</h2>
            <p className="text-muted" style={{ marginTop: 0, marginBottom: '16px' }}>
              この共有端末でこどもの画面を開くため、職員が設定画面で確認した8桁の施設コードを入力してください。
            </p>

            <form
              onSubmit={(e) => void handleConnectFacility(e)}
              style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}
            >
              <div>
                <label className="field-label" htmlFor="kiosk-facility-code">
                  施設コード
                </label>
                <input
                  id="kiosk-facility-code"
                  type="text"
                  className="input-field"
                  placeholder="例：ABCD1234"
                  value={facilityCodeInput}
                  onChange={(e) => {
                    setFacilityCodeInput(e.target.value);
                    setConnectError(null);
                  }}
                  style={{ letterSpacing: '0.08em', textTransform: 'uppercase' }}
                  required
                />
              </div>

              {connectError && (
                <div
                  className="notice-box"
                  style={{
                    borderColor: '#d9c5be',
                    backgroundColor: '#faf3f0',
                    color: '#7f4c3f',
                    fontSize: '0.88rem',
                  }}
                >
                  {connectError}
                </div>
              )}

              <button
                type="submit"
                className="btn btn-primary"
                disabled={isConnecting || !facilityCodeInput.trim()}
              >
                {isConnecting ? '接続中…' : 'この端末を施設につなぐ'}
              </button>
            </form>
          </section>
        ) : verifyingChild ? (
          <div
            className="card-panel-accent"
            style={{ maxWidth: '480px', margin: '0 auto 36px' }}
          >
            {childEnterError && (
              <div
                className="notice-box"
                style={{
                  borderColor: '#d9c5be',
                  backgroundColor: '#faf3f0',
                  color: '#7f4c3f',
                  fontSize: '0.88rem',
                  marginBottom: '14px',
                }}
              >
                {childEnterError}
              </div>
            )}
            <PasscodePad
              key={`${verifyingChild.id}-${padOpenCount}`}
              mode="verify"
              expectedPasscode={verifyingChild.passcode}
              title={`${verifyingChild.name} さんのノートをひらく`}
              description="自分の絵の合言葉を3つえらんでください"
              onSuccess={(entered) => void handleVerifyChildPasscode(entered)}
              onCancel={() => {
                setChildEnterError(null);
                setVerifyingChild(null);
              }}
            />
          </div>
        ) : (
          <section
            className="card-panel"
            style={{ maxWidth: '560px', margin: '0 auto' }}
          >
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '8px',
                marginBottom: '12px',
              }}
            >
              <h2 className="heading-section" style={{ margin: 0 }}>
                こどもログイン
              </h2>
              <span className="fact-pill" style={{ fontSize: '0.78rem' }}>
                {kioskFacility.facilityName}
              </span>
            </div>

            <p className="text-muted" style={{ marginTop: 0, marginBottom: '16px' }}>
              所属や自分の名前をえらび、絵の合言葉で自分の記録だけをひらきます。
            </p>

            {/* Affiliation Filter */}
            {data.children.length > 0 &&
              (data.affiliations.length > 0 || hasUnaffiliatedChildren) && (
                <div style={{ marginBottom: '18px' }}>
                  <div
                    className="text-muted"
                    style={{ fontSize: '0.82rem', marginBottom: '8px' }}
                  >
                    所属でしぼりこむ
                  </div>
                  <div className="chip-group">
                    <button
                      type="button"
                      className={`choice-chip ${effectiveFilter === 'all' ? 'is-selected' : ''}`}
                      onClick={() => setSelectedAffiliationFilter('all')}
                    >
                      すべて
                    </button>
                    {data.affiliations.map((aff) => (
                      <button
                        key={aff.id}
                        type="button"
                        className={`choice-chip ${effectiveFilter === aff.id ? 'is-selected' : ''}`}
                        onClick={() => setSelectedAffiliationFilter(aff.id)}
                      >
                        {aff.name}
                      </button>
                    ))}
                    {hasUnaffiliatedChildren && (
                      <button
                        type="button"
                        className={`choice-chip ${effectiveFilter === 'none' ? 'is-selected' : ''}`}
                        onClick={() => setSelectedAffiliationFilter('none')}
                      >
                        未所属
                      </button>
                    )}
                  </div>
                </div>
              )}

            {data.children.length === 0 ? (
              <div className="notice-box">
                まだ登録がありません。職員に声をかけて登録してもらってください。
              </div>
            ) : filteredChildren.length === 0 ? (
              <div className="notice-box">
                この所属にはまだ登録がありません。
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {filteredChildren.map((child) => {
                  const gradeLabel = getCurrentGradeLabel(child);
                  const affiliationName = getAffiliationName(
                    child.affiliationId,
                    data.affiliations
                  );
                  return (
                    <button
                      key={child.id}
                      type="button"
                      onClick={() => handleOpenChild(child)}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        width: '100%',
                        padding: '14px 18px',
                        borderRadius: '12px',
                        border: '1px solid var(--border-control)',
                        backgroundColor: 'var(--bg-page)',
                        color: 'var(--text-primary)',
                        textAlign: 'left',
                        transition: 'border-color 0.15s ease, background-color 0.15s ease',
                      }}
                    >
                      <span>
                        <span style={{ fontSize: '1.02rem', fontWeight: 600 }}>
                          {child.name}
                        </span>
                        {gradeLabel && (
                          <span
                            style={{
                              marginLeft: '10px',
                              fontSize: '0.84rem',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            {gradeLabel}
                          </span>
                        )}
                        <span
                          className="fact-pill"
                          style={{ marginLeft: '10px', fontSize: '0.76rem' }}
                        >
                          {affiliationName}
                        </span>
                      </span>
                      <span
                        style={{
                          fontSize: '0.84rem',
                          fontWeight: 600,
                          color: 'var(--green-800)',
                        }}
                      >
                        ひらく →
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div
              style={{
                marginTop: '20px',
                paddingTop: '12px',
                borderTop: '1px solid var(--border-light)',
                display: 'flex',
                justifyContent: 'flex-end',
              }}
            >
              <button
                type="button"
                className="btn-link-quiet"
                style={{ fontSize: '0.8rem' }}
                onClick={() => {
                  setVerifyingChild(null);
                  void disconnectKioskFacility();
                }}
              >
                施設の接続を解除
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
