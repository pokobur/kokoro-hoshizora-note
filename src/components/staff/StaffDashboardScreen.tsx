import { useMemo, useState } from 'react';
import { useAppData } from '../../context/AppDataContext';
import { StaffNotification, StaffNotificationType } from '../../types/models';
import { formatDateTimeJa } from '../../utils/dateUtils';
import {
  getNotificationsForStaff,
  isNotificationUnread,
} from '../../utils/notificationState';

export interface NotificationTarget {
  childId: string;
  tab: 'records' | 'notes';
  reflectionId?: string;
  noteId?: string;
  autoOpenComments?: boolean;
}

interface StaffDashboardScreenProps {
  activeStaffId: string;
  activeStaffName: string;
  onOpenNotificationTarget: (target: NotificationTarget) => void;
  onGoToList: () => void;
  onGoToGrowth: () => void;
}

type NotificationFilter = 'all' | 'unread';

function getNotificationCategoryLabel(type: StaffNotificationType): string {
  switch (type) {
    case 'reflection_created':
      return 'こどもの記録';
    case 'reflection_updated':
      return '記録の更新';
    case 'staff_note_created':
      return '育成記録';
    case 'note_comment_added':
      return 'コメント';
    case 'note_reply_added':
      return '返信';
  }
}

function getNotificationDescription(notif: StaffNotification): string {
  switch (notif.type) {
    case 'reflection_created':
      return `${notif.childName}さんが新しいこどもの記録を書きました`;
    case 'reflection_updated':
      return `${notif.childName}さんがこどもの記録を更新しました`;
    case 'staff_note_created':
      return `${notif.actorName}さんが ${notif.childName}さんの育成記録を追加しました`;
    case 'note_comment_added':
      return `${notif.actorName}さんが ${notif.childName}さんの育成記録にコメントしました`;
    case 'note_reply_added':
      return `${notif.actorName}さんが ${notif.childName}さんの育成記録のコメントに返信しました`;
  }
}

export function StaffDashboardScreen({
  activeStaffId,
  activeStaffName,
  onOpenNotificationTarget,
  onGoToList,
  onGoToGrowth,
}: StaffDashboardScreenProps) {
  const { data, markNotificationRead, markAllNotificationsRead } = useAppData();
  const [filterMode, setFilterMode] = useState<NotificationFilter>('all');

  const allNotifications = useMemo(
    () => getNotificationsForStaff(data.notifications, activeStaffId),
    [activeStaffId, data.notifications]
  );

  const unreadCount = useMemo(
    () =>
      allNotifications.filter((n) =>
        isNotificationUnread(n, data.notificationReadState, activeStaffId)
      ).length,
    [activeStaffId, allNotifications, data.notificationReadState]
  );

  const visibleNotifications = useMemo(() => {
    if (filterMode === 'unread') {
      return allNotifications.filter((n) =>
        isNotificationUnread(n, data.notificationReadState, activeStaffId)
      );
    }
    return allNotifications;
  }, [activeStaffId, allNotifications, data.notificationReadState, filterMode]);

  const handleOpenNotification = (notif: StaffNotification) => {
    if (isNotificationUnread(notif, data.notificationReadState, activeStaffId)) {
      markNotificationRead(activeStaffId, notif.id);
    }

    if (notif.type === 'reflection_created' || notif.type === 'reflection_updated') {
      onOpenNotificationTarget({
        childId: notif.childId,
        tab: 'records',
        reflectionId: notif.reflectionId,
      });
      return;
    }

    if (notif.type === 'staff_note_created') {
      onOpenNotificationTarget({
        childId: notif.childId,
        tab: 'notes',
        noteId: notif.noteId,
        autoOpenComments: false,
      });
      return;
    }

    onOpenNotificationTarget({
      childId: notif.childId,
      tab: 'notes',
      noteId: notif.noteId,
      autoOpenComments: true,
    });
  };

  return (
    <div className="container">
      <div className="card-panel" style={{ marginBottom: '20px' }}>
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
            <h1 style={{ margin: 0, fontSize: '1.38rem', fontWeight: 600 }}>
              ダッシュボード
            </h1>
            <p className="text-muted" style={{ margin: '4px 0 0', fontSize: '0.88rem' }}>
              {activeStaffName} さんへのお知らせ（自分の操作は表示されません）
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <button
              type="button"
              className="btn btn-outline"
              onClick={onGoToList}
            >
              こども一覧へ
            </button>
            <button
              type="button"
              className="btn btn-soft"
              onClick={onGoToGrowth}
            >
              育成記録を書く
            </button>
          </div>
        </div>
      </div>

      <section className="card-panel">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            marginBottom: '16px',
            paddingBottom: '10px',
            borderBottom: '1px solid var(--border-light)',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
            <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600 }}>
              お知らせ一覧
            </h2>
            <span className="fact-pill num-tabular" style={{ fontSize: '0.8rem' }}>
              未読 {unreadCount}件
            </span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                className={`btn btn-sm ${filterMode === 'all' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setFilterMode('all')}
              >
                すべて（{allNotifications.length}）
              </button>
              <button
                type="button"
                className={`btn btn-sm ${filterMode === 'unread' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setFilterMode('unread')}
              >
                未読のみ（{unreadCount}）
              </button>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                className="btn btn-sm btn-soft"
                onClick={() => markAllNotificationsRead(activeStaffId)}
              >
                すべて既読にする
              </button>
            )}
          </div>
        </div>

        {visibleNotifications.length === 0 ? (
          <p className="text-muted" style={{ margin: 0 }}>
            {filterMode === 'unread'
              ? '未読のお知らせはありません。'
              : 'まだお知らせはありません。こどもの記録の更新や育成記録・コメント・返信があるとここに届きます。'}
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {visibleNotifications.map((notif) => {
              const unread = isNotificationUnread(
                notif,
                data.notificationReadState,
                activeStaffId
              );
              const categoryLabel = getNotificationCategoryLabel(notif.type);
              const description = getNotificationDescription(notif);

              return (
                <button
                  key={notif.id}
                  type="button"
                  onClick={() => handleOpenNotification(notif)}
                  style={{
                    textAlign: 'left',
                    width: '100%',
                    padding: '14px 16px',
                    borderRadius: '12px',
                    border: unread
                      ? '1px solid var(--green-200)'
                      : '1px solid var(--border-light)',
                    borderLeft: unread
                      ? '4px solid var(--green-600)'
                      : '1px solid var(--border-light)',
                    backgroundColor: unread ? 'var(--green-50)' : 'var(--bg-page)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                    color: 'inherit',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      {unread && (
                        <span
                          className="fact-pill"
                          style={{
                            backgroundColor: '#ffffff',
                            borderColor: 'var(--green-600)',
                            color: 'var(--green-800)',
                            fontWeight: 600,
                            fontSize: '0.74rem',
                          }}
                        >
                          未読
                        </span>
                      )}
                      <span className="fact-pill" style={{ fontSize: '0.76rem' }}>
                        {categoryLabel}
                      </span>
                      <span className="fact-pill" style={{ fontSize: '0.76rem' }}>
                        {notif.childName}
                      </span>
                    </div>
                    <span
                      className="text-muted num-tabular"
                      style={{ fontSize: '0.8rem' }}
                    >
                      {formatDateTimeJa(notif.createdAt)}
                    </span>
                  </div>

                  <div style={{ fontWeight: unread ? 600 : 500, fontSize: '0.96rem' }}>
                    {description}
                  </div>

                  {notif.preview && (
                    <div
                      className="text-muted"
                      style={{ fontSize: '0.84rem', lineHeight: 1.45 }}
                    >
                      {notif.preview}
                    </div>
                  )}

                  <div
                    style={{
                      fontSize: '0.8rem',
                      color: 'var(--green-800)',
                      fontWeight: 500,
                    }}
                  >
                    対象の画面をひらく →
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
