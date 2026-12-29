import { useMemo, useState } from 'react';
import { getDepthLabel, getFeelingEmoji, getWeatherEmoji } from '../../data/options';
import { ChildProfile, ReflectionEntry } from '../../types/models';
import { formatDateJa, formatTimeJa } from '../../utils/dateUtils';
import { NightSkyCanvas } from '../common/NightSkyCanvas';
import { ReflectionDetailModal } from '../common/ReflectionDetailModal';

interface ChildSkyScreenProps {
  child: ChildProfile;
  entries: ReflectionEntry[];
  onEditEntry: (entry: ReflectionEntry) => void;
  onDeleteEntry: (entry: ReflectionEntry) => void;
  onGoRecord: () => void;
}

export function ChildSkyScreen({
  child,
  entries,
  onEditEntry,
  onDeleteEntry,
  onGoRecord,
}: ChildSkyScreenProps) {
  const [viewMode, setViewMode] = useState<'sky' | 'list'>('sky');
  const [selectedEntry, setSelectedEntry] = useState<ReflectionEntry | null>(null);

  const sortedEntries = useMemo(
    () => [...entries].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)),
    [entries]
  );

  return (
    <div className="container">
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          marginBottom: '22px',
        }}
      >
        <div>
          <h1
            style={{
              margin: 0,
              fontSize: '1.3rem',
              fontWeight: 600,
              letterSpacing: '0.02em',
            }}
          >
            {child.name} さんの夜空
          </h1>
          <p className="text-muted" style={{ margin: '4px 0 0' }}>
            星をクリックすると、そのときの記録をひらけます（全 {entries.length} 件）。
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'sky' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setViewMode('sky')}
          >
            夜空でみる
          </button>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'list' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setViewMode('list')}
          >
            一覧でみる
          </button>
          <button
            type="button"
            className="btn btn-sm btn-soft"
            onClick={onGoRecord}
          >
            いまの記録を書く
          </button>
        </div>
      </div>

      {viewMode === 'sky' ? (
        <div className="card-panel">
          <NightSkyCanvas
            entries={entries}
            onSelectEntry={(entry) => setSelectedEntry(entry)}
          />
          <p className="text-muted" style={{ margin: '14px 0 0', fontSize: '0.84rem' }}>
            星の色はそのときの心の天気や気持ちを映しています。晴れの日も雨の日も、同じ夜空に静かに並びます。
          </p>
        </div>
      ) : (
        <div className="card-panel">
          {sortedEntries.length === 0 ? (
            <p className="text-muted" style={{ margin: 0 }}>
              まだ記録はありません。書きたいときが来たら、いつでも始められます。
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {sortedEntries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedEntry(entry)}
                  style={{
                    textAlign: 'left',
                    padding: '15px 18px',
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
                      gap: '8px',
                      marginBottom: '8px',
                    }}
                  >
                    <span
                      style={{
                        color: 'var(--green-800)',
                        fontWeight: 600,
                        fontSize: '0.92rem',
                      }}
                    >
                      {formatDateJa(entry.dateKey)} {formatTimeJa(entry.recordedAt)}
                    </span>
                    <span className="text-muted" style={{ fontSize: '0.82rem' }}>
                      深さ：{getDepthLabel(entry.depth)}
                    </span>
                  </div>
                  <div className="chip-group">
                    {entry.weathers.map((w) => (
                      <span key={w} className="fact-pill">
                        {getWeatherEmoji(w)} {w}
                      </span>
                    ))}
                    {entry.feelings.map((f) => {
                      const em = getFeelingEmoji(f);
                      return (
                        <span key={f} className="fact-pill">
                          {em ? `${em} ` : ''}
                          {f}
                        </span>
                      );
                    })}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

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
