import { useMemo, useState } from 'react';
import { useAppData } from '../../context/AppDataContext';
import {
  BODY_OPTIONS,
  BUILTIN_FEELING_SET,
  DEPTH_OPTIONS,
  FEELING_OPTIONS,
  HELP_OR_SHOW_OPTIONS,
  INNER_PROMPTS_BY_DEPTH,
  SCENE_OPTIONS,
  TOMORROW_WISH_OPTIONS,
  WEATHER_OPTIONS,
} from '../../data/options';
import { ChildProfile, DepthLevel, ReflectionEntry } from '../../types/models';
import { ConfirmDialog } from '../common/ConfirmDialog';

interface ChildRecordScreenProps {
  child: ChildProfile;
  editingEntry?: ReflectionEntry | null;
  onSaved: () => void;
  onCancelEdit: () => void;
  onGoToSky: () => void;
}

function toggleItem(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export function ChildRecordScreen({
  child,
  editingEntry = null,
  onSaved,
  onCancelEdit,
  onGoToSky,
}: ChildRecordScreenProps) {
  const { addReflection, updateReflection, addCustomFeeling, removeCustomFeeling } =
    useAppData();

  const [depth, setDepth] = useState<DepthLevel>(editingEntry?.depth ?? 'normal');
  const [weathers, setWeathers] = useState<string[]>(editingEntry?.weathers ?? []);
  const [feelings, setFeelings] = useState<string[]>(editingEntry?.feelings ?? []);
  const [newFeelingWord, setNewFeelingWord] = useState('');
  const [scenes, setScenes] = useState<string[]>(editingEntry?.scenes ?? []);
  const [sceneNote, setSceneNote] = useState(editingEntry?.sceneNote ?? '');
  const [bodyFeelings, setBodyFeelings] = useState<string[]>(
    editingEntry?.bodyFeelings ?? []
  );
  const [bodyNote, setBodyNote] = useState(editingEntry?.bodyNote ?? '');

  const [promptIndexByDepth, setPromptIndexByDepth] = useState<Record<DepthLevel, number>>({
    light: 0,
    normal: 0,
    deep: 0,
  });

  const currentPrompt = useMemo(() => {
    if (editingEntry && editingEntry.depth === depth && editingEntry.innerPrompt) {
      return editingEntry.innerPrompt;
    }
    const list = INNER_PROMPTS_BY_DEPTH[depth];
    return list[promptIndexByDepth[depth] % list.length];
  }, [depth, editingEntry, promptIndexByDepth]);

  const [innerAnswer, setInnerAnswer] = useState(editingEntry?.innerAnswer ?? '');
  const [helpOrShowTags, setHelpOrShowTags] = useState<string[]>(
    editingEntry?.helpOrShowTags ?? []
  );
  const [helpOrShowNote, setHelpOrShowNote] = useState(
    editingEntry?.helpOrShowNote ?? ''
  );
  const [tomorrowWishTags, setTomorrowWishTags] = useState<string[]>(
    editingEntry?.tomorrowWishTags ?? []
  );
  const [tomorrowWishNote, setTomorrowWishNote] = useState(
    editingEntry?.tomorrowWishNote ?? ''
  );
  const [freeNote, setFreeNote] = useState(editingEntry?.freeNote ?? '');
  const [isCompleted, setIsCompleted] = useState(false);
  const [pendingDeleteWord, setPendingDeleteWord] = useState<string | null>(null);

  const handleAddCustomWord = () => {
    const trimmed = newFeelingWord.trim();
    if (!trimmed) return;
    if (!BUILTIN_FEELING_SET.has(trimmed)) {
      addCustomFeeling(child.id, trimmed);
    }
    if (!feelings.includes(trimmed)) {
      setFeelings((prev) => [...prev, trimmed]);
    }
    setNewFeelingWord('');
  };

  const handleSwitchPrompt = () => {
    setPromptIndexByDepth((prev) => ({
      ...prev,
      [depth]: prev[depth] + 1,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      depth,
      weathers,
      feelings,
      scenes: depth === 'light' ? scenes : scenes,
      sceneNote,
      bodyFeelings,
      bodyNote,
      innerPrompt: innerAnswer.trim() ? currentPrompt : '',
      innerAnswer,
      helpOrShowTags,
      helpOrShowNote,
      tomorrowWishTags,
      tomorrowWishNote,
      freeNote,
    };

    if (editingEntry) {
      updateReflection(editingEntry.id, payload);
      onSaved();
      return;
    }

    addReflection({
      childId: child.id,
      ...payload,
    });
    setIsCompleted(true);
    window.scrollTo(0, 0);
  };

  if (isCompleted) {
    return (
      <div className="container-narrow">
        <section className="card-panel-accent" style={{ textAlign: 'center', padding: '44px 28px' }}>
          <div
            style={{
              fontSize: '0.82rem',
              letterSpacing: '0.08em',
              color: 'var(--green-800)',
              fontWeight: 600,
              marginBottom: '10px',
            }}
          >
            記録を保存しました
          </div>
          <h1 style={{ margin: '0 0 12px', fontSize: '1.35rem', fontWeight: 600 }}>
            星をひとつ、夜空に置きました
          </h1>
          <p className="text-muted" style={{ margin: '0 auto 28px', maxWidth: '420px' }}>
            いまの気持ちを残してくれてありがとうございます。必要なときに、いつでも見返したり書き直したりできます。
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <button type="button" className="btn btn-primary" onClick={onGoToSky}>
              夜空をみる
            </button>
            <button type="button" className="btn btn-outline" onClick={onSaved}>
              ホームへもどる
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="container-narrow">
      <form onSubmit={handleSubmit} className="card-panel">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px',
            marginBottom: '20px',
            paddingBottom: '14px',
            borderBottom: '1px solid var(--border-light)',
          }}
        >
          <div>
            <h1 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 600 }}>
              {editingEntry ? '記録を書き直す' : 'いまの記録を書く'}
            </h1>
            <p className="text-muted" style={{ margin: '4px 0 0' }}>
              書けるところだけで大丈夫です。いまの気分にあわせて深さを選べます。
            </p>
          </div>
          {editingEntry && (
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={onCancelEdit}
            >
              もどる
            </button>
          )}
        </div>

        {/* Depth Selector */}
        <div style={{ marginBottom: '26px' }}>
          <div className="field-label">記録の深さをえらぶ</div>
          <div className="grid-3">
            {DEPTH_OPTIONS.map((opt) => {
              const active = depth === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDepth(opt.id)}
                  style={{
                    textAlign: 'left',
                    padding: '14px 16px',
                    borderRadius: '12px',
                    border: active
                      ? '1px solid var(--green-400)'
                      : '1px solid var(--border-light)',
                    backgroundColor: active ? 'var(--green-50)' : 'var(--bg-page)',
                    color: active ? 'var(--green-800)' : 'var(--text-primary)',
                  }}
                >
                  <div style={{ fontWeight: 600, fontSize: '0.98rem', marginBottom: '4px' }}>
                    {opt.label}
                  </div>
                  <div
                    style={{
                      fontSize: '0.8rem',
                      color: active ? 'var(--green-800)' : 'var(--text-secondary)',
                      lineHeight: 1.55,
                    }}
                  >
                    {opt.subtitle}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <hr className="hairline-divider" />

        {/* 1. 心の天気 */}
        <section style={{ marginBottom: '24px' }}>
          <div className="field-label">1. 心の天気（いくつでも）</div>
          <p className="field-hint">
            どの天気にも良い・悪いはありません。いまに近い空をえらんでください。
          </p>
          <div className="chip-group">
            {WEATHER_OPTIONS.map((w) => {
              const selected = weathers.includes(w.id);
              return (
                <button
                  key={w.id}
                  type="button"
                  className={`choice-chip ${selected ? 'is-selected' : ''}`}
                  onClick={() => setWeathers((prev) => toggleItem(prev, w.id))}
                >
                  <span>{w.emoji}</span>
                  <span>{w.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. 気持ちの言葉 */}
        <section style={{ marginBottom: '24px' }}>
          <div className="field-label">2. 気持ちの言葉（いくつでも）</div>
          <p className="field-hint">
            当てはまる言葉がないときは、下の欄から自分の言葉を追加できます（次回から一覧に出ます）。
          </p>
          <div className="chip-group" style={{ marginBottom: '12px' }}>
            {FEELING_OPTIONS.map((f) => {
              const selected = feelings.includes(f.id);
              return (
                <button
                  key={f.id}
                  type="button"
                  className={`choice-chip ${selected ? 'is-selected' : ''}`}
                  onClick={() => setFeelings((prev) => toggleItem(prev, f.id))}
                >
                  <span>{f.emoji}</span>
                  <span>{f.label}</span>
                </button>
              );
            })}
            {child.customFeelings.map((word) => {
              const selected = feelings.includes(word);
              return (
                <span
                  key={word}
                  className={`choice-chip ${selected ? 'is-selected' : ''}`}
                  style={{ paddingRight: '8px' }}
                >
                  <button
                    type="button"
                    onClick={() => setFeelings((prev) => toggleItem(prev, word))}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      color: 'inherit',
                      fontSize: 'inherit',
                    }}
                  >
                    {word}
                  </button>
                  <button
                    type="button"
                    className="choice-chip-remove"
                    onClick={() => setPendingDeleteWord(word)}
                    title="自分の言葉から削除"
                    aria-label={`${word}を削除`}
                    style={{ background: 'transparent', border: 'none', color: 'inherit' }}
                  >
                    ×
                  </button>
                </span>
              );
            })}
          </div>

          <div style={{ display: 'flex', gap: '8px', maxWidth: '420px' }}>
            <input
              type="text"
              className="input-field"
              placeholder="自分の言葉を追加（例：そわそわ、言葉にならない）"
              value={newFeelingWord}
              onChange={(e) => setNewFeelingWord(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustomWord();
                }
              }}
            />
            <button
              type="button"
              className="btn btn-sm btn-soft"
              onClick={handleAddCustomWord}
            >
              追加
            </button>
          </div>
        </section>

        {/* 3. あったこと（場面） - normal / deep */}
        {(depth === 'normal' || depth === 'deep') && (
          <section style={{ marginBottom: '26px' }}>
            <div className="field-label">3. あったこと・場面</div>
            <p className="field-hint">どこでの出来事だったか、覚えていればえらべます。</p>
            <div className="chip-group" style={{ marginBottom: '10px' }}>
              {SCENE_OPTIONS.map((scene) => {
                const selected = scenes.includes(scene);
                return (
                  <button
                    key={scene}
                    type="button"
                    className={`choice-chip ${selected ? 'is-selected' : ''}`}
                    onClick={() => setScenes((prev) => toggleItem(prev, scene))}
                  >
                    {scene}
                  </button>
                );
              })}
            </div>
            <textarea
              className="textarea-field"
              placeholder="あったことについて書きたいことがあれば（書かなくても大丈夫です）"
              value={sceneNote}
              onChange={(e) => setSceneNote(e.target.value)}
            />
          </section>
        )}

        {/* 4. からだの感じ - deep */}
        {depth === 'deep' && (
          <section style={{ marginBottom: '26px' }}>
            <div className="field-label">4. からだの感じ</div>
            <p className="field-hint">そのとき、からだのどこかに気づいた感じはありましたか。</p>
            <div className="chip-group" style={{ marginBottom: '10px' }}>
              {BODY_OPTIONS.map((body) => {
                const selected = bodyFeelings.includes(body);
                return (
                  <button
                    key={body}
                    type="button"
                    className={`choice-chip ${selected ? 'is-selected' : ''}`}
                    onClick={() => setBodyFeelings((prev) => toggleItem(prev, body))}
                  >
                    {body}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              className="input-field"
              placeholder="からだの感じについてのメモ（任意）"
              value={bodyNote}
              onChange={(e) => setBodyNote(e.target.value)}
            />
          </section>
        )}

        {/* 5. こころに聞く一問 */}
        <section
          style={{
            marginBottom: '26px',
            padding: '18px',
            borderRadius: '12px',
            border: '1px solid var(--green-200)',
            backgroundColor: 'var(--green-50)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '8px',
              marginBottom: '6px',
            }}
          >
            <div className="field-label" style={{ marginBottom: 0 }}>
              こころに聞く一問
            </div>
            <button
              type="button"
              className="btn-link-quiet"
              onClick={handleSwitchPrompt}
            >
              別の問いにする
            </button>
          </div>
          <p style={{ margin: '0 0 8px', fontWeight: 500 }}>{currentPrompt}</p>
          <p className="field-hint">答えなくても大丈夫です。</p>
          <textarea
            className="textarea-field"
            placeholder="浮かんだことがあれば、そのまま書いてみてください"
            value={innerAnswer}
            onChange={(e) => setInnerAnswer(e.target.value)}
          />
        </section>

        {/* 6. 助けてほしいこと／見せたいもの - normal / deep */}
        {(depth === 'normal' || depth === 'deep') && (
          <section style={{ marginBottom: '26px' }}>
            <div className="field-label">助けてほしいこと／見せたいもの</div>
            <p className="field-hint">
              支援者に知っておいてほしいことや、見てもらいたいものがあれば残せます。
            </p>
            <div className="chip-group" style={{ marginBottom: '10px' }}>
              {HELP_OR_SHOW_OPTIONS.map((tag) => {
                const selected = helpOrShowTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    className={`choice-chip ${selected ? 'is-selected' : ''}`}
                    onClick={() => setHelpOrShowTags((prev) => toggleItem(prev, tag))}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
            <textarea
              className="textarea-field"
              placeholder="具体的に伝えたいことや見せたいものがあれば（任意）"
              value={helpOrShowNote}
              onChange={(e) => setHelpOrShowNote(e.target.value)}
            />
          </section>
        )}

        {/* 7. 明日の小さな願い */}
        <section style={{ marginBottom: '26px' }}>
          <div className="field-label">明日の小さな願い</div>
          <div className="chip-group" style={{ marginBottom: '10px' }}>
            {TOMORROW_WISH_OPTIONS.map((wish) => {
              const selected = tomorrowWishTags.includes(wish);
              return (
                <button
                  key={wish}
                  type="button"
                  className={`choice-chip ${selected ? 'is-selected' : ''}`}
                  onClick={() => setTomorrowWishTags((prev) => toggleItem(prev, wish))}
                >
                  {wish}
                </button>
              );
            })}
          </div>
          <input
            type="text"
            className="input-field"
            placeholder="明日の願いを言葉で書く（任意）"
            value={tomorrowWishNote}
            onChange={(e) => setTomorrowWishNote(e.target.value)}
          />
        </section>

        {/* 8. 自由記述 - normal / deep */}
        {(depth === 'normal' || depth === 'deep') && (
          <section style={{ marginBottom: '28px' }}>
            <div className="field-label">自由記述（書きたいときだけ）</div>
            <textarea
              className="textarea-field"
              placeholder="ほかに残しておきたいことがあれば、なんでも書けます"
              value={freeNote}
              onChange={(e) => setFreeNote(e.target.value)}
            />
          </section>
        )}

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '12px',
            paddingTop: '16px',
            borderTop: '1px solid var(--border-light)',
          }}
        >
          {editingEntry && (
            <button
              type="button"
              className="btn btn-outline"
              onClick={onCancelEdit}
            >
              やめる
            </button>
          )}
          <button type="submit" className="btn btn-primary">
            {editingEntry ? '変更を保存する' : '夜空に星を置く'}
          </button>
        </div>
      </form>

      <ConfirmDialog
        isOpen={pendingDeleteWord !== null}
        title="気持ちの言葉の削除"
        message={
          pendingDeleteWord
            ? `追加した気持ちの言葉「${pendingDeleteWord}」を削除しますか？`
            : ''
        }
        confirmLabel="削除する"
        onConfirm={() => {
          if (pendingDeleteWord) {
            removeCustomFeeling(child.id, pendingDeleteWord);
            setFeelings((prev) => prev.filter((f) => f !== pendingDeleteWord));
          }
          setPendingDeleteWord(null);
        }}
        onCancel={() => setPendingDeleteWord(null)}
      />
    </div>
  );
}
