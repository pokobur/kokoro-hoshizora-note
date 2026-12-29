import { useDriveSync } from '../../context/DriveSyncContext';
import { formatDateTimeJa } from '../../utils/dateUtils';

export function RestoreModal() {
  const {
    restoreModal,
    closeRestoreModal,
    backToRestoreList,
    selectRestoreFile,
    confirmRestore,
  } = useDriveSync();

  if (!restoreModal.isOpen) return null;

  const {
    step,
    dailyFiles,
    beforeRestoreFiles,
    selectedFile,
    selectedPayload,
    isFetchingFile,
    error,
  } = restoreModal;

  return (
    <div className="modal-backdrop" onClick={closeRestoreModal}>
      <div
        className="modal-panel"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Googleドライブからデータを復元"
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingBottom: '12px',
            marginBottom: '16px',
            borderBottom: '1px solid var(--border-light)',
          }}
        >
          <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 600 }}>
            Googleドライブから復元
          </h3>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={closeRestoreModal}
            disabled={step === 'restoring'}
          >
            とじる
          </button>
        </div>

        {error && (
          <div className="notice-box notice-box-green" style={{ marginBottom: '14px' }}>
            {error}
          </div>
        )}

        {step === 'loading' && (
          <p className="text-muted">Googleドライブ上の保存データを確認しています…</p>
        )}

        {step === 'list' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {dailyFiles.length === 0 && beforeRestoreFiles.length === 0 ? (
              <p className="text-muted">
                専用フォルダ「こころの星空ノート データ」内に復元できるバックアップファイルが見つかりませんでした。
              </p>
            ) : (
              <>
                {dailyFiles.length > 0 && (
                  <div>
                    <div className="field-label">日次バックアップ</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {dailyFiles.map((file) => (
                        <div
                          key={file.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '12px',
                            padding: '10px 12px',
                            border: '1px solid var(--border-light)',
                            borderRadius: '10px',
                            backgroundColor: 'var(--bg-subtle)',
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>
                              {file.displayDate}
                            </div>
                            <div className="text-muted" style={{ fontSize: '0.8rem' }}>
                              {file.name}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() => void selectRestoreFile(file)}
                            disabled={isFetchingFile}
                          >
                            {isFetchingFile ? '読込中…' : '内容を確認'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {beforeRestoreFiles.length > 0 && (
                  <div>
                    <div className="field-label">復元前の退避バックアップ</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {beforeRestoreFiles.map((file) => (
                        <div
                          key={file.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '12px',
                            padding: '10px 12px',
                            border: '1px solid var(--border-light)',
                            borderRadius: '10px',
                            backgroundColor: 'var(--bg-subtle)',
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>
                              {file.displayDate}
                            </div>
                            <div className="text-muted" style={{ fontSize: '0.8rem' }}>
                              {file.name}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={() => void selectRestoreFile(file)}
                            disabled={isFetchingFile}
                          >
                            内容を確認
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {step === 'confirm' && selectedPayload && selectedFile && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="notice-box notice-box-green">
              以下の内容でこの端末のデータを置き換えます。復元前に、現在の端末データはGoogleドライブへ退避保存されます。
            </div>
            <table className="clean-table">
              <tbody>
                <tr>
                  <th>対象ファイル</th>
                  <td>{selectedFile.name}</td>
                </tr>
                <tr>
                  <th>保存日時</th>
                  <td>{formatDateTimeJa(selectedPayload.exportedAt)}</td>
                </tr>
                <tr>
                  <th>登録されているこども</th>
                  <td className="num-tabular">{selectedPayload.data.children.length}名</td>
                </tr>
                <tr>
                  <th>こどもの記録</th>
                  <td className="num-tabular">{selectedPayload.data.reflections.length}件</td>
                </tr>
                <tr>
                  <th>支援者記録</th>
                  <td className="num-tabular">{selectedPayload.data.staffNotes.length}件</td>
                </tr>
              </tbody>
            </table>

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-outline"
                onClick={backToRestoreList}
              >
                一覧にもどる
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void confirmRestore()}
              >
                この内容で復元する
              </button>
            </div>
          </div>
        )}

        {step === 'restoring' && (
          <p className="text-muted">
            現在のデータを退避し、選択したバックアップを復元しています…
          </p>
        )}

        {step === 'completed' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="notice-box notice-box-green">
              Googleドライブからの復元が完了しました。
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={closeRestoreModal}
              >
                確認してとじる
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
