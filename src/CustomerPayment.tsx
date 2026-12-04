import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { supabase } from './lib/supabaseclient';

type Props = {
  user: any;
  refreshSignal?: number;
};

export default function CustomerPayment({ user, refreshSignal = 0 }: Props) {
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [subscriptionId, setSubscriptionId] = useState('');
  const [amount, setAmount] = useState('');
  const [utr, setUtr] = useState('');
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const loadSubscriptions = useCallback(async () => {
    if (!supabase) {
      setMessage('Database connection नहीं मिला।');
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
        setSubscriptions([]);
        setMessage('पहले Subscription Request भेजें।');
        return;
      }

      const { data, error } = await supabase
        .from('subscriptions')
        .select('id, plan_id, status, amount')
        .eq('household_id', household.id)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

      if (error) throw error;

      const planIds = [
        ...new Set((data || []).map((item) => item.plan_id).filter(Boolean)),
      ];

      const planMap: Record<string, any> = {};

      if (planIds.length > 0) {
        const { data: plans, error: planError } = await supabase
          .from('plans')
          .select('id, plan_name, price')
          .in('id', planIds);

        if (planError) throw planError;

        (plans || []).forEach((plan) => {
          planMap[plan.id] = plan;
        });
      }

      const available = (data || []).map((item) => ({
        ...item,
        plan: planMap[item.plan_id],
      }));

      setSubscriptions(available);

      setSubscriptionId((current) =>
        available.some((item) => item.id === current) ? current : ''
      );

      if (available.length === 0) {
        setMessage(
          'अभी कोई Pending Subscription भुगतान के लिए उपलब्ध नहीं है।'
        );
      }
    } catch (error: any) {
      setMessage('जानकारी लोड नहीं हुई: ' + error.message);
    } finally {
      setLoading(false);
    }
  }, [user.id]);

  useEffect(() => {
    void loadSubscriptions();
  }, [loadSubscriptions, refreshSignal]);

  const selectedSubscription = subscriptions.find(
    (item) => item.id === subscriptionId
  );

  function handleSubscriptionChange(id: string) {
    setSubscriptionId(id);

    const selected = subscriptions.find((item) => item.id === id);
    setAmount(
      selected?.amount !== null && selected?.amount !== undefined
        ? String(selected.amount)
        : selected?.plan?.price
        ? String(selected.plan.price)
        : ''
    );
  }

  async function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!supabase) {
      setMessage('Database connection नहीं मिला।');
      return;
    }

    const selected = subscriptions.find((item) => item.id === subscriptionId);

    if (!selected) {
      setMessage('अपनी Pending Subscription चुनें।');
      return;
    }

    const paidAmount = Number(amount);
    const dueAmount = Number(selected.amount ?? selected.plan?.price ?? 0);

    if (!Number.isFinite(dueAmount) || dueAmount <= 0) {
      setMessage(
        'इस Subscription की निर्धारित फीस उपलब्ध नहीं है। Admin से संपर्क करें।'
      );
      return;
    }

    if (!Number.isFinite(paidAmount) || paidAmount <= 0) {
      setMessage('कृपया सही भुगतान राशि दर्ज करें।');
      return;
    }

    if (Math.abs(paidAmount - dueAmount) > 0.009) {
      setMessage(
        `पूरी फीस जमा करना जरूरी है। इस Subscription की फीस ₹${dueAmount.toLocaleString(
          'en-IN'
        )} है।`
      );
      return;
    }

    const cleanUtr = utr.trim();

    if (cleanUtr.length < 6) {
      setMessage('कृपया सही UTR / Transaction नंबर दर्ज करें।');
      return;
    }

    if (!screenshot) {
      setMessage('पेमेंट का स्क्रीनशॉट चुनना जरूरी है।');
      return;
    }

    if (!screenshot.type.startsWith('image/')) {
      setMessage('कृपया केवल Image Screenshot अपलोड करें।');
      return;
    }

    if (screenshot.size > 5 * 1024 * 1024) {
      setMessage('स्क्रीनशॉट का आकार 5 MB से कम होना चाहिए।');
      return;
    }

    setSaving(true);
    setMessage('');

    let uploadedPath = '';

    try {
      const { data: duplicate, error: duplicateError } = await supabase
        .from('payment_submissions')
        .select('id')
        .eq('utr_number', cleanUtr)
        .limit(1)
        .maybeSingle();

      if (duplicateError) throw duplicateError;

      if (duplicate) {
        throw new Error('यह UTR नंबर पहले जमा किया जा चुका है।');
      }

      const fileExt = screenshot.name.split('.').pop()?.toLowerCase() || 'jpg';
      const safeExt = /^[a-z0-9]+$/.test(fileExt) ? fileExt : 'jpg';
      const filePath =
        user.id +
        '/' +
        Date.now() +
        '-' +
        Math.random().toString(36).slice(2, 8) +
        '.' +
        safeExt;

      const { error: uploadError } = await supabase.storage
        .from('payment-screenshots')
        .upload(filePath, screenshot, {
          upsert: false,
          contentType: screenshot.type,
        });

      if (uploadError) throw uploadError;

      uploadedPath = filePath;

      const { error: paymentError } = await supabase
        .from('payment_submissions')
        .insert({
          subscription_id: subscriptionId,
          amount: paidAmount,
          utr_number: cleanUtr,
          screenshot_path: filePath,
          status: 'pending',
        });

      if (paymentError) throw paymentError;

      setMessage(
        'पेमेंट की जानकारी सफलतापूर्वक Admin को भेज दी गई है। भुगतान सत्यापित होने के बाद Subscription Active होगी।'
      );

      setUtr('');
      setAmount('');
      setScreenshot(null);
      setSubscriptionId('');

      await loadSubscriptions();
    } catch (error: any) {
      if (uploadedPath) {
        await supabase.storage
          .from('payment-screenshots')
          .remove([uploadedPath]);
      }

      setMessage('पेमेंट जमा नहीं हुआ: ' + error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section style={containerStyle}>
      <h2 style={{ color: '#174b38', marginTop: 0 }}>💳 पेमेंट जमा करें</h2>

      <p style={{ color: '#53645a', lineHeight: 1.6 }}>
        UPI से भुगतान करने के बाद सही राशि, UTR नंबर और भुगतान का स्क्रीनशॉट जमा
        करें।
      </p>

      {loading ? (
        <p>जानकारी लोड हो रही है...</p>
      ) : (
        <form onSubmit={submitPayment}>
          <label style={labelStyle}>अपनी Subscription चुनें *</label>
          <select
            required
            value={subscriptionId}
            onChange={(event) => handleSubscriptionChange(event.target.value)}
            style={inputStyle}
          >
            <option value="">Subscription चुनें</option>
            {subscriptions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.plan?.plan_name || 'Lunch Plan'} - ₹
                {item.amount ?? item.plan?.price ?? ''}
              </option>
            ))}
          </select>

          {selectedSubscription && (
            <div style={infoStyle}>
              <strong>Subscription की निर्धारित फीस:</strong>
              <div>
                ₹
                {selectedSubscription.amount ??
                  selectedSubscription.plan?.price ??
                  '—'}
              </div>
            </div>
          )}

          <label style={labelStyle}>आपने कितनी राशि जमा की? *</label>
          <input
            required
            type="number"
            min="1"
            step="0.01"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="जैसे 1999"
            style={inputStyle}
          />

          <label style={labelStyle}>UTR / Transaction नंबर *</label>
          <input
            required
            value={utr}
            onChange={(event) => setUtr(event.target.value)}
            placeholder="पेमेंट का UTR नंबर"
            style={inputStyle}
          />

          <label style={labelStyle}>पेमेंट का स्क्रीनशॉट *</label>
          <input
            required
            type="file"
            accept="image/*"
            onChange={(event) => setScreenshot(event.target.files?.[0] || null)}
            style={inputStyle}
          />

          <p style={{ color: '#64736b', fontSize: 12 }}>
            अधिकतम स्क्रीनशॉट आकार: 5 MB
          </p>

          <button
            type="submit"
            disabled={saving || subscriptions.length === 0}
            style={{
              ...buttonStyle,
              opacity: saving || subscriptions.length === 0 ? 0.65 : 1,
            }}
          >
            {saving ? 'जमा हो रहा है...' : 'पेमेंट की जानकारी जमा करें'}
          </button>
        </form>
      )}

      {message && (
        <p
          role="status"
          style={{
            marginTop: 15,
            lineHeight: 1.6,
            color:
              message.includes('नहीं') || message.includes('Error')
                ? '#b42318'
                : '#21633c',
          }}
        >
          {message}
        </p>
      )}
    </section>
  );
}

const containerStyle: React.CSSProperties = {
  maxWidth: 650,
  margin: '20px auto',
  padding: 20,
  background: '#fff7ed',
  border: '1px solid #f1dfca',
  borderRadius: 14,
  color: '#24352e',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontWeight: 650,
  marginTop: 12,
  color: '#263d32',
};

const infoStyle: React.CSSProperties = {
  background: '#fff',
  border: '1px solid #eadfce',
  borderRadius: 9,
  padding: 12,
  margin: '10px 0',
  lineHeight: 1.7,
};

const inputStyle: React.CSSProperties = {
  display: 'block',
  width: '100%',
  boxSizing: 'border-box',
  padding: 12,
  margin: '7px 0 16px',
  border: '1px solid #ccc',
  borderRadius: 8,
  fontSize: 16,
  background: '#fff',
};

const buttonStyle: React.CSSProperties = {
  padding: 13,
  width: '100%',
  background: '#166534',
  color: 'white',
  border: 0,
  borderRadius: 8,
  fontSize: 16,
  fontWeight: 700,
  cursor: 'pointer',
};
