import React, { useEffect, useState } from 'react';
import { supabase } from './lib/supabaseclient';

type PromoCode = {
  id: string;
  household_id: string;
  code: string;
  status: string;
  discount_type: 'fixed' | 'percent';
  discount_value: number;
  valid_from: string | null;
  valid_until: string | null;
  applicable_plan_id: string | null;
  min_order_amount: number;
  max_uses: number;
  max_discount: number | null;
};

export default function AdminPromoCodes() {
  const [codes, setCodes] = useState<PromoCode[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [householdId, setHouseholdId] = useState('');
  const [code, setCode] = useState('KANHA100');
  const [discountType, setDiscountType] = useState<'fixed' | 'percent'>(
    'fixed'
  );
  const [discountValue, setDiscountValue] = useState('100');
  const [minimum, setMinimum] = useState('0');
  const [maxUses, setMaxUses] = useState('1');
  const [maxDiscount, setMaxDiscount] = useState('');
  const [expiry, setExpiry] = useState('');
  const [planId, setPlanId] = useState('');

  const loadCodes = async () => {
    setLoading(true);
    setError('');

    const { data, error } = await supabase!
      .from('customer_promo_codes')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      setError(error.message);
    } else {
      setCodes((data || []) as PromoCode[]);
    }

    setLoading(false);
  };

  useEffect(() => {
    loadCodes();
  }, []);

  const createCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const normalizedCode = code.trim().toUpperCase();
    const value = Number(discountValue);
    const minAmount = Number(minimum);
    const uses = Number(maxUses);

    if (!householdId.trim() || !normalizedCode) {
      setError('Household ID और Promo Code जरूरी हैं।');
      return;
    }

    if (!Number.isFinite(value) || value <= 0) {
      setError('Discount Value सही भरें।');
      return;
    }

    if (!Number.isFinite(minAmount) || minAmount < 0) {
      setError('Minimum Order Amount सही भरें।');
      return;
    }

    if (!Number.isInteger(uses) || uses < 1) {
      setError('Maximum Uses कम से कम 1 होना चाहिए।');
      return;
    }

    if (discountType === 'percent' && value > 100) {
      setError('Percentage Discount 100 से अधिक नहीं हो सकता।');
      return;
    }

    setSaving(true);

    const payload = {
      household_id: householdId.trim(),
      code: normalizedCode,
      status: 'active',
      discount_type: discountType,
      discount_value: value,
      min_order_amount: minAmount,
      max_uses: uses,
      max_discount: maxDiscount.trim() ? Number(maxDiscount) : null,
      valid_until: expiry || null,
      applicable_plan_id: planId.trim() || null,
    };

    const { error } = await supabase!
      .from('customer_promo_codes')
      .insert(payload);

    setSaving(false);

    if (error) {
      setError(error.message);
      return;
    }

    setSuccess('Promo Code सफलतापूर्वक बनाया गया!');
    setHouseholdId('');
    setCode('');
    setDiscountValue('100');
    setMinimum('0');
    setMaxUses('1');
    setMaxDiscount('');
    setExpiry('');
    setPlanId('');

    await loadCodes();
  };

  const toggleStatus = async (item: PromoCode) => {
    setError('');
    setSuccess('');

    const nextStatus = item.status === 'active' ? 'inactive' : 'active';

    const { error } = await supabase!
      .from('customer_promo_codes')
      .update({ status: nextStatus })
      .eq('id', item.id);

    if (error) {
      setError(error.message);
      return;
    }

    setSuccess(`Promo Code ${nextStatus} कर दिया गया।`);
    await loadCodes();
  };

  const styles: Record<string, React.CSSProperties> = {
    card: {
      background: '#fff',
      border: '1px solid #e5e7eb',
      borderRadius: 12,
      padding: 16,
      marginBottom: 16,
    },
    input: {
      width: '100%',
      padding: 11,
      border: '1px solid #d1d5db',
      borderRadius: 7,
      marginTop: 6,
      marginBottom: 12,
      boxSizing: 'border-box',
    },
    button: {
      padding: '11px 16px',
      background: '#166534',
      color: '#fff',
      border: 0,
      borderRadius: 7,
      cursor: 'pointer',
    },
    muted: { color: '#64748b', fontSize: 13 },
  };

  return (
    <section style={{ color: '#1f2937' }}>
      <div style={styles.card}>
        <h2>Promo Code Management</h2>
        <p style={styles.muted}>Customer-specific KANHA BITES Promo Codes</p>

        <h3>Create New Promo Code</h3>

        <form onSubmit={createCode}>
          <label>Household ID *</label>
          <input
            style={styles.input}
            value={householdId}
            onChange={(e) => setHouseholdId(e.target.value)}
            placeholder="Customer Household UUID"
            required
          />

          <label>Promo Code *</label>
          <input
            style={styles.input}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="KANHA100"
            required
          />

          <label>Discount Type</label>
          <select
            style={styles.input}
            value={discountType}
            onChange={(e) =>
              setDiscountType(e.target.value as 'fixed' | 'percent')
            }
          >
            <option value="fixed">Flat ₹</option>
            <option value="percent">Percentage %</option>
          </select>

          <label>Discount Value</label>
          <input
            style={styles.input}
            type="number"
            min="0.01"
            step="0.01"
            value={discountValue}
            onChange={(e) => setDiscountValue(e.target.value)}
            required
          />

          <label>Minimum Order Amount (₹)</label>
          <input
            style={styles.input}
            type="number"
            min="0"
            value={minimum}
            onChange={(e) => setMinimum(e.target.value)}
          />

          <label>Maximum Uses</label>
          <input
            style={styles.input}
            type="number"
            min="1"
            step="1"
            value={maxUses}
            onChange={(e) => setMaxUses(e.target.value)}
          />

          <label>Maximum Discount (₹)</label>
          <input
            style={styles.input}
            type="number"
            min="0"
            value={maxDiscount}
            onChange={(e) => setMaxDiscount(e.target.value)}
            placeholder="Optional"
          />

          <label>Expiry Date</label>
          <input
            style={styles.input}
            type="date"
            value={expiry}
            onChange={(e) => setExpiry(e.target.value)}
          />

          <label>Applicable Plan ID</label>
          <input
            style={styles.input}
            value={planId}
            onChange={(e) => setPlanId(e.target.value)}
            placeholder="Optional UUID"
          />

          <button type="submit" style={styles.button} disabled={saving}>
            {saving ? 'Creating...' : 'Create Promo Code'}
          </button>
        </form>
      </div>

      {error && (
        <div style={{ ...styles.card, color: '#b91c1c' }}>
          <strong>Error:</strong> {error}
        </div>
      )}

      {success && (
        <div style={{ ...styles.card, color: '#166534' }}>{success}</div>
      )}

      <div style={styles.card}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <h3>Existing Promo Codes ({codes.length})</h3>
          <button
            type="button"
            style={styles.button}
            onClick={loadCodes}
            disabled={loading}
          >
            {loading ? 'Loading...' : 'Refresh'}
          </button>
        </div>

        {codes.length === 0 ? (
          <p style={styles.muted}>अभी कोई Promo Code उपलब्ध नहीं है।</p>
        ) : (
          codes.map((item) => (
            <div
              key={item.id}
              style={{
                borderTop: '1px solid #e5e7eb',
                padding: '14px 0',
              }}
            >
              <strong>{item.code}</strong>
              <p style={styles.muted}>Household: {item.household_id}</p>
              <p>
                Discount:{' '}
                {item.discount_type === 'fixed'
                  ? `₹${item.discount_value}`
                  : `${item.discount_value}%`}
              </p>
              <p style={styles.muted}>
                Status: {item.status} · Maximum Uses: {item.max_uses}
              </p>
              <button
                type="button"
                style={styles.button}
                onClick={() => toggleStatus(item)}
              >
                {item.status === 'active' ? 'बंद करें' : 'चालू करें'}
              </button>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
