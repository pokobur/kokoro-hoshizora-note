import { useMemo, useState } from 'react';
import {
  DRIVE_FOLDER_NAME,
  GOOGLE_CLIENT_ID,
} from '../../config';
import { useAppData } from '../../context/AppDataContext';
import { useDriveSync } from '../../context/DriveSyncContext';
import { formatPasscodeLabels } from '../../data/options';
import { formatFirebaseAuthError } from '../../services/firebase';
import { Affiliation, StaffMember, StaffRole } from '../../types/models';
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
    facility,
    currentStaff,
    legacyLocalData,
    addAffiliation,
    removeAffiliation,
    addStaffMember,
    updateStaffMember,
    sendStaffPasswordResetEmail,
    removeStaffMember,
    resetAllDataEmpty,
    migrateLegacyLocalStorage,
  } = useAppData();

  const isAdmin = currentStaff?.role === 'admin';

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
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffAffiliationId, setNewStaffAffiliationId] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<StaffRole>('staff');
  const [newStaffPassword, setNewStaffPassword] = useState('');
  const [isAddingStaff, setIsAddingStaff] = useState(false);

  // Editing an existing staff member
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [editStaffName, setEditStaffName] = useState('');
  const [editStaffAffiliationId, setEditStaffAffiliationId] = useState('');
  const [editStaffRole, setEditStaffRole] = useState<StaffRole>('staff');
  const [staffNotice, setStaffNotice] = useState<string | null>(null);
  const [staffError, setStaffError] = useState<string | null>(null);

  const [facilityCopiedNotice, setFacilityCopiedNotice] = useState<string | null>(null);
  const [isMigratingLegacy, setIsMigratingLegacy] = useState(false);
  const [legacyMigrationNotice, setLegacyMigrationNotice] = useState<string | null>(null);
  const [isDeletingAll, setIsDeletingAll] = useState(false);
  const [deleteAllError, setDeleteAllError] = useState<string | null>(null);

  const [selectedChildId, setSelectedChildId] = useState<string>('all');
  const [exportSearchQuery, setExportSearchQuery] = useState('');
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

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStaffName.trim() || !newStaffEmail.trim() || newStaffPassword.length < 6) {
      return;
    }
    setStaffError(null);
    setStaffNotice(null);
    setIsAddingStaff(true);
    try {
      await addStaffMember(
        newStaffName,
        newStaffEmail,
        newStaffPassword,
        newStaffAffiliationId || undefined,
        newStaffRole
      );
      setSelectedStaffGroup(newStaffAffiliationId || 'none');
      setNewStaffName('');
      setNewStaffEmail('');
      setNewStaffPassword('');
      setNewStaffAffiliationId('');
      setNewStaffRole('staff');
      setStaffNotice('新しい職員アカウントを追加しました。');
    } catch (err) {
      setStaffError(formatFirebaseAuthError(err));
    } finally {
      setIsAddingStaff(false);
    }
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
    setEditStaffRole(member.role ?? 'staff');
    setStaffNotice(null);
    setStaffError(null);
  };

  const handleSaveStaffEdit = async (memberId: string) => {
    if (!editStaffName.trim()) return;
    setStaffError(null);
    try {
      await updateStaffMember(memberId, {
        name: editStaffName,
        affiliationId: editStaffAffiliationId || undefined,
        role: editStaffRole,
      });
      setEditingStaffId(null);
      setSelectedStaffGroup(editStaffAffiliationId || 'none');
      setStaffNotice(`職員「${editStaffName.trim()}」の情報を更新しました。`);
    } catch (err) {
      setStaffError(formatFirebaseAuthError(err));
    }
  };

  const handleSendPasswordReset = async (email: string) => {
    setStaffError(null);
    try {
      await sendStaffPasswordResetEmail(email);
      setStaffNotice(`${email} 宛てにパスワード再設定メールを送信しました。`);
    } catch (err) {
      setStaffError(formatFirebaseAuthError(err));
    }
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setFacilityCopiedNotice(`${label}をコピーしました。`);
    } catch {
      setFacilityCopiedNotice(`${label}のコピーに失敗しました。手動で選択してコピーしてください。`);
    }
  };

  const handleMigrateLegacy = async () => {
    setIsMigratingLegacy(true);
    setLegacyMigrationNotice(null);
    try {
      const result = await migrateLegacyLocalStorage();
      setLegacyMigrationNotice(
        `旧データの移行が完了しました（こども ${result.children}名・こどもの記録 ${result.reflections}件・育成記録 ${result.staffNotes}件）。端末内の旧データは削除しました。`
      );
    } catch (err) {
      setLegacyMigrationNotice(formatFirebaseAuthError(err));
    } finally {
      setIsMigratingLegacy(false);
    }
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
      message: `施設「${facility?.name ?? ''}」とすべてのデータ（所属・こども・こどもの記録・育成記録・コメント・秘密ポケット・参照ログ・お知らせ・既読状態・職員情報）を削除し、初期状態にもどしますか？\nこの操作は取り消せません。`,
      confirmLabel: '削除する',
    };
  }, [facility?.name, pendingConfirm]);

  const handleExecuteConfirm = async () => {
    if (!pendingConfirm) return;
    if (pendingConfirm.type === 'affiliation') {
      removeAffiliation(pendingConfirm.affiliation.id);
      setAffiliationNotice(
        `所属「${pendingConfirm.affiliation.name}」を削除しました（該当のこどもと職員は「未所属」になりました）。`
      );
      setPendingConfirm(null);
    } else if (pendingConfirm.type === 'staff') {
      try {
        await removeStaffMember(pendingConfirm.member.id);
        setStaffNotice(`職員「${pendingConfirm.member.name}」を削除しました。`);
      } catch (err) {
        setStaffError(formatFirebaseAuthError(err));
      }
      setPendingConfirm(null);
    } else if (pendingConfirm.type === 'clear-all') {
      setPendingConfirm(null);
      setDeleteAllError(null);
      setIsDeletingAll(true);
      try {
        await resetAllDataEmpty();
      } catch (err) {
        setDeleteAllError(formatFirebaseAuthError(err));
      } finally {
        setIsDeletingAll(false);
      }
    }
  };

  const kioskShareUrl =
    facility && typeof window !== 'undefined'
      ? `${window.location.origin}/?code=${facility.facilityCode}`
      : '';

  return (
    <div className="container">
      <h1 style={{ margin: '0 0 20px', fontSize: '1.35rem', fontWeight: 500 }}>
        データ連携・エクスポート・施設設定
      </h1>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
        {/* Facility Code & Shared Kiosk Link */}
        {facility && (
          <section className="card-panel-accent">
            <h2 className="heading-section">施設情報・共有端末用コード</h2>
            <p className="text-muted" style={{ marginTop: 0 }}>
              こどもの共有端末で初期設定をする際に、以下の施設コード（または専用URL）を使います。
            </p>

            <div
              className="notice-box"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <div>
                施設名：<strong>{facility.name}</strong>
              </div>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: '10px',
                }}
              >
                <span>
                  施設コード：
                  <strong
                    className="num-tabular"
                    style={{ fontSize: '1.05rem', letterSpacing: '0.08em' }}
                  >
                    {facility.facilityCode}
                  </strong>
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() =>
                    void handleCopyText(facility.facilityCode, '施設コード')
                  }
                >
                  コードをコピー
                </button>
              </div>
              {kioskShareUrl && (
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: '10px',
                  }}
                >
                  <span
                    className="text-muted"
                    style={{ fontSize: '0.82rem', wordBreak: 'break-all' }}
                  >
                    こども用URL：{kioskShareUrl}
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm btn-soft"
                    onClick={() => void handleCopyText(kioskShareUrl, 'こども用URL')}
                  >
                    URLをコピー
                  </button>
                </div>
              )}
            </div>

            {facilityCopiedNotice && (
              <p className="text-muted" style={{ margin: '8px 0 0', fontSize: '0.82rem' }}>
                {facilityCopiedNotice}
              </p>
            )}
          </section>
        )}

        {/* Legacy localStorage Migration */}
        {(legacyLocalData || legacyMigrationNotice) && (
          <section className="card-panel">
            <h2 className="heading-section">旧データ（端末内）のFirestore移行</h2>
            {legacyLocalData ? (
              <>
                <p className="text-muted" style={{ marginTop: 0 }}>
                  このブラウザに以前のバージョンで保存されていたデータが見つかりました。現在の施設へ取り込んだあと、端末内の旧データは消去されます。
                </p>
                <div className="notice-box" style={{ marginBottom: '12px' }}>
                  対象データ：こども {legacyLocalData.children.length}名 ／ こどもの記録{' '}
                  {legacyLocalData.reflections.length}件 ／ 育成記録{' '}
                  {legacyLocalData.staffNotes.length}件
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={isMigratingLegacy}
                  onClick={() => void handleMigrateLegacy()}
                >
                  {isMigratingLegacy
                    ? '移行中…'
                    : '旧データをFirestoreへ移行する'}
                </button>
              </>
            ) : null}
            {legacyMigrationNotice && (
              <div
                className="notice-box notice-box-green"
                style={{ marginTop: legacyLocalData ? '12px' : 0 }}
              >
                {legacyMigrationNotice}
              </div>
            )}
          </section>
        )}

        {/* 1. Google Drive Manual Backup */}
        <section className="card-panel">
          <h2 className="heading-section">
            施設のGoogleドライブ連携（手動バックアップ）
          </h2>
          <p className="text-muted" style={{ marginTop: 0 }}>
            通常の記録はリアルタイムでクラウド（Firestore）へ保存されます。Googleドライブ連携を使うと、施設のGoogleドライブ内に専用フォルダ「
            {DRIVE_FOLDER_NAME}」を作成し、JSONファイルとして手動バックアップと復元ができます。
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
                  {isConnected ? 'Googleドライブ連携中' : '未連携（クラウド保存中）'}
                </strong>
                {hasPendingSync ? ' ／ バックアップ未同期あり' : ''}
              </div>
              <div className="text-muted" style={{ fontSize: '0.82rem', marginTop: '2px' }}>
                最終バックアップ：{lastBackupAt ? formatDateTimeJa(lastBackupAt) : 'まだ実行していません'}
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
                      ? '今すぐ手動同期する'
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

          <p
            className="text-muted"
            style={{ margin: 0, fontSize: '0.8rem', wordBreak: 'break-all' }}
          >
            Google Client ID（設定済み）：{GOOGLE_CLIENT_ID}
          </p>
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
              育成記録をCSV出力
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

          {staffError && (
            <div
              className="notice-box"
              style={{
                marginBottom: '14px',
                borderColor: '#d9c5be',
                backgroundColor: '#faf3f0',
                color: '#7f4c3f',
              }}
            >
              {staffError}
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
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 600 }}>{member.name}</span>
                        {member.email && (
                          <span className="text-muted" style={{ fontSize: '0.8rem' }}>
                            {member.email}
                          </span>
                        )}
                        <span className="fact-pill" style={{ fontSize: '0.76rem' }}>
                          {member.role === 'admin' ? '管理者' : '一般職員'}
                        </span>
                        <span className="fact-pill" style={{ fontSize: '0.76rem' }}>
                          {memberAffName}
                        </span>
                      </div>
                      {isAdmin && (
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={() => startEditingStaff(member)}
                          >
                            {isEditing ? 'とじる' : '編集'}
                          </button>
                          {data.staffMembers.length > 1 &&
                            member.id !== currentStaff?.id && (
                              <button
                                type="button"
                                className="btn-link-quiet"
                                onClick={() =>
                                  setPendingConfirm({ type: 'staff', member })
                                }
                              >
                                削除
                              </button>
                            )}
                        </div>
                      )}
                    </div>

                    {isEditing && isAdmin && (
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

                        <div className="grid-2">
                          <div>
                            <label
                              className="field-label"
                              htmlFor={`edit-staff-role-${member.id}`}
                            >
                              権限
                            </label>
                            <select
                              id={`edit-staff-role-${member.id}`}
                              className="select-field"
                              value={editStaffRole}
                              onChange={(e) =>
                                setEditStaffRole(e.target.value as StaffRole)
                              }
                              disabled={member.id === currentStaff?.id}
                            >
                              <option value="staff">一般職員</option>
                              <option value="admin">管理者</option>
                            </select>
                          </div>
                          {member.email && (
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'flex-end',
                              }}
                            >
                              <button
                                type="button"
                                className="btn btn-sm btn-soft"
                                onClick={() =>
                                  void handleSendPasswordReset(member.email!)
                                }
                              >
                                パスワード再設定メールを送信
                              </button>
                            </div>
                          )}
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
                            onClick={() => void handleSaveStaffEdit(member.id)}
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

          {isAdmin ? (
            <>
              <div className="field-label" style={{ marginBottom: '10px' }}>
                新しい職員を追加
              </div>
              <form
                onSubmit={(e) => void handleAddStaff(e)}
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
                  style={{ flex: '1 1 140px', maxWidth: '180px' }}
                  placeholder="職員名"
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                />
                <input
                  type="email"
                  aria-label="新しい職員のメールアドレス"
                  className="input-field"
                  style={{ flex: '1 1 190px', maxWidth: '240px' }}
                  placeholder="メールアドレス"
                  value={newStaffEmail}
                  onChange={(e) => setNewStaffEmail(e.target.value)}
                />
                <select
                  aria-label="新しい職員の所属"
                  className="select-field"
                  style={{ width: 'auto', minWidth: '130px' }}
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
                <select
                  aria-label="新しい職員の権限"
                  className="select-field"
                  style={{ width: 'auto', minWidth: '110px' }}
                  value={newStaffRole}
                  onChange={(e) => setNewStaffRole(e.target.value as StaffRole)}
                >
                  <option value="staff">一般職員</option>
                  <option value="admin">管理者</option>
                </select>
                <input
                  type="password"
                  aria-label="新しい職員の初期パスワード"
                  className="input-field"
                  style={{ flex: '1 1 150px', maxWidth: '180px' }}
                  placeholder="パスワード（6文字以上）"
                  value={newStaffPassword}
                  onChange={(e) => setNewStaffPassword(e.target.value)}
                />
                <button
                  type="submit"
                  className="btn btn-sm btn-soft"
                  disabled={
                    isAddingStaff ||
                    !newStaffName.trim() ||
                    !newStaffEmail.trim() ||
                    newStaffPassword.length < 6
                  }
                >
                  {isAddingStaff ? '追加中…' : '職員を追加'}
                </button>
              </form>
            </>
          ) : (
            <p className="text-muted" style={{ margin: 0, fontSize: '0.84rem' }}>
              職員の追加・権限変更・削除は管理者アカウントで行えます。
            </p>
          )}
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
            施設配下のすべてのデータ（所属・こども・こどもの記録・育成記録・コメント・秘密ポケット・参照ログ・お知らせ・既読状態・職員情報）を削除し、施設作成の初期状態にもどします。
          </p>

          {deleteAllError && (
            <div
              className="notice-box"
              style={{
                marginBottom: '12px',
                borderColor: '#d9c5be',
                backgroundColor: '#faf3f0',
                color: '#7f4c3f',
              }}
            >
              {deleteAllError}
            </div>
          )}

          {isAdmin ? (
            <button
              type="button"
              className="btn btn-outline"
              disabled={isDeletingAll}
              onClick={() => {
                setDeleteAllError(null);
                setPendingConfirm({ type: 'clear-all' });
              }}
            >
              {isDeletingAll ? '削除中…' : '全データを削除する'}
            </button>
          ) : (
            <p className="text-muted" style={{ margin: 0, fontSize: '0.84rem' }}>
              全データの削除は管理者アカウントのみ実行できます。
            </p>
          )}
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
