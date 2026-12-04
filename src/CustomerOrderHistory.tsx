import { useCallback, useEffect, useState } from 'react';
import { supabase } from './lib/supabaseclient';

type Props = {
  user: any;
  refreshSignal?: number;
};

const statusLabels: Record<string, string> = {
  pending: 'ऑर्डर पेंडिंग',
  assigned: 'Rider को असाइन हुआ',
  preparing: 'किचन में तैयार हो रहा है',
  ready: 'खाना तैयार है',
  picked_up: 'Rider ने खाना ले लिया',
  out_for_delivery: 'डिलीवरी रास्ते में है',
  delivered: 'डिलीवरी पूरी हो गई',
  failed: 'डिलीवरी नहीं हो पाई',
  cancelled: 'ऑर्डर रद्द',
};

const formatDate = (value: string) => {
  if (!value) return '—';

  const date = new Date(`${value}T00:00:00+05:30`);

  return date.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const formatDateTime = (value: string) => {
  if (!value) return '—';

  return new Date(value).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export default function CustomerOrderHistory({
  user,
  refreshSignal = 0,
}: Props) {
  const [orders, setOrders] = useState<any[]>([]);
  const [children, setChildren] = useState<any[]>([]);
  const [recipients, setRecipients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [filter, setFilter] = useState('all');

  const loadOrders = useCallback(async () => {
    if (!supabase || !user?.id) {
      setMessage('Customer Login या Database Connection उपलब्ध नहीं है।');
      setLoading(false);
      return;
    }

    setLoading(true);
    setMessage('');

    try {
      const { data: household, error: householdError } = await supabase
        .from('households')
        .select('id')
        .eq('parent_user_id', user.id)
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();

      if (householdError) throw householdError;

      if (!household) {
        setOrders([]);
        setChildren([]);
        setRecipients([]);
        setMessage('अभी आपके खाते में कोई ऑर्डर उपलब्ध नहीं है।');
        return;
      }

      const { data: orderData, error: orderError } = await supabase
        .from('delivery_orders')
        .select(
          'id, child_id, recipient_id, order_source, delivery_date, meal_slot, status, created_at'
        )
        .eq('household_id', household.id)
        .order('delivery_date', { ascending: false })
        .order('created_at', { ascending: false });

      if (orderError) throw orderError;

      const rows = orderData || [];

      const childIds = [
        ...new Set(rows.map((order: any) => order.child_id).filter(Boolean)),
      ];

      const recipientIds = [
        ...new Set(
          rows.map((order: any) => order.recipient_id).filter(Boolean)
        ),
      ];

      let childData: any[] = [];
      let recipientData: any[] = [];

      if (childIds.length > 0) {
        const { data, error } = await supabase
          .from('children')
          .select('id, child_name')
          .in('id', childIds);

        if (error) throw error;
        childData = data || [];
      }

      if (recipientIds.length > 0) {
        const { data, error } = await supabase
          .from('household_recipients')
          .select('id, full_name, relationship')
          .in('id', recipientIds);

        if (error) throw error;
        recipientData = data || [];
      }

      setChildren(childData);
      setRecipients(recipientData);
      setOrders(rows);

      if (rows.length === 0) {
        setMessage('अभी आपके लिए कोई डिलीवरी ऑर्डर नहीं बना है।');
      }
    } catch (error: any) {
      setMessage('ऑर्डर लोड नहीं हो पाए: ' + error.message);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders, refreshSignal]);

  const visibleOrders =
    filter === 'all'
      ? orders
      : filter === 'active'
      ? orders.filter((order) =>
          [
            'pending',
            'assigned',
            'preparing',
            'ready',
            'picked_up',
            'out_for_delivery',
          ].includes(String(order.status || '').toLowerCase())
        )
      : orders.filter(
          (order) => String(order.status || '').toLowerCase() === filter
        );

  function statusColor(status: string) {
    if (status === 'delivered') {
      return { background: '#dcfce7', color: '#166534' };
    }

    if (status === 'failed' || status === 'cancelled') {
      return { background: '#fee2e2', color: '#991b1b' };
    }

    if (status === 'out_for_delivery' || status === 'picked_up') {
      return { background: '#dbeafe', color: '#1e40af' };
    }

    return { background: '#fef3c7', color: '#92400e' };
  }

  const deliveredCount = orders.filter(
    (order) => order.status === 'delivered'
  ).length;

  const activeCount = orders.filter((order) =>
    [
      'pending',
      'assigned',
      'preparing',
      'ready',
      'picked_up',
      'out_for_delivery',
    ].includes(String(order.status || '').toLowerCase())
  ).length;

  return (
    <section style={styles.container}>
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>📦 मेरे ऑर्डर</h2>
          <p style={styles.subtitle}>
            Kids Tiffin और Morning Breakfast की पूरी Delivery History।
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOrders()}
          disabled={loading}
          style={styles.refreshButton}
        >
          {loading ? 'लोड...' : '↻ Refresh'}
        </button>
      </div>

      {!loading && orders.length > 0 && (
        <>
          <div style={styles.summary}>
            <div style={styles.summaryCard}>
              <strong>{orders.length}</strong>
              <span>कुल ऑर्डर</span>
            </div>
            <div style={styles.summaryCard}>
              <strong>{activeCount}</strong>
              <span>Active</span>
            </div>
            <div style={styles.summaryCard}>
              <strong>{deliveredCount}</strong>
              <span>Delivered</span>
            </div>
          </div>

          <div style={styles.filters}>
            {[
              { id: 'all', label: `सभी (${orders.length})` },
              { id: 'active', label: `Active (${activeCount})` },
              { id: 'delivered', label: `Delivered (${deliveredCount})` },
              {
                id: 'cancelled',
                label: `Cancelled (${
                  orders.filter((o) => o.status === 'cancelled').length
                })`,
              },
              {
                id: 'failed',
                label: `Failed (${
                  orders.filter((o) => o.status === 'failed').length
                })`,
              },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                style={filter === item.id ? styles.activeFilter : styles.filter}
              >
                {item.label}
              </button>
            ))}
          </div>
        </>
      )}

      {loading && <p style={styles.muted}>ऑर्डर लोड हो रहे हैं...</p>}

      {!loading && message && <p style={styles.message}>{message}</p>}

      {!loading && !message && visibleOrders.length === 0 && (
        <p style={styles.message}>इस Filter में कोई ऑर्डर नहीं है।</p>
      )}

      {!loading && visibleOrders.length > 0 && (
        <div style={styles.orderList}>
          {visibleOrders.map((order) => {
            const child = children.find((item) => item.id === order.child_id);

            const recipient = recipients.find(
              (item) => item.id === order.recipient_id
            );

            const status = String(order.status || '').toLowerCase();

            const isBreakfast =
              order.order_source === 'adult_subscription' ||
              Boolean(order.recipient_id) ||
              order.meal_slot === 'breakfast';

            return (
              <article key={order.id} style={styles.orderCard}>
                <div style={styles.orderTop}>
                  <div>
                    <span
                      style={isBreakfast ? styles.breakfastTag : styles.kidsTag}
                    >
                      {isBreakfast ? '☀️ Morning Breakfast' : '🎒 Kids Tiffin'}
                    </span>

                    <h3 style={styles.personName}>
                      {isBreakfast
                        ? recipient?.full_name || 'Breakfast Member'
                        : child?.child_name || 'बच्चे का नाम उपलब्ध नहीं'}
                    </h3>

                    {isBreakfast && recipient?.relationship && (
                      <p style={styles.relationship}>
                        {recipient.relationship}
                      </p>
                    )}

                    <p style={styles.orderDate}>
                      📅 Delivery Date: {formatDate(order.delivery_date)}
                    </p>
                  </div>

                  <span
                    style={{
                      ...styles.status,
                      ...statusColor(status),
                    }}
                  >
                    {statusLabels[status] || status || 'अपडेट उपलब्ध नहीं'}
                  </span>
                </div>

                <div style={styles.details}>
                  <div>
                    <span style={styles.detailLabel}>Meal</span>
                    <strong>{order.meal_slot || '—'}</strong>
                  </div>

                  <div>
                    <span style={styles.detailLabel}>Order Created</span>
                    <strong>{formatDateTime(order.created_at)}</strong>
                  </div>
                </div>

                <p style={styles.orderId}>Order ID: {order.id}</p>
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
    marginTop: 25,
    padding: 18,
    background: '#fffaf2',
    border: '1px solid #eadfce',
    borderRadius: 14,
    color: '#263d32',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
  },
  title: { margin: 0, color: '#174b38' },
  subtitle: { color: '#64736b', marginBottom: 8, fontSize: 13 },
  refreshButton: {
    padding: '9px 13px',
    border: '1px solid #174b38',
    borderRadius: 8,
    background: '#fff',
    color: '#174b38',
    cursor: 'pointer',
  },
  summary: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(100px, 1fr))',
    gap: 9,
    margin: '16px 0',
  },
  summaryCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    padding: 12,
    borderRadius: 9,
    background: '#f1f5ed',
    color: '#174b38',
  },
  filters: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 8,
    margin: '12px 0 18px',
  },
  filter: {
    padding: '8px 13px',
    border: '1px solid #d8d8d8',
    borderRadius: 20,
    background: '#fff',
    color: '#43534a',
    cursor: 'pointer',
  },
  activeFilter: {
    padding: '8px 13px',
    border: '1px solid #174b38',
    borderRadius: 20,
    background: '#174b38',
    color: '#fff',
    cursor: 'pointer',
  },
  orderList: { display: 'grid', gap: 12, marginTop: 14 },
  orderCard: {
    padding: 15,
    border: '1px solid #eadfce',
    borderRadius: 12,
    background: '#fff',
  },
  orderTop: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 10,
  },
  personName: { margin: '10px 0 5px', color: '#174b38' },
  kidsTag: {
    display: 'inline-block',
    padding: '5px 9px',
    borderRadius: 20,
    background: '#e8f0df',
    color: '#28583d',
    fontSize: 11,
    fontWeight: 700,
  },
  breakfastTag: {
    display: 'inline-block',
    padding: '5px 9px',
    borderRadius: 20,
    background: '#fff0d5',
    color: '#8a5714',
    fontSize: 11,
    fontWeight: 700,
  },
  relationship: { margin: '0 0 5px', color: '#64736b', fontSize: 12 },
  orderDate: { margin: '7px 0', color: '#64736b', fontSize: 13 },
  status: {
    display: 'inline-block',
    padding: '6px 10px',
    borderRadius: 20,
    fontSize: 11,
    fontWeight: 700,
  },
  details: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 35,
    marginTop: 15,
    paddingTop: 12,
    borderTop: '1px solid #eee',
  },
  detailLabel: {
    display: 'block',
    color: '#7a867f',
    fontSize: 12,
    marginBottom: 4,
  },
  orderId: {
    margin: '12px 0 0',
    paddingTop: 9,
    borderTop: '1px solid #f0eee8',
    color: '#929a94',
    fontSize: 10,
    overflowWrap: 'anywhere',
  },
  muted: { color: '#64736b' },
  message: { color: '#53645a', lineHeight: 1.6 },
};
