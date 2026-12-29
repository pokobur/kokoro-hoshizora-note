import { useMemo, useState } from 'react';
import { getFeelingEmoji, getWeatherEmoji } from '../../data/options';
import { ChildProfile, ReflectionEntry } from '../../types/models';
import { formatDateJa, formatTimeJa } from '../../utils/dateUtils';
import { NightSkyCanvas } from '../common/NightSkyCanvas';
import { ReflectionDetailModal } from '../common/ReflectionDetailModal';
import { ChildTab } from './ChildShell';

interface ChildHomeScreenProps {
  child: ChildProfile;
  entries: ReflectionEntry[];
  onNavigate: (tab: ChildTab) => void;
  onEditEntry: (entry: ReflectionEntry) => void;
  onDeleteEntry: (entry: ReflectionEntry) => void;
}

export function ChildHomeScreen({
  child,
  entries,
  onNavigate,
  onEditEntry,
  onDeleteEntry,
}: ChildHomeScreenProps) {
  const [selectedEntry, setSelectedEntry] = useState<ReflectionEntry | null>(null);

  const sortedEntries = useMemo(
    () => [...entries].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)),
    [entries]
  );

  const recentThree = sortedEntries.slice(0, 3);

  return (
    <div className="container">
      {/* Greeting & Main Action */}
      <section className="card-panel" style={{ marginBottom: '24px' }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '16px',
          }}
        >
          <div>
            <h1
              style={{
                margin: 0,
                fontSize: '1.35rem',
                fontWeight: 600,
                letterSpacing: '0.02em',
              }}
            >
              {child.name} さんの星空
            </h1>
            <p className="text-muted" style={{ margin: '6px 0 0' }}>
              書きたいときだけ、いまの気持ちや天気をいつでも残せます。書かない日があっても大丈夫です。
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onNavigate('record')}
            >
              いまの記録を書く
            </button>
            <button
              type="button"
              className="btn btn-soft"
              onClick={() => onNavigate('sky')}
            >
              夜空をひらいてみる
            </button>
          </div>
        </div>

        <div style={{ marginTop: '22px' }}>
          <NightSkyCanvas
            entries={entries}
            compact
            onSelectEntry={(entry) => setSelectedEntry(entry)}
          />
        </div>
      </section>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        {/* Recent Entries */}
        <section className="card-panel">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              borderBottom: '1px solid var(--border-light)',
              paddingBottom: '10px',
              marginBottom: '16px',
            }}
          >
            <h2 style={{ margin: 0, fontSize: '1.06rem', fontWeight: 600 }}>
              最近の記録
            </h2>
            <span className="text-muted num-tabular" style={{ fontSize: '0.84rem' }}>
              全 {entries.length} 件
            </span>
          </div>

          {recentThree.length === 0 ? (
            <p className="text-muted" style={{ margin: 0 }}>
              まだ記録はありません。「いまの記録を書く」からいつでも始められます。
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {recentThree.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedEntry(entry)}
                  style={{
                    textAlign: 'left',
                    padding: '13px 16px',
                    borderRadius: '12px',
                    border: '1px solid var(--border-light)',
                    backgroundColor: 'var(--bg-page)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      gap: '4px 10px',
                      fontSize: '0.84rem',
                      color: 'var(--green-800)',
                      fontWeight: 600,
                      marginBottom: '4px',
                    }}
                  >
                    <span>
                      {formatDateJa(entry.dateKey)} {formatTimeJa(entry.recordedAt)}
                    </span>
                    <span style={{ whiteSpace: 'nowrap' }}>
                      {entry.weathers
                        .map((w) => `${getWeatherEmoji(w)}${w}`)
                        .join('・')}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.92rem' }}>
                    {entry.feelings.length > 0
                      ? entry.feelings
                          .map((f) => {
                            const em = getFeelingEmoji(f);
                            return em ? `${em}${f}` : f;
                          })
                          .join('、')
                      : '気持ちの記録'}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Secret Pocket Entrance */}
        <section className="card-panel">
          <h2 className="heading-section">秘密ポケット</h2>
          <p className="text-muted" style={{ marginTop: 0, marginBottom: '18px' }}>
            絵の合言葉で開けるポケットです。夜空の一覧には出さずに、自分のメモをそっと置いておけます。
          </p>
          <button
            type="button"
            className="btn btn-soft"
            onClick={() => onNavigate('secret')}
          >
            秘密ポケットをひらく
          </button>
        </section>
      </div>

      <ReflectionDetailModal
        entry={selectedEntry}
        onClose={() => setSelectedEntry(null)}
        allowEdit
        onEdit={(entry) => {
          setSelectedEntry(null);
          onEditEntry(entry);
        }}
        onDelete={(entry) => {
          onDeleteEntry(entry);
          setSelectedEntry(null);
        }}
      />
    </div>
  );
}
