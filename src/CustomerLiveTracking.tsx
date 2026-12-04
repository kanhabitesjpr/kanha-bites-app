import { useCallback, useEffect, useState } from 'react';
import { supabase } from './lib/supabaseclient';

type TrackingOrder = {
  id: string;
  delivery_date: string;
  meal_slot: string | null;
  order_source: string | null;
  status: string;
};
const ACTIVE_STATUSES = ['assigned', 'picked_up', 'out_for_delivery'];
const STATUS_LABELS: Record<string, string> = {
  assigned: 'Rider को ऑर्डर दे दिया गया है',
  picked_up: 'Rider ने पैकेट पिकअप कर लिया है',
  out_for_delivery: 'आपका पैकेट डिलीवरी के लिए निकल चुका है',
};
function getIndiaDate() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}
export default function CustomerLiveTracking({ user }: { user: any }) {
  const [orders, setOrders] = useState<TrackingOrder[]>([]);
  const [message, setMessage] = useState('डिलीवरी की जानकारी लोड हो रही है...');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(
    async (manual = false) => {
      if (!supabase || !user?.id) {
        setMessage('Customer Login या Database Connection उपलब्ध नहीं है।');
        setLoading(false);
        return;
      }
      if (manual) setRefreshing(true);
      try {
        const { data: households, error: hErr } = await supabase
          .from('households')
          .select('id')
          .eq('parent_user_id', user.id);
        if (hErr) throw hErr;
        const ids = (households || []).map((x: any) => x.id);
        if (!ids.length) {
          setOrders([]);
          setMessage('अभी कोई डिलीवरी उपलब्ध नहीं है।');
          return;
        }
        const { data, error } = await supabase
          .from('delivery_orders')
          .select('id, delivery_date, meal_slot, order_source, status')
          .in('household_id', ids)
          .eq('delivery_date', getIndiaDate())
          .in('status', ACTIVE_STATUSES)
          .order('created_at', { ascending: false });
        if (error) throw error;
        setOrders((data || []) as TrackingOrder[]);
        setMessage(
          (data || []).length
            ? ''
            : 'आज अभी कोई Active Delivery उपलब्ध नहीं है।'
        );
      } catch (e: any) {
        setOrders([]);
        setMessage(
          'डिलीवरी की जानकारी लोड नहीं हो पाई: ' +
            (e?.message || 'कृपया दोबारा प्रयास करें।')
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user?.id]
  );
  useEffect(() => {
    void load();
    const t = window.setInterval(() => void load(), 20000);
    return () => window.clearInterval(t);
  }, [load]);
  return (
    <section
      style={{
        margin: '12px 0',
        padding: 16,
        borderRadius: 14,
        background: '#fff',
        border: '1px solid #e7e2d5',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <div>
          <h3 style={{ margin: 0, color: '#244d35' }}>📦 आज की डिलीवरी</h3>
          <p style={{ margin: '5px 0 0', color: '#647067', fontSize: 13 }}>
            यहाँ केवल डिलीवरी स्टेटस और OTP सूचना दिखाई जाएगी।
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load(true)}
          disabled={refreshing}
          style={{
            padding: '8px 12px',
            borderRadius: 8,
            border: '1px solid #d8dfd7',
            background: '#f7f5ed',
            color: '#244d35',
            fontWeight: 700,
          }}
        >
          {refreshing ? 'लोड...' : '↻ Refresh'}
        </button>
      </div>
      {loading ? <p>{message}</p> : null}
      {!loading && message ? (
        <p style={{ marginBottom: 0, color: '#647067' }}>{message}</p>
      ) : null}
      {orders.map((o) => (
        <article
          key={o.id}
          style={{
            marginTop: 12,
            padding: 12,
            borderRadius: 10,
            background: '#f7f5ed',
          }}
        >
          <strong>
            {o.order_source === 'adult_subscription'
              ? 'Morning Breakfast'
              : 'Kids Tiffin'}
          </strong>{' '}
          · {o.meal_slot || 'Meal'}
          <div style={{ marginTop: 5, fontSize: 13 }}>
            Order #{o.id.slice(0, 8)} · {o.delivery_date}
          </div>
          <div style={{ marginTop: 7, color: '#244d35', fontWeight: 700 }}>
            {STATUS_LABELS[o.status] || o.status}
          </div>
        </article>
      ))}
    </section>
  );
}
