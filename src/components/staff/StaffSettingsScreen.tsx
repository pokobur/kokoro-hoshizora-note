import { useMemo, useState } from 'react';
import {
  DRIVE_FOLDER_NAME,
  getEffectiveGoogleClientId,
  setCustomGoogleClientId,
} from '../../config';
import { useAppData } from '../../context/AppDataContext';
import { useDriveSync } from '../../context/DriveSyncContext';
import { formatPasscodeLabels } from '../../data/options';
import { Affiliation, StaffMember } from '../../types/models';
import { formatDateTimeJa } from '../../utils/dateUtils';
import {
  exportChildrenJson,
  exportReflectionsCsv,
  exportStaffNotesCsv,
} from '../../utils/exportData';
import { getCurrentGradeLabel } from '../../utils/gradeUtils';
import { getAffiliationName } from '../../utils/readState';
import { ConfirmDialog } from '../common/ConfirmDialog';

type SettingsConfirmAction =
  | { type: 'affiliation'; affiliation: Affiliation }
  | { type: 'staff'; member: StaffMember }
  | { type: 'clear-all' };

export function StaffSettingsScreen() {
  const {
    data,
    addAffiliation,
    removeAffiliation,
    addStaffMember,
    updateStaffMember,
    removeStaffMember,
    resetAllDataEmpty,
  } = useAppData();

  const {
    isConnected,
    isConnecting,
    isSyncing,
    hasPendingSync,
    lastBackupAt,
    statusNotice,
    conflict,
    connectAndSync,
    syncNow,
    openRestoreModal,
    resolveConflictByOverwrite,
    resolveConflictByRestore,
  } = useDriveSync();

  const [newAffiliationName, setNewAffiliationName] = useState('');
  const [affiliationNotice, setAffiliationNotice] = useState<string | null>(null);
  const [passcodeSearchQuery, setPasscodeSearchQuery] = useState('');

  // Staff affiliation group tab ('none' for 未所属 or affiliation.id)
  const [selectedStaffGroup, setSelectedStaffGroup] = useState<string>(
    () => data.affiliations[0]?.id ?? 'none'
  );
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffAffiliationId, setNewStaffAffiliationId] = useState('');
  const [newStaffPassword, setNewStaffPassword] = useState('');

  // Editing an existing staff member
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [editStaffName, setEditStaffName] = useState('');
  const [editStaffAffiliationId, setEditStaffAffiliationId] = useState('');
  const [editStaffPassword, setEditStaffPassword] = useState('');
  const [staffNotice, setStaffNotice] = useState<string | null>(null);

  const [selectedChildId, setSelectedChildId] = useState<string>('all');
  const [exportSearchQuery, setExportSearchQuery] = useState('');
  const [showClientIdConfig, setShowClientIdConfig] = useState(false);
  const [clientIdInput, setClientIdInput] = useState(() => getEffectiveGoogleClientId());
  const [clientIdSavedMessage, setClientIdSavedMessage] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<SettingsConfirmAction | null>(null);

  const trimmedExportQuery = exportSearchQuery.trim().toLowerCase();
  const filteredExportChildren = useMemo(() => {
    if (!trimmedExportQuery) return data.children;
    return data.children.filter((c) =>
      c.name.toLowerCase().includes(trimmedExportQuery)
    );
  }, [data.children, trimmedExportQuery]);

  const effectiveSelectedChildId = useMemo(() => {
    if (!trimmedExportQuery) return selectedChildId;
    if (
      selectedChildId !== 'all' &&
      filteredExportChildren.some((c) => c.id === selectedChildId)
    ) {
      return selectedChildId;
    }
    return filteredExportChildren[0]?.id ?? 'none';
  }, [filteredExportChildren, selectedChildId, trimmedExportQuery]);

  const targetChildId =
    effectiveSelectedChildId === 'all' || effectiveSelectedChildId === 'none'
      ? undefined
      : effectiveSelectedChildId;
  const exportDisabledNoTarget =
    data.children.length === 0 || effectiveSelectedChildId === 'none';

  const trimmedPasscodeQuery = passcodeSearchQuery.trim().toLowerCase();
  const passcodeMatchedChildren = useMemo(() => {
    if (!trimmedPasscodeQuery) return [];
    return data.children.filter((c) =>
      c.name.toLowerCase().includes(trimmedPasscodeQuery)
    );
  }, [data.children, trimmedPasscodeQuery]);

  // Keep selected staff group valid and compute members in that group
  const effectiveStaffGroup = useMemo(() => {
    if (
      selectedStaffGroup !== 'none' &&
      data.affiliations.some((a) => a.id === selectedStaffGroup)
    ) {
      return selectedStaffGroup;
    }
    return 'none';
  }, [data.affiliations, selectedStaffGroup]);

  const staffCountByGroup = useMemo(() => {
    const validAffIds = new Set(data.affiliations.map((a) => a.id));
    const counts = new Map<string, number>();
    let noneCount = 0;
    for (const m of data.staffMembers) {
      if (m.affiliationId && validAffIds.has(m.affiliationId)) {
        counts.set(m.affiliationId, (counts.get(m.affiliationId) ?? 0) + 1);
      } else {
        noneCount += 1;
      }
    }
    return { counts, noneCount };
  }, [data.affiliations, data.staffMembers]);

  const visibleStaffInGroup = useMemo(() => {
    const validAffIds = new Set(data.affiliations.map((a) => a.id));
    if (effectiveStaffGroup === 'none') {
      return data.staffMembers.filter(
        (m) => !m.affiliationId || !validAffIds.has(m.affiliationId)
      );
    }
    return data.staffMembers.filter((m) => m.affiliationId === effectiveStaffGroup);
  }, [data.affiliations, data.staffMembers, effectiveStaffGroup]);

  const handleAddAffiliation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAffiliationName.trim()) return;
    addAffiliation(newAffiliationName);
    setAffiliationNotice(`所属「${newAffiliationName.trim()}」を追加しました。`);
    setNewAffiliationName('');
  };

  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStaffName.trim() || !newStaffPassword.trim()) return;
    addStaffMember(newStaffName, newStaffPassword, newStaffAffiliationId || undefined);
    setSelectedStaffGroup(newStaffAffiliationId || 'none');
    setNewStaffName('');
    setNewStaffPassword('');
    setNewStaffAffiliationId('');
    setStaffNotice('新しい職員アカウントを追加しました。');
  };

  const startEditingStaff = (member: StaffMember) => {
    if (editingStaffId === member.id) {
      setEditingStaffId(null);
      return;
    }
    setEditingStaffId(member.id);
    setEditStaffName(member.name);
    setEditStaffAffiliationId(
      member.affiliationId && data.affiliations.some((a) => a.id === member.affiliationId)
        ? member.affiliationId
        : ''
    );
    setEditStaffPassword('');
    setStaffNotice(null);
  };

  const handleSaveStaffEdit = (memberId: string) => {
    if (!editStaffName.trim()) return;
    updateStaffMember(memberId, {
      name: editStaffName,
      affiliationId: editStaffAffiliationId || undefined,
      password: editStaffPassword,
    });
    setEditingStaffId(null);
    setEditStaffPassword('');
    setSelectedStaffGroup(editStaffAffiliationId || 'none');
    setStaffNotice(`職員「${editStaffName.trim()}」の情報を更新しました。`);
  };

  const handleSaveClientId = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomGoogleClientId(clientIdInput);
    setClientIdSavedMessage('Google Client ID の設定を更新しました。');
  };

  const confirmDialogMeta = useMemo(() => {
    if (!pendingConfirm) return null;
    if (pendingConfirm.type === 'affiliation') {
      return {
        title: '所属の削除',
        message: `所属「${pendingConfirm.affiliation.name}」を削除しますか？\nこの所属のこどもと職員は「未所属」になります。`,
        confirmLabel: '削除する',
      };
    }
    if (pendingConfirm.type === 'staff') {
      return {
        title: '職員アカウントの削除',
        message: `職員「${pendingConfirm.member.name}」を削除しますか？`,
        confirmLabel: '削除する',
      };
    }
    return {
      title: '全データの削除',
      message: '本当にすべてのこどもと記録（夜空・秘密ポケット・支援者記録・所属）を削除しますか？',
      confirmLabel: '削除する',
    };
  }, [pendingConfirm]);

  const handleExecuteConfirm = () => {
    if (!pendingConfirm) return;
    if (pendingConfirm.type === 'affiliation') {
      removeAffiliation(pendingConfirm.affiliation.id);
      setAffiliationNotice(
        `所属「${pendingConfirm.affiliation.name}」を削除しました（該当のこどもと職員は「未所属」になりました）。`
      );
    } else if (pendingConfirm.type === 'staff') {
      removeStaffMember(pendingConfirm.member.id);
      setStaffNotice(`職員「${pendingConfirm.member.name}」を削除しました。`);
    } else if (pendingConfirm.type === 'clear-all') {
      resetAllDataEmpty();
    }
    setPendingConfirm(null);
  };

  return (
    <div className="container">
      <h1 style={{ margin: '0 0 20px', fontSize: '1.35rem', fontWeight: 500 }}>
        データ連携・エクスポート・施設設定
      </h1>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
        {/* 1. Google Drive Sync */}
        <section className="card-panel-accent">
          <h2 className="heading-section">施設のGoogleドライブ連携</h2>
          <p className="text-muted" style={{ marginTop: 0 }}>
            施設のGoogleアカウントで連携すると、Googleドライブ内に専用フォルダ「{DRIVE_FOLDER_NAME}
            」を作成し、JSONファイルとして自動保存します。端末が変わってもデータを引き継げます。
          </p>
          <p className="text-muted" style={{ marginTop: 0, fontSize: '0.84rem' }}>
            連携前やオフライン時はこの端末のブラウザ（localStorage）に保持し、連携・オンライン復帰後に同期します。Googleドライブ保存以外の外部送信は行いません。
          </p>

          <div
            className="notice-box"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
              marginBottom: '14px',
            }}
          >
            <div>
              <div>
                状態：
                <strong>
                  {isConnected ? 'Googleドライブ連携中' : '未連携（端末内に保存中）'}
                </strong>
                {hasPendingSync ? ' ／ 未同期の変更あり' : ''}
              </div>
              <div className="text-muted" style={{ fontSize: '0.82rem', marginTop: '2px' }}>
                最終同期：{lastBackupAt ? formatDateTimeJa(lastBackupAt) : 'まだ同期していません'}
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void (isConnected ? syncNow() : connectAndSync())}
                disabled={isConnecting || isSyncing}
              >
                {isConnecting
                  ? '連携中…'
                  : isSyncing
                    ? '同期中…'
                    : isConnected
                      ? '今すぐ同期する'
                      : 'Googleドライブと連携・同期'}
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => void openRestoreModal()}
                disabled={isConnecting || isSyncing}
              >
                Googleドライブから復元
              </button>
            </div>
          </div>

          {statusNotice && (
            <div className="notice-box notice-box-green" style={{ marginBottom: '12px' }}>
              {statusNotice.text}
            </div>
          )}

          {conflict && (
            <div className="notice-box notice-box-green" style={{ marginBottom: '12px' }}>
              <div style={{ fontWeight: 600, marginBottom: '6px' }}>
                Googleドライブ上に既存データ（{conflict.remoteFile.displayDate}
                ）があります
              </div>
              <p style={{ margin: '0 0 10px', fontSize: '0.86rem' }}>
                他の端末で保存されたデータを取り込むか、この端末のデータで上書きするかを選択してください。
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={resolveConflictByRestore}
                >
                  ドライブのデータを確認して復元
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() => void resolveConflictByOverwrite()}
                >
                  この端末のデータで上書き同期
                </button>
              </div>
            </div>
          )}

          <div>
            <button
              type="button"
              className="btn-link-quiet"
              onClick={() => setShowClientIdConfig((prev) => !prev)}
            >
              {showClientIdConfig
                ? 'Google Client ID 設定をとじる'
                : '施設独自の Google Client ID を設定・確認する'}
            </button>

            {showClientIdConfig && (
              <form
                onSubmit={handleSaveClientId}
                style={{
                  marginTop: '10px',
                  padding: '16px',
                  backgroundColor: 'var(--bg-page)',
                  border: '1px solid var(--border-light)',
                  borderRadius: '12px',
                }}
              >
                <label className="field-label" htmlFor="google-client-id-input">
                  OAuth 2.0 クライアント ID
                </label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <input
                    id="google-client-id-input"
                    type="text"
                    className="input-field"
                    style={{ flex: '1 1 320px' }}
                    value={clientIdInput}
                    onChange={(e) => setClientIdInput(e.target.value)}
                  />
                  <button type="submit" className="btn btn-sm btn-outline">
                    保存
                  </button>
                </div>
                {clientIdSavedMessage && (
                  <p className="text-muted" style={{ margin: '6px 0 0', fontSize: '0.82rem' }}>
                    {clientIdSavedMessage}
                  </p>
                )}
              </form>
            )}
          </div>
        </section>

        {/* 2. Data Export */}
        <section className="card-panel">
          <h2 className="heading-section">データエクスポート（JSON / CSV）</h2>
          <p className="text-muted" style={{ marginTop: 0 }}>
            こどもごと、または全員分の記録をJSON・CSV形式で書き出します。秘密ポケットの中身は通常のエクスポートには含まれません。
          </p>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '10px',
              marginBottom: '14px',
            }}
          >
            <input
              type="search"
              aria-label="エクスポート対象のこどもを名前で検索"
              className="input-field"
              style={{ width: 'auto', minWidth: '210px', flex: '0 1 260px' }}
              placeholder="名前でこどもを検索…"
              value={exportSearchQuery}
              onChange={(e) => setExportSearchQuery(e.target.value)}
            />
            {exportSearchQuery && (
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => {
                  setExportSearchQuery('');
                  setSelectedChildId('all');
                }}
              >
                クリア
              </button>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '12px',
              marginBottom: '14px',
            }}
          >
            <label htmlFor="export-scope-select" className="field-label" style={{ margin: 0 }}>
              対象：
            </label>
            <select
              id="export-scope-select"
              className="select-field"
              style={{ width: 'auto', minWidth: '220px' }}
              value={effectiveSelectedChildId}
              onChange={(e) => setSelectedChildId(e.target.value)}
            >
              {!trimmedExportQuery && (
                <option value="all">全員（{data.children.length}名）</option>
              )}
              {filteredExportChildren.length === 0 ? (
                <option value="none">一致するこどもは見つかりませんでした</option>
              ) : (
                filteredExportChildren.map((c) => {
                  const currentGrade = getCurrentGradeLabel(c);
                  return (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {currentGrade ? `（${currentGrade}）` : ''}
                    </option>
                  );
                })
              )}
            </select>
            {trimmedExportQuery && (
              <span className="text-muted num-tabular" style={{ fontSize: '0.82rem' }}>
                {filteredExportChildren.length}名一致
              </span>
            )}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => exportChildrenJson(data, targetChildId)}
              disabled={exportDisabledNoTarget}
            >
              JSONで出力
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => exportReflectionsCsv(data, targetChildId)}
              disabled={exportDisabledNoTarget || data.reflections.length === 0}
            >
              こどもの記録をCSV出力
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => exportStaffNotesCsv(data, targetChildId)}
              disabled={exportDisabledNoTarget || data.staffNotes.length === 0}
            >
              支援者記録をCSV出力
            </button>
          </div>
        </section>

        {/* 3. Affiliation Management */}
        <section className="card-panel">
          <h2 className="heading-section">所属の管理</h2>
          <p className="text-muted" style={{ marginTop: 0 }}>
            ユニット・ホームなどの所属を追加・削除できます。所属を削除すると、その所属のこどもと職員は「未所属」になります。
          </p>

          {affiliationNotice && (
            <div className="notice-box notice-box-green" style={{ marginBottom: '14px' }}>
              {affiliationNotice}
            </div>
          )}

          {data.affiliations.length === 0 ? (
            <p className="text-muted" style={{ marginBottom: '14px' }}>
              登録されている所属はありません。
            </p>
          ) : (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                marginBottom: '16px',
              }}
            >
              {data.affiliations.map((aff) => {
                const childCount = data.children.filter(
                  (c) => c.affiliationId === aff.id
                ).length;
                const staffCount = data.staffMembers.filter(
                  (m) => m.affiliationId === aff.id
                ).length;
                return (
                  <div
                    key={aff.id}
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '10px 16px',
                      borderRadius: '10px',
                      border: '1px solid var(--border-light)',
                      backgroundColor: 'var(--bg-page)',
                    }}
                  >
                    <div>
                      <span style={{ fontWeight: 600 }}>{aff.name}</span>
                      <span
                        className="text-muted num-tabular"
                        style={{ marginLeft: '10px', fontSize: '0.84rem' }}
                      >
                        （こども {childCount}名 ／ 職員 {staffCount}名）
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn-link-quiet"
                      onClick={() =>
                        setPendingConfirm({ type: 'affiliation', affiliation: aff })
                      }
                    >
                      削除
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <form
            onSubmit={handleAddAffiliation}
            style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', maxWidth: '420px' }}
          >
            <input
              type="text"
              className="input-field"
              style={{ flex: '1 1 220px' }}
              placeholder="新しい所属名（例：つきユニット）"
              value={newAffiliationName}
              onChange={(e) => setNewAffiliationName(e.target.value)}
            />
            <button
              type="submit"
              className="btn btn-sm btn-soft"
              disabled={!newAffiliationName.trim()}
            >
              所属を追加
            </button>
          </form>
        </section>

        {/* 4. Child Passcodes (Search-only staff lookup) */}
        <section className="card-panel">
          <h2 className="heading-section">こどもの絵の合言葉の確認</h2>
          <p className="text-muted" style={{ marginTop: 0 }}>
            こどもが合言葉を忘れた場合の確認用です（一覧表示せず、名前で検索したこどもだけ表示します）。再設定は各こどもの詳細画面から行えます。
          </p>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '8px',
              alignItems: 'center',
              marginBottom: '14px',
            }}
          >
            <input
              type="search"
              aria-label="絵の合言葉を確認したいこどもの名前を検索"
              className="input-field"
              style={{ flex: '1 1 220px', maxWidth: '320px' }}
              placeholder="こどもの名前で検索…"
              value={passcodeSearchQuery}
              onChange={(e) => setPasscodeSearchQuery(e.target.value)}
            />
            {passcodeSearchQuery && (
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => setPasscodeSearchQuery('')}
              >
                クリア
              </button>
            )}
          </div>

          {!trimmedPasscodeQuery ? (
            <p className="text-muted" style={{ margin: 0 }}>
              名前を入力して検索すると、該当するこどもの絵の合言葉が表示されます。
            </p>
          ) : passcodeMatchedChildren.length === 0 ? (
            <p className="text-muted" style={{ margin: 0 }}>
              「{passcodeSearchQuery.trim()}」に一致するこどもは見つかりませんでした。
            </p>
          ) : (
            <div className="table-wrap">
              <table className="clean-table">
                <thead>
                  <tr>
                    <th>名前</th>
                    <th>所属</th>
                    <th>学年・区分</th>
                    <th>絵の合言葉（順番）</th>
                  </tr>
                </thead>
                <tbody>
                  {passcodeMatchedChildren.map((child) => (
                    <tr key={child.id}>
                      <td style={{ fontWeight: 600 }}>{child.name}</td>
                      <td>{getAffiliationName(child.affiliationId, data.affiliations)}</td>
                      <td>{getCurrentGradeLabel(child) || '—'}</td>
                      <td>{formatPasscodeLabels(child.passcode)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* 5. Staff Account, Affiliation & Password Management */}
        <section className="card-panel">
          <h2 className="heading-section">職員アカウント・所属・パスワード管理</h2>
          <p className="text-muted" style={{ marginTop: 0 }}>
            所属ごとに職員を切り替えて表示し、名前・所属・パスワードの編集や新規追加を行えます。
          </p>

          {staffNotice && (
            <div className="notice-box notice-box-green" style={{ marginBottom: '14px' }}>
              {staffNotice}
            </div>
          )}

          {/* Affiliation Group Tabs */}
          <div style={{ marginBottom: '14px' }}>
            <div
              className="text-muted"
              style={{ fontSize: '0.82rem', marginBottom: '8px' }}
            >
              表示する所属グループ
            </div>
            <div className="chip-group">
              {data.affiliations.map((aff) => {
                const count = staffCountByGroup.counts.get(aff.id) ?? 0;
                return (
                  <button
                    key={aff.id}
                    type="button"
                    className={`choice-chip ${effectiveStaffGroup === aff.id ? 'is-selected' : ''}`}
                    onClick={() => setSelectedStaffGroup(aff.id)}
                  >
                    {aff.name}（{count}名）
                  </button>
                );
              })}
              <button
                type="button"
                className={`choice-chip ${effectiveStaffGroup === 'none' ? 'is-selected' : ''}`}
                onClick={() => setSelectedStaffGroup('none')}
              >
                未所属（{staffCountByGroup.noneCount}名）
              </button>
            </div>
          </div>

          {/* Staff List for Selected Group */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              marginBottom: '20px',
            }}
          >
            {visibleStaffInGroup.length === 0 ? (
              <p className="text-muted" style={{ margin: 0 }}>
                このグループに登録されている職員はいません。
              </p>
            ) : (
              visibleStaffInGroup.map((member) => {
                const isEditing = editingStaffId === member.id;
                const memberAffName = getAffiliationName(
                  member.affiliationId,
                  data.affiliations
                );
                return (
                  <div
                    key={member.id}
                    style={{
                      padding: '12px 16px',
                      borderRadius: '12px',
                      border: '1px solid var(--border-light)',
                      backgroundColor: 'var(--bg-page)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span style={{ fontWeight: 600 }}>{member.name}</span>
                        <span className="fact-pill" style={{ fontSize: '0.76rem' }}>
                          {memberAffName}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          onClick={() => startEditingStaff(member)}
                        >
                          {isEditing ? 'とじる' : '編集'}
                        </button>
                        {data.staffMembers.length > 1 && (
                          <button
                            type="button"
                            className="btn-link-quiet"
                            onClick={() => setPendingConfirm({ type: 'staff', member })}
                          >
                            削除
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditing && (
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '12px',
                          marginTop: '12px',
                          paddingTop: '12px',
                          borderTop: '1px solid var(--border-light)',
                        }}
                      >
                        <div className="grid-2">
                          <div>
                            <label
                              className="field-label"
                              htmlFor={`edit-staff-name-${member.id}`}
                            >
                              職員名
                            </label>
                            <input
                              id={`edit-staff-name-${member.id}`}
                              type="text"
                              className="input-field"
                              value={editStaffName}
                              onChange={(e) => setEditStaffName(e.target.value)}
                            />
                          </div>
                          <div>
                            <label
                              className="field-label"
                              htmlFor={`edit-staff-aff-${member.id}`}
                            >
                              所属
                            </label>
                            <select
                              id={`edit-staff-aff-${member.id}`}
                              className="select-field"
                              value={editStaffAffiliationId}
                              onChange={(e) => setEditStaffAffiliationId(e.target.value)}
                            >
                              <option value="">未所属</option>
                              {data.affiliations.map((aff) => (
                                <option key={aff.id} value={aff.id}>
                                  {aff.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label
                            className="field-label"
                            htmlFor={`edit-staff-pw-${member.id}`}
                          >
                            新しいパスワード（変更する場合のみ入力）
                          </label>
                          <input
                            id={`edit-staff-pw-${member.id}`}
                            type="password"
                            className="input-field"
                            style={{ maxWidth: '300px' }}
                            placeholder="変更しない場合は空欄"
                            value={editStaffPassword}
                            onChange={(e) => setEditStaffPassword(e.target.value)}
                          />
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={() => setEditingStaffId(null)}
                          >
                            キャンセル
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            disabled={!editStaffName.trim()}
                            onClick={() => handleSaveStaffEdit(member.id)}
                          >
                            変更を保存
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <hr className="hairline-divider" style={{ margin: '14px 0' }} />

          <div className="field-label" style={{ marginBottom: '10px' }}>
            新しい職員を追加
          </div>
          <form
            onSubmit={handleAddStaff}
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '8px',
              alignItems: 'center',
            }}
          >
            <input
              type="text"
              aria-label="新しい職員名"
              className="input-field"
              style={{ flex: '1 1 160px', maxWidth: '210px' }}
              placeholder="新しい職員名"
              value={newStaffName}
              onChange={(e) => setNewStaffName(e.target.value)}
            />
            <select
              aria-label="新しい職員の所属"
              className="select-field"
              style={{ width: 'auto', minWidth: '150px' }}
              value={newStaffAffiliationId}
              onChange={(e) => setNewStaffAffiliationId(e.target.value)}
            >
              <option value="">未所属</option>
              {data.affiliations.map((aff) => (
                <option key={aff.id} value={aff.id}>
                  {aff.name}
                </option>
              ))}
            </select>
            <input
              type="password"
              aria-label="新しい職員の初期パスワード"
              className="input-field"
              style={{ flex: '1 1 150px', maxWidth: '190px' }}
              placeholder="初期パスワード"
              value={newStaffPassword}
              onChange={(e) => setNewStaffPassword(e.target.value)}
            />
            <button
              type="submit"
              className="btn btn-sm btn-soft"
              disabled={!newStaffName.trim() || !newStaffPassword.trim()}
            >
              職員を追加
            </button>
          </form>
        </section>

        {/* 6. Facility-wide Secret Pocket Access Audit Log */}
        <section className="card-panel">
          <h2 className="heading-section">
            秘密ポケット参照ログ一覧（{data.secretAccessLogs.length} 件）
          </h2>
          {data.secretAccessLogs.length === 0 ? (
            <p className="text-muted" style={{ margin: 0 }}>
              秘密ポケットの参照履歴はありません。
            </p>
          ) : (
            <div className="audit-ledger">
              <div className="audit-ledger-head">
                <span>参照日時</span>
                <span>支援者</span>
                <span>対象のこども</span>
                <span>参照理由</span>
              </div>
              {data.secretAccessLogs
                .slice()
                .sort((a, b) => b.accessedAt.localeCompare(a.accessedAt))
                .map((log) => (
                  <div key={log.id} className="audit-ledger-row">
                    <span className="num-tabular">{formatDateTimeJa(log.accessedAt)}</span>
                    <span>{log.staffName}</span>
                    <span>{log.childName}</span>
                    <span className="audit-ledger-reason">{log.reason}</span>
                  </div>
                ))}
            </div>
          )}
        </section>

        {/* 7. Full Data Delete Only */}
        <section className="card-panel">
          <h2 className="heading-section">データの削除</h2>
          <p className="text-muted" style={{ marginTop: 0 }}>
            登録されているすべてのこども・記録・支援者記録・所属データを削除して初期化します。
          </p>

          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setPendingConfirm({ type: 'clear-all' })}
          >
            全データを削除する
          </button>
        </section>
      </div>

      <ConfirmDialog
        isOpen={pendingConfirm !== null}
        title={confirmDialogMeta?.title ?? '確認'}
        message={confirmDialogMeta?.message ?? ''}
        confirmLabel={confirmDialogMeta?.confirmLabel ?? '削除する'}
        onConfirm={handleExecuteConfirm}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
}
