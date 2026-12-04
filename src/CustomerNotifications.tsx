import { useCallback, useEffect, useState } from 'react';
import { supabase } from './lib/supabaseclient';

type Notification = {
  id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  created_at: string;
};

const styles = {
  button: {
    padding: '9px 13px',
    border: 0,
    borderRadius: 8,
    background: '#174b38',
    color: '#fff',
    fontWeight: 700,
    cursor: 'pointer',
  } as React.CSSProperties,
  secondary: {
    padding: '8px 12px',
    border: '1px solid #dce5dc',
    borderRadius: 8,
    background: '#f1f5f0',
    color: '#174b38',
    fontWeight: 600,
    cursor: 'pointer',
  } as React.CSSProperties,
};

function notificationIcon(type: string) {
  const value = type.toLowerCase();

  if (value.includes('payment')) return '💳';
  if (value.includes('subscription')) return '📋';
  if (value.includes('delivery') || value.includes('order')) return '🚚';
  if (value.includes('support')) return '🎧';
  if (value.includes('promo')) return '🎁';

  return '🔔';
}

export default function CustomerNotifications() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    if (!supabase) {
      setMessage('Supabase कनेक्शन उपलब्ध नहीं है।');
      setLoading(false);
      return;
    }

    setLoading(true);
    setMessage('');

    const { data: userData, error: userError } = await supabase.auth.getUser();

    if (userError || !userData.user) {
      setMessage('Notifications देखने के लिए Login करें।');
      setLoading(false);
      return;
    }

    const { data, error } = await supabase
      .from('notifications')
      .select('id, title, message, type, is_read, created_at')
      .eq('user_id', userData.user.id)
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      setMessage(
        'Notifications अभी उपलब्ध नहीं हैं। Database Setup के बाद यह सुविधा शुरू होगी।'
      );
    } else {
      setNotifications((data || []) as Notification[]);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const unreadCount = notifications.filter((item) => !item.is_read).length;

  const visibleNotifications =
    filter === 'unread'
      ? notifications.filter((item) => !item.is_read)
      : notifications;

  async function markAsRead(id: string) {
    if (!supabase) return;

    setBusyId(id);

    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', id);

    if (error) {
      setMessage('Notification अपडेट नहीं हुई: ' + error.message);
    } else {
      setNotifications((previous) =>
        previous.map((item) =>
          item.id === id ? { ...item, is_read: true } : item
        )
      );
    }

    setBusyId(null);
  }

  async function markAllAsRead() {
    if (!supabase || unreadCount === 0) return;

    setBusyId('all');

    const { data: userData } = await supabase.auth.getUser();

    if (!userData.user) {
      setBusyId(null);
      return;
    }

    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', userData.user.id)
      .eq('is_read', false);

    if (error) {
      setMessage('Notifications अपडेट नहीं हुईं: ' + error.message);
    } else {
      setNotifications((previous) =>
        previous.map((item) => ({ ...item, is_read: true }))
      );
      setMessage('सभी Notifications पढ़ी हुई Mark हो गईं।');
    }

    setBusyId(null);
  }

  function formatDate(value: string) {
    return new Date(value).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  return (
    <section
      style={{
        background: '#fff',
        border: '1px solid #e2e8e2',
        borderRadius: 15,
        padding: 18,
        marginTop: 16,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <div>
          <h2 style={{ margin: 0, color: '#174b38' }}>🔔 My Notifications</h2>

          <p style={{ color: '#68766e', marginBottom: 0 }}>
            आपकी जरूरी Updates और Messages
          </p>
        </div>

        <span
          style={{
            background: '#fff0df',
            color: '#a65b20',
            padding: '7px 12px',
            borderRadius: 20,
            fontWeight: 700,
          }}
        >
          {unreadCount} Unread
        </span>
      </div>

      <div
        style={{
          display: 'flex',
          gap: 8,
          flexWrap: 'wrap',
          margin: '18px 0',
        }}
      >
        <button
          type="button"
          onClick={() => setFilter('all')}
          style={filter === 'all' ? styles.button : styles.secondary}
        >
          All
        </button>

        <button
          type="button"
          onClick={() => setFilter('unread')}
          style={filter === 'unread' ? styles.button : styles.secondary}
        >
          Unread ({unreadCount})
        </button>

        <button
          type="button"
          onClick={() => void markAllAsRead()}
          disabled={unreadCount === 0 || busyId === 'all'}
          style={styles.secondary}
        >
          {busyId === 'all' ? 'Updating...' : 'Mark All as Read'}
        </button>

        <button
          type="button"
          onClick={() => void loadNotifications()}
          style={styles.secondary}
        >
          ↻ Refresh
        </button>
      </div>

      {message && (
        <p
          role="status"
          style={{
            padding: 11,
            borderRadius: 8,
            background: '#f5f2e9',
            color: '#675638',
            overflowWrap: 'anywhere',
          }}
        >
          {message}
        </p>
      )}

      {loading ? (
        <p>Notifications लोड हो रही हैं...</p>
      ) : visibleNotifications.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '30px 12px',
            background: '#f8faf7',
            borderRadius: 12,
          }}
        >
          <div style={{ fontSize: 34 }}>🔔</div>
          <strong style={{ color: '#174b38' }}>
            {filter === 'unread'
              ? 'कोई नई Notification नहीं है'
              : 'अभी कोई Notification नहीं है'}
          </strong>
          <p style={{ color: '#758078', marginBottom: 0 }}>
            नई Updates यहाँ दिखाई देंगी।
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {visibleNotifications.map((item) => (
            <article
              key={item.id}
              style={{
                display: 'flex',
                gap: 12,
                alignItems: 'flex-start',
                padding: 14,
                borderRadius: 11,
                border: '1px solid #e6eae5',
                background: item.is_read ? '#fff' : '#f2f8f2',
              }}
            >
              <div style={{ fontSize: 25 }}>
                {notificationIcon(item.type || '')}
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    display: 'flex',
                    gap: 7,
                    flexWrap: 'wrap',
                    alignItems: 'center',
                  }}
                >
                  <strong style={{ color: '#174b38' }}>{item.title}</strong>

                  {!item.is_read && (
                    <span
                      style={{
                        fontSize: 11,
                        color: '#fff',
                        background: '#24734e',
                        padding: '3px 7px',
                        borderRadius: 10,
                      }}
                    >
                      NEW
                    </span>
                  )}
                </div>

                <p
                  style={{
                    color: '#4f5f55',
                    lineHeight: 1.55,
                    margin: '7px 0',
                    whiteSpace: 'pre-wrap',
                    overflowWrap: 'anywhere',
                  }}
                >
                  {item.message}
                </p>

                <small style={{ color: '#89938c' }}>
                  {formatDate(item.created_at)}
                </small>
              </div>

              {!item.is_read && (
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() => void markAsRead(item.id)}
                  style={styles.secondary}
                >
                  {busyId === item.id ? '...' : 'Read'}
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
