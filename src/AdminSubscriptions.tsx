import { useCallback, useEffect, useState } from 'react';
import { supabase } from './lib/supabaseclient';

const statusLabels: Record<string, string> = {
  pending: 'Pending Payment',
  active: 'Active',
  paused: 'Paused',
  expired: 'Expired',
  cancelled: 'Cancelled',
};

export default function AdminSubscriptions() {
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [updating, setUpdating] = useState<string | null>(null);
  const [filter, setFilter] = useState('all');

  const loadSubscriptions = useCallback(async () => {
    if (!supabase) {
      setMessage('Supabase कनेक्शन उपलब्ध नहीं है।');
      setLoading(false);
      return;
    }

    setLoading(true);
    setMessage('');

    try {
      const { data: subs, error: subError } = await supabase
        .from('subscriptions')
        .select('*')
        .order('created_at', { ascending: false });

      if (subError) throw subError;

      const [
        householdsResult,
        childrenResult,
        recipientsResult,
        plansResult,
        addressesResult,
      ] = await Promise.all([
        supabase.from('households').select('*'),
        supabase.from('children').select('*'),
        supabase.from('household_recipients').select('*'),
        supabase.from('plans').select('*'),
        supabase.from('delivery_addresses').select('*'),
      ]);

      const results = [
        householdsResult,
        childrenResult,
        recipientsResult,
        plansResult,
        addressesResult,
      ];

      const failed = results.find((result) => result.error);
      if (failed?.error) throw failed.error;

      const households = householdsResult.data || [];
      const children = childrenResult.data || [];
      const recipients = recipientsResult.data || [];
      const plans = plansResult.data || [];
      const addresses = addressesResult.data || [];

      const result = (subs || []).map((sub: any) => ({
        ...sub,
        household: households.find((h: any) => h.id === sub.household_id),
        child: children.find((c: any) => c.id === sub.child_id),
        recipient: recipients.find((r: any) => r.id === sub.recipient_id),
        plan: plans.find((p: any) => p.id === sub.plan_id),
        address: addresses.find((a: any) => a.id === sub.address_id),
      }));

      setSubscriptions(result);
    } catch (error: any) {
      setMessage('Subscription जानकारी लोड नहीं हुई: ' + error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSubscriptions();
  }, [loadSubscriptions]);

  async function updateStatus(subscription: any, newStatus: string) {
    if (!supabase || updating) return;

    const currentStatus = subscription.status;

    // Pending को केवल Payment Verification से Active किया जाएगा।
    if (currentStatus === 'pending' && newStatus === 'active') {
      setMessage(
        'Pending Subscription को Payment Verify होने पर ही Active किया जा सकता है।'
      );
      return;
    }

    // Expired Subscription को सीधे दोबारा Active नहीं किया जाएगा।
    if (currentStatus === 'expired' && newStatus === 'active') {
      setMessage('Expired Subscription को सीधे Active नहीं किया जा सकता।');
      return;
    }

    const allowedTransitions: Record<string, string[]> = {
      pending: ['cancelled'],
      active: ['paused', 'cancelled'],
      paused: ['cancelled'],
      expired: ['cancelled'],
      cancelled: [],
    };

    if (!(allowedTransitions[currentStatus] || []).includes(newStatus)) {
      setMessage('यह Status Change अनुमति प्राप्त नहीं है।');
      return;
    }

    const confirmed = window.confirm(
      `क्या आप Subscription का Status "${
        statusLabels[currentStatus] || currentStatus
      }" से "${statusLabels[newStatus] || newStatus}" करना चाहते हैं?`
    );

    if (!confirmed) return;

    setUpdating(subscription.id);
    setMessage('');

    try {
      const { error } = await supabase
        .from('subscriptions')
        .update({ status: newStatus })
        .eq('id', subscription.id)
        .eq('status', currentStatus);

      if (error) throw error;

      setMessage('Subscription Status अपडेट हो गया।');
      await loadSubscriptions();
    } catch (error: any) {
      setMessage('Status अपडेट नहीं हुआ: ' + error.message);
    } finally {
      setUpdating(null);
    }
  }

  const visibleSubscriptions =
    filter === 'all'
      ? subscriptions
      : subscriptions.filter((sub) => sub.status === filter);

  const counts = {
    all: subscriptions.length,
    pending: subscriptions.filter((s) => s.status === 'pending').length,
    active: subscriptions.filter((s) => s.status === 'active').length,
    paused: subscriptions.filter((s) => s.status === 'paused').length,
    cancelled: subscriptions.filter((s) => s.status === 'cancelled').length,
  };

  function badgeStyle(status: string): React.CSSProperties {
    const colors: Record<string, { background: string; color: string }> = {
      pending: { background: '#ffedd5', color: '#9a3412' },
      active: { background: '#dcfce7', color: '#166534' },
      paused: { background: '#fef9c3', color: '#854d0e' },
      expired: { background: '#f1f5f9', color: '#475569' },
      cancelled: { background: '#fee2e2', color: '#991b1b' },
    };

    return {
      ...colors[status],
      padding: '5px 10px',
      borderRadius: 20,
      fontSize: 11,
      fontWeight: 700,
    };
  }

  function formatDate(value: string | null) {
    if (!value) return '—';

    const date = new Date(value + 'T00:00:00');

    return Number.isNaN(date.getTime())
      ? value
      : date.toLocaleDateString('en-IN');
  }

  return (
    <section style={styles.container}>
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>📋 Subscription Management</h2>
          <p style={styles.subtitle}>
            सभी ग्राहकों की Subscription और उनकी अवधि का प्रबंधन।
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadSubscriptions()}
          disabled={loading || updating !== null}
          style={styles.refresh}
        >
          {loading ? 'लोड हो रहा है...' : '↻ Refresh'}
        </button>
      </div>

      <div style={styles.filters}>
        {(['all', 'pending', 'active', 'paused', 'cancelled'] as const).map(
          (key) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              style={filter === key ? styles.activeFilter : styles.filter}
            >
              {key === 'all'
                ? `सभी (${counts.all})`
                : `${statusLabels[key]} (${counts[key]})`}
            </button>
          )
        )}
      </div>

      {message && (
        <p role="status" style={styles.message}>
          {message}
        </p>
      )}

      {loading ? (
        <p>Subscriptions लोड हो रही हैं...</p>
      ) : visibleSubscriptions.length === 0 ? (
        <p style={styles.empty}>इस श्रेणी में कोई Subscription नहीं है।</p>
      ) : (
        <div style={styles.list}>
          {visibleSubscriptions.map((sub) => {
            const isBreakfast = sub.service_type === 'breakfast';
            const memberName = isBreakfast
              ? sub.recipient?.full_name
              : sub.child?.child_name;

            const address = sub.address
              ? [
                  sub.address.address,
                  sub.address.landmark,
                  sub.address.city,
                  sub.address.pincode,
                ]
                  .filter(Boolean)
                  .join(', ')
              : '';

            const allowedStatuses: Record<string, string[]> = {
              pending: ['cancelled'],
              active: ['paused', 'cancelled'],
              paused: ['cancelled'],
              expired: ['cancelled'],
              cancelled: [],
            };

            const allowed: string[] = allowedStatuses[sub.status] || [];

            return (
              <article key={sub.id} style={styles.card}>
                <div style={styles.cardHeader}>
                  <div>
                    <h3 style={styles.memberName}>
                      {isBreakfast ? '🍱 ' : '🧒 '}
                      {memberName || 'सदस्य का नाम उपलब्ध नहीं'}
                    </h3>
                    <p style={styles.customerName}>
                      ग्राहक: {sub.household?.household_name || '—'}
                    </p>
                  </div>

                  <span style={badgeStyle(sub.status)}>
                    {statusLabels[sub.status] || sub.status}
                  </span>
                </div>

                <div style={styles.details}>
                  <p>
                    <strong>सेवा:</strong>{' '}
                    {isBreakfast ? 'Morning Breakfast' : 'Kids Tiffin'}
                  </p>
                  <p>
                    <strong>प्लान:</strong> {sub.plan?.plan_name || '—'}
                  </p>
                  <p>
                    <strong>Subscription फीस:</strong> ₹
                    {Number(sub.amount ?? sub.plan?.price ?? 0).toLocaleString(
                      'en-IN'
                    )}
                  </p>
                  <p>
                    <strong>शुरुआत:</strong> {formatDate(sub.start_date)}
                  </p>
                  <p>
                    <strong>समाप्ति:</strong> {formatDate(sub.end_date)}
                  </p>

                  {address && (
                    <p>
                      <strong>डिलीवरी पता:</strong> {address}
                    </p>
                  )}
                </div>

                <details style={styles.ids}>
                  <summary>Subscription और Member IDs</summary>
                  <p>Subscription ID: {sub.id}</p>
                  <p>Household ID: {sub.household_id || '—'}</p>
                  <p>Child ID: {sub.child_id || '—'}</p>
                  <p>Recipient ID: {sub.recipient_id || '—'}</p>
                  <p>Address ID: {sub.address_id || '—'}</p>
                </details>

                {allowed.length > 0 && (
                  <div style={styles.actions}>
                    <label style={styles.label}>
                      अनुमति प्राप्त Status Change:
                    </label>
                    <select
                      defaultValue=""
                      disabled={updating === sub.id || updating !== null}
                      onChange={(event) => {
                        const value = event.target.value;
                        if (value) {
                          void updateStatus(sub, value);
                          event.target.value = '';
                        }
                      }}
                      style={styles.select}
                    >
                      <option value="">Status चुनें</option>
                      {allowed.map((status: string) => (
                        <option key={status} value={status}>
                          {statusLabels[status]}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    marginTop: 20,
    padding: 18,
    borderRadius: 14,
    border: '1px solid #e2e8e2',
    background: '#f8faf7',
    color: '#263b2c',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
  },
  title: {
    margin: '0 0 6px',
    color: '#174b38',
  },
  subtitle: {
    margin: 0,
    color: '#64736b',
    fontSize: 13,
  },
  refresh: {
    padding: '9px 13px',
    border: '1px solid #174b38',
    borderRadius: 8,
    background: '#fff',
    color: '#174b38',
    cursor: 'pointer',
  },
  filters: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 8,
    margin: '18px 0',
  },
  filter: {
    padding: '8px 12px',
    border: '1px solid #d8ddd6',
    borderRadius: 20,
    background: '#fff',
    color: '#43534a',
    cursor: 'pointer',
    fontSize: 12,
  },
  activeFilter: {
    padding: '8px 12px',
    border: '1px solid #174b38',
    borderRadius: 20,
    background: '#174b38',
    color: '#fff',
    cursor: 'pointer',
    fontSize: 12,
  },
  list: {
    display: 'grid',
    gap: 13,
  },
  card: {
    padding: 15,
    border: '1px solid #e2e8e2',
    borderRadius: 11,
    background: '#fff',
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 10,
  },
  memberName: {
    margin: '0 0 5px',
    color: '#174b38',
    fontSize: 17,
  },
  customerName: {
    margin: 0,
    color: '#64736b',
    fontSize: 13,
  },
  details: {
    marginTop: 12,
    paddingTop: 8,
    borderTop: '1px solid #edf0e9',
    fontSize: 13,
    lineHeight: 1.5,
    overflowWrap: 'anywhere',
  },
  ids: {
    marginTop: 10,
    fontSize: 11,
    color: '#64748b',
    overflowWrap: 'anywhere',
  },
  actions: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
    paddingTop: 12,
    borderTop: '1px solid #edf0e9',
  },
  label: {
    fontSize: 12,
    fontWeight: 700,
  },
  select: {
    padding: 9,
    border: '1px solid #cbd5d1',
    borderRadius: 8,
    background: '#fff',
  },
  message: {
    padding: 11,
    background: '#f0f5ed',
    color: '#315b3c',
    borderRadius: 8,
    lineHeight: 1.5,
  },
  empty: {
    padding: 14,
    background: '#fff',
    borderRadius: 8,
    color: '#64736b',
  },
};
