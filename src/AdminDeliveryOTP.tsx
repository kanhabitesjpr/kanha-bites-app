import { useEffect, useState } from 'react';
import { supabase } from './lib/supabaseclient';

export default function AdminDeliveryOTP() {
  const [orders, setOrders] = useState<any[]>([]);
  const [selectedOrder, setSelectedOrder] = useState('');
  const [otp, setOtp] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  async function loadOrders() {
    if (!supabase) return;

    setLoading(true);
    const { data, error } = await supabase
      .from('delivery_orders')
      .select('id, delivery_date, meal_slot, status')
      .in('status', ['ready', 'assigned', 'picked_up', 'out_for_delivery'])
      .order('delivery_date', { ascending: false });

    if (error) {
      setMessage('ऑर्डर लोड नहीं हुए: ' + error.message);
    } else {
      setOrders(data || []);
      setMessage(
        data?.length
          ? `${data.length} Delivery Order मिले।`
          : 'अभी OTP के लिए कोई योग्य Delivery Order नहीं मिला।'
      );
    }

    setLoading(false);
  }

  useEffect(() => {
    void loadOrders();
  }, []);

  async function generateOTP() {
    if (!supabase || !selectedOrder) {
      setMessage('पहले ऑर्डर चुनें।');
      return;
    }

    setLoading(true);
    setMessage('');
    setOtp('');

    const { data, error } = await supabase.rpc('admin_generate_delivery_otp', {
      p_order_id: selectedOrder,
    });

    if (error) {
      setMessage('OTP नहीं बना: ' + error.message);
    } else {
      setOtp(String(data));
      setMessage('OTP सफलतापूर्वक बन गया।');
    }

    setLoading(false);
  }

  return (
    <div style={containerStyle}>
      <h2>🔐 Delivery OTP Management</h2>

      <button onClick={loadOrders} disabled={loading} style={refreshStyle}>
        Refresh Orders
      </button>

      <label>डिलीवरी ऑर्डर चुनें</label>

      <select
        value={selectedOrder}
        onChange={(e) => {
          setSelectedOrder(e.target.value);
          setOtp('');
          setMessage('');
        }}
        style={inputStyle}
      >
        <option value="">ऑर्डर चुनें</option>

        {orders.map((order) => (
          <option key={order.id} value={order.id}>
            {order.id.slice(0, 8)} | {order.delivery_date} | {order.meal_slot} |{' '}
            {order.status}
          </option>
        ))}
      </select>

      {selectedOrder && (
        <div
          style={{
            margin: '0 0 14px',
            padding: 12,
            borderRadius: 10,
            background: '#fff',
            border: '1px solid #d8dfd7',
          }}
        >
          <strong>चुना हुआ ऑर्डर</strong>
          {(() => {
            const selected = orders.find((order) => order.id === selectedOrder);
            return selected ? (
              <p style={{ margin: '6px 0 0' }}>
                Order #{selected.id.slice(0, 8)} · {selected.delivery_date} ·{' '}
                {selected.meal_slot || 'Meal'} · {selected.status}
              </p>
            ) : (
              <p style={{ margin: '6px 0 0' }}>
                ऑर्डर की जानकारी लोड हो रही है...
              </p>
            );
          })()}
        </div>
      )}

      <button
        onClick={generateOTP}
        disabled={loading || !selectedOrder}
        style={buttonStyle}
      >
        {loading ? 'OTP बन रहा है...' : 'Generate 6 Digit OTP'}
      </button>

      {otp && (
        <div style={otpStyle}>
          <h3>Delivery OTP</h3>
          <h1>{otp}</h1>
          <p>यह OTP 15 मिनट तक मान्य है।</p>
          <p>इसे संबंधित ग्राहक तक सुरक्षित रूप से पहुँचाएँ।</p>
        </div>
      )}

      {message && (
        <p role="status" aria-live="polite">
          {message}
        </p>
      )}
    </div>
  );
}

const containerStyle: React.CSSProperties = {
  maxWidth: 750,
  margin: '20px auto',
  padding: 20,
  background: '#f5f3ff',
  borderRadius: 14,
};

const inputStyle: React.CSSProperties = {
  display: 'block',
  width: '100%',
  padding: 12,
  margin: '10px 0 16px',
  borderRadius: 8,
  border: '1px solid #ccc',
};

const buttonStyle: React.CSSProperties = {
  padding: 12,
  width: '100%',
  background: '#6d28d9',
  color: 'white',
  border: 0,
  borderRadius: 8,
  cursor: 'pointer',
};

const refreshStyle: React.CSSProperties = {
  padding: 10,
  marginBottom: 15,
  borderRadius: 8,
  border: '1px solid #ccc',
  cursor: 'pointer',
};

const otpStyle: React.CSSProperties = {
  marginTop: 20,
  padding: 20,
  textAlign: 'center',
  background: 'white',
  borderRadius: 12,
  border: '2px solid #8b5cf6',
};
