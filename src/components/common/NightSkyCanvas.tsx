import { useMemo, useState } from 'react';
import { getStarColorForEntry, getWeatherEmoji } from '../../data/options';
import { ReflectionEntry } from '../../types/models';
import { formatShortDateJa, formatTimeJa } from '../../utils/dateUtils';

interface NightSkyCanvasProps {
  entries: ReflectionEntry[];
  onSelectEntry?: (entry: ReflectionEntry) => void;
  compact?: boolean;
  emptyMessage?: string;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function NightSkyCanvas({
  entries,
  onSelectEntry,
  compact = false,
  emptyMessage = 'まだ星は置かれていません。書きたいときに、いつでもひとつ置けます。',
}: NightSkyCanvasProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const width = 800;
  const height = compact ? 270 : 390;

  const backgroundStars = useMemo(() => {
    const count = compact ? 34 : 56;
    const items: Array<{ x: number; y: number; r: number; o: number }> = [];
    for (let i = 0; i < count; i += 1) {
      const s1 = hashSeed(`bg_x_${i}`);
      const s2 = hashSeed(`bg_y_${i}`);
      const s3 = hashSeed(`bg_r_${i}`);
      items.push({
        x: 22 + (s1 % (width - 44)),
        y: 18 + (s2 % (height - 36)),
        r: 0.65 + (s3 % 8) * 0.08,
        o: 0.16 + (s3 % 4) * 0.07,
      });
    }
    return items;
  }, [compact, height]);

  const starPoints = useMemo(() => {
    const sorted = [...entries].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
    const total = sorted.length;
    return sorted.map((entry, idx) => {
      const seedX = hashSeed(`${entry.id}_x`);
      const seedY = hashSeed(`${entry.id}_y`);
      const baseX = total <= 1 ? width * 0.5 : 64 + (idx / (total - 1)) * (width - 128);
      const jitterX = ((seedX % 37) - 18) * 0.9;
      const x = Math.max(42, Math.min(width - 42, baseX + jitterX));
      const y = 52 + (seedY % (height - 104));
      const radius = entry.depth === 'deep' ? 4.6 : entry.depth === 'normal' ? 3.8 : 3.0;
      const color = getStarColorForEntry(entry);
      return { entry, x, y, radius, color };
    });
  }, [entries, height]);

  const hoveredStar = starPoints.find((s) => s.entry.id === hoveredId) ?? null;

  return (
    <div
      style={{
        position: 'relative',
        borderRadius: '14px',
        overflow: 'hidden',
        border: '1px solid #d5e2da',
        background:
          'radial-gradient(ellipse at 50% 20%, #3a4f59 0%, #2a3b44 65%, #223038 100%)',
      }}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
        role="img"
        aria-label="こころの夜空"
      >
        {/* Subtle mist guide rings */}
        <circle
          cx={width / 2}
          cy={height / 2}
          r={Math.min(width, height) * 0.38}
          fill="none"
          stroke="rgba(226, 238, 231, 0.12)"
          strokeWidth="1"
          strokeDasharray="3 6"
        />
        <circle
          cx={width / 2}
          cy={height / 2}
          r={Math.min(width, height) * 0.22}
          fill="none"
          stroke="rgba(226, 238, 231, 0.08)"
          strokeWidth="1"
        />
        <line
          x1={24}
          y1={height - 26}
          x2={width - 24}
          y2={height - 26}
          stroke="rgba(226, 238, 231, 0.14)"
          strokeWidth="1"
        />

        {/* Small quiet ambient stars */}
        {backgroundStars.map((s, idx) => (
          <circle
            key={idx}
            cx={s.x}
            cy={s.y}
            r={s.r}
            fill="#eef5f0"
            opacity={s.o}
          />
        ))}

        {/* Soft connecting lines */}
        {starPoints.length >= 2 &&
          starPoints.slice(0, -1).map((pt, i) => {
            const next = starPoints[i + 1];
            return (
              <line
                key={`line_${pt.entry.id}`}
                x1={pt.x}
                y1={pt.y}
                x2={next.x}
                y2={next.y}
                stroke="rgba(210, 229, 217, 0.18)"
                strokeWidth="0.9"
              />
            );
          })}

        {/* Reflection stars */}
        {starPoints.map(({ entry, x, y, radius, color }) => {
          const isHovered = hoveredId === entry.id;
          return (
            <g
              key={entry.id}
              style={{ cursor: onSelectEntry ? 'pointer' : 'default' }}
              onClick={() => onSelectEntry?.(entry)}
              onMouseEnter={() => setHoveredId(entry.id)}
              onMouseLeave={() => setHoveredId(null)}
              tabIndex={onSelectEntry ? 0 : undefined}
              onKeyDown={(e) => {
                if (onSelectEntry && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  onSelectEntry(entry);
                }
              }}
              aria-label={`${formatShortDateJa(entry.dateKey)}の星`}
            >
              <circle
                cx={x}
                cy={y}
                r={isHovered ? radius * 3.8 : radius * 2.8}
                fill={color}
                opacity={isHovered ? 0.3 : 0.18}
              />
              {isHovered && (
                <circle
                  cx={x}
                  cy={y}
                  r={radius + 5}
                  fill="none"
                  stroke="#b6d3c1"
                  strokeWidth="1.2"
                  opacity="0.85"
                />
              )}
              <circle cx={x} cy={y} r={radius} fill={color} />
              <circle cx={x} cy={y} r={radius * 0.45} fill="#ffffff" opacity="0.9" />
            </g>
          );
        })}
      </svg>

      {entries.length === 0 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            textAlign: 'center',
            color: 'rgba(242, 247, 244, 0.85)',
            fontSize: '0.92rem',
          }}
        >
          {emptyMessage}
        </div>
      )}

      {hoveredStar && (
        <div
          style={{
            position: 'absolute',
            left: '14px',
            bottom: '12px',
            padding: '6px 14px',
            backgroundColor: 'rgba(255, 255, 255, 0.94)',
            border: '1px solid #d7e3dc',
            borderRadius: '999px',
            color: '#24302a',
            fontSize: '0.82rem',
            boxShadow: '0 2px 10px rgba(0, 0, 0, 0.12)',
            pointerEvents: 'none',
          }}
        >
          {formatShortDateJa(hoveredStar.entry.dateKey)}{' '}
          {formatTimeJa(hoveredStar.entry.recordedAt)}
          {hoveredStar.entry.weathers.length > 0 && (
            <span style={{ marginLeft: '8px' }}>
              {hoveredStar.entry.weathers
                .map((w) => `${getWeatherEmoji(w)}${w}`)
                .join('・')}
            </span>
          )}
          {hoveredStar.entry.feelings.length > 0 && (
            <span style={{ marginLeft: '8px', color: '#2e5942', fontWeight: 600 }}>
              {hoveredStar.entry.feelings.slice(0, 3).join('、')}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
