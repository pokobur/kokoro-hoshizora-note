import { useMemo, useState } from 'react';
import { getWeatherEmoji } from '../../data/options';
import { ChildProfile, ReflectionEntry } from '../../types/models';
import {
  formatMonthJa,
  getNextMonthKey,
  getPrevMonthKey,
  toMonthKey,
} from '../../utils/dateUtils';
import { computeMonthlySummary } from '../../utils/monthlyStats';

interface MonthlySummaryPanelProps {
  child: ChildProfile;
  entries: ReflectionEntry[];
}

export function MonthlySummaryPanel({ child, entries }: MonthlySummaryPanelProps) {
  const [monthKey, setMonthKey] = useState<string>(() => toMonthKey(new Date()));

  const summary = useMemo(
    () => computeMonthlySummary(entries, child, monthKey),
    [child, entries, monthKey]
  );

  const maxWeatherCount = Math.max(
    1,
    ...summary.weatherCounts.map((w) => Math.max(w.count, w.prevCount))
  );
  const maxFeelingCount = Math.max(1, ...summary.feelingCounts.map((f) => f.count));
  const diffTotal = summary.totalCount - summary.prevTotalCount;
  const diffDays = summary.recordedDaysCount - summary.prevRecordedDaysCount;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Month Navigator */}
      <div className="card-panel">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: '1.12rem', fontWeight: 600 }}>
              {formatMonthJa(monthKey)} の記録集計
            </h2>
            <p className="text-muted" style={{ margin: '4px 0 0', fontSize: '0.84rem' }}>
              記録された事実の集計のみを表示しています（解釈や評価は表示しません）。
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => setMonthKey((prev) => getPrevMonthKey(prev))}
            >
              ← 前月
            </button>
            <span
              className="num-tabular"
              style={{ fontWeight: 600, minWidth: '100px', textAlign: 'center' }}
            >
              {formatMonthJa(monthKey)}
            </span>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => setMonthKey((prev) => getNextMonthKey(prev))}
            >
              翌月 →
            </button>
          </div>
        </div>

        {/* Summary Numeric Strip */}
        <div
          className="grid-3"
          style={{
            marginTop: '18px',
            paddingTop: '18px',
            borderTop: '1px solid var(--border-light)',
          }}
        >
          <div className="notice-box">
            <div className="text-muted" style={{ fontSize: '0.8rem' }}>
              当月の記録件数
            </div>
            <div className="num-tabular" style={{ fontSize: '1.35rem', fontWeight: 600 }}>
              {summary.totalCount} 件
            </div>
            <div className="text-muted num-tabular" style={{ fontSize: '0.78rem' }}>
              前月（{formatMonthJa(summary.prevMonthKey)}）：{summary.prevTotalCount} 件（
              {diffTotal >= 0 ? `+${diffTotal}` : diffTotal}）
            </div>
          </div>

          <div className="notice-box">
            <div className="text-muted" style={{ fontSize: '0.8rem' }}>
              記録のあった日数
            </div>
            <div className="num-tabular" style={{ fontSize: '1.35rem', fontWeight: 600 }}>
              {summary.recordedDaysCount} 日 / {summary.daysInMonth} 日
            </div>
            <div className="text-muted num-tabular" style={{ fontSize: '0.78rem' }}>
              前月：{summary.prevRecordedDaysCount} 日（
              {diffDays >= 0 ? `+${diffDays}` : diffDays}）
            </div>
          </div>

          <div className="notice-box">
            <div className="text-muted" style={{ fontSize: '0.8rem' }}>
              深さの内訳
            </div>
            <div
              className="num-tabular"
              style={{
                fontSize: '0.94rem',
                fontWeight: 600,
                marginTop: '6px',
                display: 'flex',
                flexWrap: 'wrap',
                gap: '4px 10px',
              }}
            >
              <span style={{ whiteSpace: 'nowrap' }}>かるく {summary.depthCounts.light}</span>
              <span style={{ whiteSpace: 'nowrap' }}>ふつう {summary.depthCounts.normal}</span>
              <span style={{ whiteSpace: 'nowrap' }}>じっくり {summary.depthCounts.deep}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 1 & 2: Weather Distribution + Feeling Distribution */}
      <div className="grid-2">
        <section className="card-panel">
          <h3 className="heading-section">心の天気の分布</h3>
          {summary.totalCount === 0 ? (
            <p className="text-muted">この月の記録はありません。</p>
          ) : (
            <svg
              viewBox={`0 0 420 ${summary.weatherCounts.length * 32 + 12}`}
              style={{ width: '100%', height: 'auto', display: 'block' }}
              role="img"
              aria-label="心の天気の分布グラフ"
            >
              {summary.weatherCounts.map((w, idx) => {
                const y = idx * 32 + 10;
                const barWidth = (w.count / maxWeatherCount) * 210;
                return (
                  <g key={w.id}>
                    <text
                      x="0"
                      y={y + 15}
                      fontSize="13"
                      fill="#24302a"
                      fontFamily="var(--font-sans)"
                    >
                      {w.emoji} {w.label}
                    </text>
                    <rect
                      x="112"
                      y={y + 4}
                      width="210"
                      height="14"
                      rx="7"
                      fill="#eef4f0"
                    />
                    {w.count > 0 && (
                      <rect
                        x="112"
                        y={y + 4}
                        width={Math.max(6, barWidth)}
                        height="14"
                        rx="7"
                        fill={w.color}
                      />
                    )}
                    <text
                      x="334"
                      y={y + 15}
                      fontSize="12"
                      fill="#52635a"
                      fontFamily="var(--font-sans)"
                    >
                      {w.count}件 ({Math.round(w.share * 100)}%)
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
        </section>

        <section className="card-panel">
          <h3 className="heading-section">気持ちの言葉の分布</h3>
          {summary.feelingCounts.length === 0 ? (
            <p className="text-muted">この月の気持ちの言葉はまだありません。</p>
          ) : (
            <svg
              viewBox={`0 0 420 ${Math.min(12, summary.feelingCounts.length) * 32 + 12}`}
              style={{ width: '100%', height: 'auto', display: 'block' }}
              role="img"
              aria-label="気持ちの言葉の分布グラフ"
            >
              {summary.feelingCounts.slice(0, 12).map((f, idx) => {
                const y = idx * 32 + 10;
                const barWidth = (f.count / maxFeelingCount) * 180;
                const rawDisplay = f.isCustom ? `${f.label}（自）` : f.label;
                const shortDisplay =
                  rawDisplay.length > 8 ? `${rawDisplay.slice(0, 8)}…` : rawDisplay;
                const labelText = f.isCustom
                  ? shortDisplay
                  : `${f.emoji ? `${f.emoji} ` : ''}${shortDisplay}`;
                return (
                  <g key={f.label}>
                    <text
                      x="0"
                      y={y + 15}
                      fontSize="12.5"
                      fill="#24302a"
                      fontFamily="var(--font-sans)"
                    >
                      {labelText}
                    </text>
                    <rect
                      x="155"
                      y={y + 4}
                      width="180"
                      height="14"
                      rx="7"
                      fill="#eef4f0"
                    />
                    <rect
                      x="155"
                      y={y + 4}
                      width={Math.max(6, barWidth)}
                      height="14"
                      rx="7"
                      fill={f.color}
                    />
                    <text
                      x="346"
                      y={y + 15}
                      fontSize="12"
                      fill="#52635a"
                      fontFamily="var(--font-sans)"
                    >
                      {f.count}件
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
          {summary.feelingCounts.some((f) => f.isCustom) && (
            <p className="text-muted" style={{ margin: '8px 0 0', fontSize: '0.78rem' }}>
              ※（自）はこどもが自分で追加した言葉です。
            </p>
          )}
        </section>
      </div>

      {/* 3: Weather Transition Over Days */}
      <section className="card-panel">
        <h3 className="heading-section">天気の移り変わり（日別）</h3>
        <p className="field-hint">
          1日から月末までの記録された心の天気です。記録のない日は空白で表示されます。
        </p>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(46px, 1fr))',
            gap: '6px',
          }}
        >
          {summary.dailyTimeline.map((pt) => {
            const hasEntry = pt.entries.length > 0;
            return (
              <div
                key={pt.dateKey}
                style={{
                  border: hasEntry
                    ? '1px solid var(--green-200)'
                    : '1px solid var(--border-light)',
                  backgroundColor: hasEntry ? 'var(--green-50)' : 'var(--bg-subtle)',
                  borderRadius: '10px',
                  padding: '6px 4px',
                  textAlign: 'center',
                  minHeight: '58px',
                }}
              >
                <div
                  className="num-tabular"
                  style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}
                >
                  {pt.day}
                </div>
                <div style={{ fontSize: '0.95rem', marginTop: '4px', lineHeight: 1.2 }}>
                  {pt.weathers.length > 0
                    ? pt.weathers
                        .slice(0, 2)
                        .map((w) => getWeatherEmoji(w))
                        .join('')
                    : hasEntry
                      ? '・'
                      : ''}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4: Scene x Feeling Matrix */}
      <section className="card-panel">
        <h3 className="heading-section">場面 × 気持ち（件数）</h3>
        {summary.sceneFeelingMatrix.scenes.length === 0 ||
        summary.sceneFeelingMatrix.feelings.length === 0 ? (
          <p className="text-muted" style={{ margin: 0 }}>
            この月の「場面」と「気持ち」の組み合わせデータはまだありません。
          </p>
        ) : (
          <div className="table-wrap">
            <table className="clean-table">
              <thead>
                <tr>
                  <th>場面 ＼ 気持ち</th>
                  {summary.sceneFeelingMatrix.feelings.map((feeling) => (
                    <th key={feeling} style={{ textAlign: 'center' }}>
                      {feeling}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {summary.sceneFeelingMatrix.scenes.map((scene) => (
                  <tr key={scene}>
                    <th scope="row" style={{ backgroundColor: 'var(--bg-card)' }}>
                      {scene}
                    </th>
                    {summary.sceneFeelingMatrix.feelings.map((feeling) => {
                      const val =
                        summary.sceneFeelingMatrix.counts[scene]?.[feeling] ?? 0;
                      const intensity =
                        summary.sceneFeelingMatrix.maxCount > 0
                          ? val / summary.sceneFeelingMatrix.maxCount
                          : 0;
                      return (
                        <td
                          key={feeling}
                          className="num-tabular"
                          style={{
                            textAlign: 'center',
                            backgroundColor:
                              val > 0
                                ? `rgba(85, 133, 106, ${0.12 + intensity * 0.24})`
                                : undefined,
                            fontWeight: val > 0 ? 600 : 400,
                            color: val > 0 ? 'var(--text-primary)' : 'var(--text-muted)',
                          }}
                        >
                          {val > 0 ? val : '—'}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 5: Comparison with Previous Month */}
      <section className="card-panel">
        <h3 className="heading-section">
          前月との比較（{formatMonthJa(summary.prevMonthKey)} ／ {formatMonthJa(monthKey)}）
        </h3>
        <div
          style={{
            display: 'flex',
            gap: '18px',
            marginBottom: '12px',
            fontSize: '0.84rem',
            color: 'var(--text-secondary)',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span
              style={{
                width: '12px',
                height: '12px',
                backgroundColor: '#c8d6ce',
                display: 'inline-block',
                borderRadius: '3px',
              }}
            />
            前月（{formatMonthJa(summary.prevMonthKey)}）
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span
              style={{
                width: '12px',
                height: '12px',
                backgroundColor: '#55856a',
                display: 'inline-block',
                borderRadius: '3px',
              }}
            />
            当月（{formatMonthJa(monthKey)}）
          </span>
        </div>

        <svg
          viewBox={`0 0 680 ${summary.weatherCounts.length * 38 + 20}`}
          style={{ width: '100%', height: 'auto', display: 'block' }}
          role="img"
          aria-label="前月との天気別件数比較グラフ"
        >
          {summary.weatherCounts.map((w, idx) => {
            const y = idx * 38 + 8;
            const prevW = (w.prevCount / maxWeatherCount) * 380;
            const currW = (w.count / maxWeatherCount) * 380;
            return (
              <g key={w.id}>
                <text
                  x="0"
                  y={y + 19}
                  fontSize="13"
                  fill="#24302a"
                  fontFamily="var(--font-sans)"
                >
                  {w.emoji} {w.label}
                </text>
                <rect x="120" y={y + 3} width="380" height="11" rx="5.5" fill="#eef4f0" />
                {w.prevCount > 0 && (
                  <rect
                    x="120"
                    y={y + 3}
                    width={Math.max(5, prevW)}
                    height="11"
                    rx="5.5"
                    fill="#c8d6ce"
                  />
                )}
                <rect x="120" y={y + 18} width="380" height="11" rx="5.5" fill="#eef4f0" />
                {w.count > 0 && (
                  <rect
                    x="120"
                    y={y + 18}
                    width={Math.max(5, currW)}
                    height="11"
                    rx="5.5"
                    fill="#55856a"
                  />
                )}
                <text
                  x="512"
                  y={y + 12}
                  fontSize="11.5"
                  fill="#52635a"
                  fontFamily="var(--font-sans)"
                >
                  前月 {w.prevCount}件
                </text>
                <text
                  x="512"
                  y={y + 27}
                  fontSize="11.5"
                  fill="#24302a"
                  fontWeight="600"
                  fontFamily="var(--font-sans)"
                >
                  当月 {w.count}件
                </text>
              </g>
            );
          })}
        </svg>
      </section>
    </div>
  );
}
