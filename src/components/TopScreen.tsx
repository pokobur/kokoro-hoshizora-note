import { useMemo, useState } from 'react';
import { useAppData } from '../context/AppDataContext';
import { ChildProfile } from '../types/models';
import { getCurrentGradeLabel } from '../utils/gradeUtils';
import { getAffiliationName } from '../utils/readState';
import { BrandMark } from './common/BrandMark';
import { PasscodePad } from './common/PasscodePad';

interface TopScreenProps {
  onEnterChild: (childId: string) => void;
}

export function TopScreen({ onEnterChild }: TopScreenProps) {
  const { data } = useAppData();
  const [verifyingChild, setVerifyingChild] = useState<ChildProfile | null>(null);
  const [padOpenCount, setPadOpenCount] = useState(0);
  const [selectedAffiliationFilter, setSelectedAffiliationFilter] =
    useState<string>('all');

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
    setPadOpenCount((c) => c + 1);
    setVerifyingChild(child);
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

        {verifyingChild ? (
          <div
            className="card-panel-accent"
            style={{ maxWidth: '480px', margin: '0 auto 36px' }}
          >
            <PasscodePad
              key={`${verifyingChild.id}-${padOpenCount}`}
              mode="verify"
              expectedPasscode={verifyingChild.passcode}
              title={`${verifyingChild.name} さんのノートをひらく`}
              description="自分の絵の合言葉を3つえらんでください"
              onSuccess={() => {
                const targetId = verifyingChild.id;
                setVerifyingChild(null);
                onEnterChild(targetId);
              }}
              onCancel={() => setVerifyingChild(null)}
            />
          </div>
        ) : (
          <section
            className="card-panel"
            style={{ maxWidth: '560px', margin: '0 auto' }}
          >
            <h2 className="heading-section">こどもログイン</h2>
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
          </section>
        )}
      </div>
    </div>
  );
}
