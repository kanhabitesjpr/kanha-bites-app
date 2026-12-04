import { useCallback, useEffect, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { supabase } from './lib/supabaseclient';

type Props = {
  user: { id: string };
};

type DeliveryAddress = {
  id: string;
  address: string;
  landmark: string | null;
  city: string;
  pincode: string;
  is_primary: boolean;
  verification_status?: string | null;
};

const emptyForm = {
  address: '',
  landmark: '',
  city: 'Jaipur',
  pincode: '',
};

export default function CustomerAddress({ user }: Props) {
  const [addresses, setAddresses] = useState<DeliveryAddress[]>([]);
  const [householdId, setHouseholdId] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [changingPrimary, setChangingPrimary] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadAddresses = useCallback(async () => {
    if (!supabase || !user?.id) {
      setError('Database connection नहीं मिला।');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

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
        setHouseholdId('');
        setAddresses([]);
        setMessage(
          'पहले Customer Details में Family और बच्चे की जानकारी सेव करें।'
        );
        return;
      }

      setHouseholdId(household.id);

      const { data, error: addressError } = await supabase
        .from('delivery_addresses')
        .select(
          'id, address, landmark, city, pincode, is_primary, verification_status'
        )
        .eq('household_id', household.id)
        .order('is_primary', { ascending: false });

      if (addressError) throw addressError;

      setAddresses((data || []) as DeliveryAddress[]);
      setMessage('');
    } catch (err) {
      setError(
        'पते लोड नहीं हुए: ' +
          (err instanceof Error ? err.message : 'अज्ञात समस्या')
      );
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadAddresses();
  }, [loadAddresses]);

  function updateField(field: keyof typeof emptyForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function startNewAddress() {
    setEditingId(null);
    setForm(emptyForm);
    setMessage('');
    setError('');
    setShowForm(true);
  }

  function startEditAddress(item: DeliveryAddress) {
    setEditingId(item.id);
    setForm({
      address: item.address || '',
      landmark: item.landmark || '',
      city: item.city || 'Jaipur',
      pincode: item.pincode || '',
    });
    setMessage('');
    setError('');
    setShowForm(true);
  }

  function cancelForm() {
    setEditingId(null);
    setForm(emptyForm);
    setShowForm(false);
  }

  async function saveAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!supabase || !householdId) {
      setMessage('पहले Family Details सेव करें।');
      return;
    }

    if (!form.address.trim()) {
      setMessage('पूरा घर का पता भरना जरूरी है।');
      return;
    }

    if (!/^\d{6}$/.test(form.pincode.trim())) {
      setMessage('कृपया 6 अंकों का सही पिनकोड भरें।');
      return;
    }

    if (!form.city.trim()) {
      setMessage('शहर का नाम भरना जरूरी है।');
      return;
    }

    setSaving(true);
    setMessage('');
    setError('');

    try {
      const payload = {
        address: form.address.trim(),
        landmark: form.landmark.trim() || null,
        city: form.city.trim(),
        pincode: form.pincode.trim(),
      };

      if (editingId) {
        const { error: updateError } = await supabase
          .from('delivery_addresses')
          .update(payload)
          .eq('id', editingId)
          .eq('household_id', householdId);

        if (updateError) throw updateError;

        setMessage('पता सफलतापूर्वक अपडेट हो गया है।');
      } else {
        const alreadyHasPrimary = addresses.some((item) => item.is_primary);

        const { error: insertError } = await supabase
          .from('delivery_addresses')
          .insert({
            household_id: householdId,
            ...payload,
            is_primary: !alreadyHasPrimary,
          });

        if (insertError) throw insertError;

        setMessage(
          alreadyHasPrimary
            ? 'नया पता सेव हो गया। यह Secondary Address है।'
            : 'पहला पता सेव हो गया और Primary Address बन गया है।'
        );
      }

      cancelForm();
      await loadAddresses();
      window.dispatchEvent(new Event('kanha:addresses-updated'));
    } catch (err) {
      setMessage(
        'पता सेव नहीं हुआ: ' +
          (err instanceof Error ? err.message : 'अज्ञात समस्या')
      );
    } finally {
      setSaving(false);
    }
  }

  async function makePrimary(addressId: string) {
    if (!supabase || !householdId || changingPrimary) return;

    const confirmed = window.confirm(
      'क्या आप इस पते को Primary Address बनाना चाहते हैं? Kids Tiffin इसी पते पर भेजा जाएगा।'
    );

    if (!confirmed) return;

    setChangingPrimary(addressId);
    setMessage('');
    setError('');

    try {
      const { error: clearError } = await supabase
        .from('delivery_addresses')
        .update({ is_primary: false })
        .eq('household_id', householdId);

      if (clearError) throw clearError;

      const { error: selectedError } = await supabase
        .from('delivery_addresses')
        .update({ is_primary: true })
        .eq('id', addressId)
        .eq('household_id', householdId);

      if (selectedError) throw selectedError;

      setMessage('Primary Address सफलतापूर्वक बदल दिया गया है।');
      await loadAddresses();
      window.dispatchEvent(new Event('kanha:addresses-updated'));
    } catch (err) {
      setError(
        'Primary Address नहीं बदला: ' +
          (err instanceof Error ? err.message : 'अज्ञात समस्या')
      );
      await loadAddresses();
    } finally {
      setChangingPrimary(null);
    }
  }

  return (
    <section style={styles.container}>
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>🏠 डिलीवरी के पते</h2>
          <p style={styles.subtitle}>
            Kids Tiffin आपके परिवार के Primary Address पर पहुँचेगा। Breakfast के
            लिए Subscription लेते समय अलग सेव पता चुन सकते हैं।
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAddresses()}
          disabled={loading}
          style={styles.refreshButton}
        >
          {loading ? 'लोड हो रहा है...' : '↻ Refresh'}
        </button>
      </div>

      {loading && <p style={styles.info}>पते लोड हो रहे हैं...</p>}

      {error && <div style={styles.error}>{error}</div>}

      {!loading && !error && !householdId && (
        <p style={styles.info}>
          {message || 'पहले अपनी Family Details सेव करें।'}
        </p>
      )}

      {!loading && householdId && (
        <>
          <div style={styles.addressList}>
            <div style={styles.listHeader}>
              <h3 style={styles.sectionTitle}>
                आपके सेव किए हुए पते ({addresses.length})
              </h3>

              <button
                type="button"
                onClick={startNewAddress}
                style={styles.addButton}
              >
                + नया पता
              </button>
            </div>

            {addresses.length === 0 ? (
              <p style={styles.info}>
                अभी कोई पता सेव नहीं है। अपना पहला घर का पता जोड़ें।
              </p>
            ) : (
              addresses.map((item) => (
                <article key={item.id} style={styles.addressCard}>
                  <div style={styles.addressTop}>
                    <strong style={styles.addressName}>
                      {item.is_primary
                        ? '⭐ Primary Address'
                        : 'Secondary Address'}
                    </strong>

                    {item.is_primary && (
                      <span style={styles.primaryBadge}>मुख्य पता</span>
                    )}
                  </div>

                  <p style={styles.addressText}>{item.address}</p>

                  {item.landmark && (
                    <p style={styles.smallText}>Landmark: {item.landmark}</p>
                  )}

                  <p style={styles.smallText}>
                    {item.city} – {item.pincode}
                  </p>

                  <div style={styles.actions}>
                    <button
                      type="button"
                      onClick={() => startEditAddress(item)}
                      style={styles.editButton}
                    >
                      ✏️ Edit Address
                    </button>

                    {!item.is_primary && (
                      <button
                        type="button"
                        disabled={changingPrimary !== null}
                        onClick={() => void makePrimary(item.id)}
                        style={styles.makePrimaryButton}
                      >
                        {changingPrimary === item.id
                          ? 'बदल रहा है...'
                          : 'Primary बनाएँ'}
                      </button>
                    )}
                  </div>
                </article>
              ))
            )}
          </div>

          {showForm && (
            <div style={styles.formSection}>
              <h3 style={styles.sectionTitle}>
                {editingId ? '✏️ पता Edit करें' : '+ नया डिलीवरी पता जोड़ें'}
              </h3>

              <form onSubmit={saveAddress}>
                <label style={styles.label}>पूरा घर का पता *</label>
                <textarea
                  required
                  rows={3}
                  value={form.address}
                  onChange={(event) =>
                    updateField('address', event.target.value)
                  }
                  placeholder="मकान नंबर, कॉलोनी, गली आदि"
                  style={styles.input}
                />

                <label style={styles.label}>Landmark</label>
                <input
                  value={form.landmark}
                  onChange={(event) =>
                    updateField('landmark', event.target.value)
                  }
                  placeholder="पास का प्रसिद्ध स्थान"
                  style={styles.input}
                />

                <label style={styles.label}>शहर *</label>
                <input
                  required
                  value={form.city}
                  onChange={(event) => updateField('city', event.target.value)}
                  style={styles.input}
                />

                <label style={styles.label}>PIN Code *</label>
                <input
                  required
                  inputMode="numeric"
                  maxLength={6}
                  value={form.pincode}
                  onChange={(event) =>
                    updateField(
                      'pincode',
                      event.target.value.replace(/\D/g, '').slice(0, 6)
                    )
                  }
                  placeholder="6 अंकों का पिनकोड"
                  style={styles.input}
                />

                <button
                  type="submit"
                  disabled={saving}
                  style={styles.submitButton}
                >
                  {saving
                    ? 'सेव हो रहा है...'
                    : editingId
                    ? 'पता अपडेट करें'
                    : 'पता सेव करें'}
                </button>

                <button
                  type="button"
                  onClick={cancelForm}
                  style={styles.cancelButton}
                >
                  Cancel
                </button>
              </form>
            </div>
          )}
        </>
      )}

      {message && (
        <p role="status" style={styles.message}>
          {message}
        </p>
      )}
    </section>
  );
}

const styles: Record<string, CSSProperties> = {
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
    alignItems: 'flex-start',
    gap: 12,
    flexWrap: 'wrap',
  },
  title: { marginTop: 0, color: '#174b38' },
  subtitle: { color: '#64736b', lineHeight: 1.6 },
  refreshButton: {
    padding: '9px 13px',
    border: '1px solid #174b38',
    borderRadius: 8,
    background: '#fff',
    color: '#174b38',
    cursor: 'pointer',
  },
  addressList: { marginTop: 20 },
  listHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  sectionTitle: { color: '#174b38', margin: '10px 0' },
  addButton: {
    padding: '9px 13px',
    border: 0,
    borderRadius: 8,
    background: '#1e563f',
    color: '#fff',
    fontWeight: 700,
    cursor: 'pointer',
  },
  addressCard: {
    padding: 14,
    marginTop: 10,
    border: '1px solid #e2e8e2',
    borderRadius: 10,
    background: '#fff',
  },
  addressTop: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  addressName: { color: '#245b35' },
  primaryBadge: {
    padding: '4px 9px',
    borderRadius: 20,
    background: '#dcfce7',
    color: '#166534',
    fontSize: 11,
    fontWeight: 700,
  },
  addressText: { lineHeight: 1.6, marginBottom: 5 },
  smallText: { fontSize: 13, color: '#64748b', margin: '4px 0' },
  actions: { display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  editButton: {
    padding: '9px 12px',
    border: '1px solid #bbd2c0',
    borderRadius: 8,
    background: '#edf4ee',
    color: '#1e563f',
    cursor: 'pointer',
    fontWeight: 650,
  },
  makePrimaryButton: {
    padding: '9px 12px',
    border: '1px solid #174b38',
    borderRadius: 8,
    background: '#fff',
    color: '#174b38',
    cursor: 'pointer',
  },
  formSection: {
    marginTop: 22,
    paddingTop: 15,
    borderTop: '1px solid #e5dfd3',
  },
  label: {
    display: 'block',
    marginTop: 13,
    marginBottom: 6,
    fontWeight: 650,
  },
  input: {
    display: 'block',
    width: '100%',
    boxSizing: 'border-box',
    padding: 11,
    marginBottom: 12,
    border: '1px solid #d7d7ce',
    borderRadius: 8,
    background: '#fff',
    fontSize: 15,
    color: '#263d32',
  },
  submitButton: {
    width: '100%',
    padding: 13,
    marginTop: 8,
    border: 0,
    borderRadius: 8,
    background: '#17633c',
    color: '#fff',
    fontSize: 15,
    fontWeight: 700,
    cursor: 'pointer',
  },
  cancelButton: {
    width: '100%',
    padding: 11,
    marginTop: 9,
    border: '1px solid #cbd5ce',
    borderRadius: 8,
    background: '#fff',
    color: '#475569',
    cursor: 'pointer',
  },
  info: {
    padding: 12,
    background: '#f5f3eb',
    borderRadius: 8,
    color: '#53645a',
  },
  error: {
    padding: 12,
    background: '#fff0ed',
    border: '1px solid #f0c9c1',
    borderRadius: 8,
    color: '#a52b2b',
  },
  message: {
    marginTop: 14,
    padding: 10,
    borderRadius: 8,
    background: '#edf7ef',
    color: '#21633c',
    lineHeight: 1.6,
  },
};
