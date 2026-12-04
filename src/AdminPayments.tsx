import { useCallback, useEffect, useState } from 'react';
import { supabase } from './lib/supabaseclient';

type Payment = {
  id: string;
  subscription_id: string;
  amount: number;
  utr_number: string | null;
  screenshot_path: string | null;
  status: string;
  created_at: string;
};

export default function AdminPayments() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [updating, setUpdating] = useState<string | null>(null);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [actualAmounts, setActualAmounts] = useState<Record<string, string>>(
    {}
  );
  const [filter, setFilter] = useState('pending');

  const loadPayments = useCallback(async () => {
    if (!supabase) {
      setMessage('Database connection नहीं मिला।');
      setLoading(false);
      return;
    }

    setLoading(true);
    setMessage('');

    try {
      const { data, error } = await supabase
        .from('payment_submissions')
        .select(
          'id, subscription_id, amount, utr_number, screenshot_path, status, created_at'
        )
        .order('created_at', { ascending: false });

      if (error) throw error;

      const list = (data || []) as Payment[];
      setPayments(list);

      setActualAmounts((previous) => {
        const next = { ...previous };
        list.forEach((payment) => {
          if (next[payment.id] === undefined) {
            next[payment.id] = String(payment.amount ?? '');
          }
        });
        return next;
      });
    } catch (error: any) {
      setMessage('Payments लोड नहीं हुए: ' + error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  async function viewScreenshot(paymentId: string, filePath: string) {
    if (!supabase) return;

    setMessage('');

    try {
      const { data, error } = await supabase.storage
        .from('payment-screenshots')
        .createSignedUrl(filePath, 300);

      if (error) throw error;

      setSignedUrls((previous) => ({
        ...previous,
        [paymentId]: data.signedUrl,
      }));
    } catch (error: any) {
      setMessage('स्क्रीनशॉट नहीं खुला: ' + error.message);
    }
  }

  async function updateStatus(
    payment: Payment,
    status: 'verified' | 'rejected'
  ) {
    if (!supabase || updating) return;

    setMessage('');

    if (payment.status !== 'pending') {
      setMessage('यह Payment पहले ही Process हो चुका है।');
      return;
    }

    if (status === 'verified') {
      const amountText = actualAmounts[payment.id]?.trim() ?? '';
      const actualAmount = Number(amountText);
      const submittedAmount = Number(payment.amount);

      if (!amountText || !Number.isFinite(actualAmount) || actualAmount <= 0) {
        setMessage('बैंक/UPI में प्राप्त वास्तविक राशि सही दर्ज करें।');
        return;
      }

      if (!payment.screenshot_path) {
        setMessage('Payment Screenshot उपलब्ध नहीं है।');
        return;
      }

      if (Math.abs(actualAmount - submittedAmount) > 0.009) {
        setMessage(
          `रकम मैच नहीं हो रही। ग्राहक ने ₹${submittedAmount.toFixed(
            2
          )} जमा बताए हैं, लेकिन आपने ₹${actualAmount.toFixed(
            2
          )} दर्ज किए हैं। सही रकम मिलने पर ही Verify करें।`
        );
        return;
      }

      const confirmed = window.confirm(
        `क्या आपने बैंक/UPI में भुगतान वास्तव में प्राप्त होना जाँच लिया है?\n\nग्राहक द्वारा बताई रकम: ₹${submittedAmount.toFixed(
          2
        )}\nवास्तविक प्राप्त रकम: ₹${actualAmount.toFixed(
          2
        )}\n\nVerify करने पर Subscription सक्रिय हो सकती है।`
      );

      if (!confirmed) return;
    } else {
      const confirmed = window.confirm(
        'क्या आप इस Payment को Reject करना चाहते हैं?'
      );
      if (!confirmed) return;
    }

    setUpdating(payment.id);

    try {
      if (status === 'verified') {
        const actualAmount = Number(actualAmounts[payment.id]);

        const { data, error } = await supabase.rpc('admin_approve_payment', {
          p_payment_id: payment.id,
          p_actual_amount: actualAmount,
        });

        if (error) throw error;

        setMessage(
          typeof data === 'string'
            ? data
            : 'Payment Verification सफलतापूर्वक पूरी हुई।'
        );
      } else {
        const { data: authData, error: authError } =
          await supabase.auth.getUser();

        if (authError) throw authError;
        if (!authData.user) throw new Error('Admin Login की पुष्टि नहीं हुई।');

        const { error } = await supabase
          .from('payment_submissions')
          .update({
            status: 'rejected',
            verified_by: authData.user.id,
            verified_at: new Date().toISOString(),
          })
          .eq('id', payment.id)
          .eq('status', 'pending');

        if (error) throw error;

        setMessage('Payment Reject कर दिया गया।');
      }

      await loadPayments();
    } catch (error: any) {
      setMessage('Payment अपडेट नहीं हुआ: ' + error.message);
    } finally {
      setUpdating(null);
    }
  }

  const counts = {
    pending: payments.filter((p) => p.status === 'pending').length,
    verified: payments.filter((p) => p.status === 'verified').length,
    rejected: payments.filter((p) => p.status === 'rejected').length,
  };

  const visiblePayments =
    filter === 'all'
      ? payments
      : payments.filter((payment) => payment.status === filter);

  function statusStyle(status: string): React.CSSProperties {
    if (status === 'verified') {
      return { background: '#dcfce7', color: '#166534' };
    }
    if (status === 'rejected') {
      return { background: '#fee2e2', color: '#991b1b' };
    }
    return { background: '#fef3c7', color: '#92400e' };
  }

  return (
    <section style={styles.container}>
      <div style={styles.heading}>
        <div>
          <h2 style={styles.title}>💳 Payment Verification</h2>
          <p style={styles.subtitle}>
            UTR, Screenshot और प्राप्त रकम जाँचकर Payment Verify करें।
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadPayments()}
          disabled={loading || updating !== null}
          style={styles.refresh}
        >
          ↻ Refresh
        </button>
      </div>

      <div style={styles.summary}>
        {(['pending', 'verified', 'rejected', 'all'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            style={filter === tab ? styles.selectedTab : styles.tab}
          >
            {tab === 'pending' && `Pending (${counts.pending})`}
            {tab === 'verified' && `Verified (${counts.verified})`}
            {tab === 'rejected' && `Rejected (${counts.rejected})`}
            {tab === 'all' && `सभी (${payments.length})`}
          </button>
        ))}
      </div>

      {message && (
        <div role="status" style={styles.message}>
          {message}
        </div>
      )}

      {loading ? (
        <p>Payments लोड हो रहे हैं...</p>
      ) : visiblePayments.length === 0 ? (
        <p style={styles.empty}>इस श्रेणी में कोई Payment नहीं है।</p>
      ) : (
        <div style={styles.list}>
          {visiblePayments.map((payment) => (
            <article key={payment.id} style={styles.card}>
              <div style={styles.cardHeading}>
                <div>
                  <h3 style={styles.amount}>
                    ₹{Number(payment.amount).toLocaleString('en-IN')}
                  </h3>
                  <p style={styles.date}>
                    {new Date(payment.created_at).toLocaleString('en-IN')}
                  </p>
                </div>
                <span
                  style={{ ...styles.badge, ...statusStyle(payment.status) }}
                >
                  {payment.status.toUpperCase()}
                </span>
              </div>

              <div style={styles.details}>
                <p>
                  <strong>UTR Number:</strong> {payment.utr_number || '—'}
                </p>
                <p style={styles.idText}>
                  <strong>Subscription ID:</strong> {payment.subscription_id}
                </p>
                <p>
                  <strong>ग्राहक द्वारा बताई रकम:</strong> ₹
                  {Number(payment.amount).toFixed(2)}
                </p>
              </div>

              {payment.screenshot_path ? (
                <div style={styles.screenshotArea}>
                  {signedUrls[payment.id] ? (
                    <a
                      href={signedUrls[payment.id]}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={styles.link}
                    >
                      Screenshot खोलें
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        void viewScreenshot(
                          payment.id,
                          payment.screenshot_path!
                        )
                      }
                      style={styles.screenshotButton}
                    >
                      पेमेंट Screenshot देखें
                    </button>
                  )}
                </div>
              ) : (
                <p style={styles.warning}>Payment Screenshot उपलब्ध नहीं है।</p>
              )}

              {payment.status === 'pending' && (
                <div style={styles.verifyArea}>
                  <label style={styles.label}>
                    बैंक/UPI में वास्तव में प्राप्त रकम (₹)
                  </label>

                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={actualAmounts[payment.id] ?? ''}
                    onChange={(event) =>
                      setActualAmounts((previous) => ({
                        ...previous,
                        [payment.id]: event.target.value,
                      }))
                    }
                    placeholder="प्राप्त रकम दर्ज करें"
                    style={styles.input}
                  />

                  <p style={styles.hint}>
                    Verify तभी होगा जब वास्तविक प्राप्त रकम ग्राहक द्वारा बताई
                    रकम के बराबर हो।
                  </p>

                  <div style={styles.actions}>
                    <button
                      type="button"
                      disabled={updating !== null || !payment.screenshot_path}
                      onClick={() => void updateStatus(payment, 'verified')}
                      style={styles.approve}
                    >
                      {updating === payment.id
                        ? 'Processing...'
                        : '✓ Verify Payment'}
                    </button>

                    <button
                      type="button"
                      disabled={updating !== null}
                      onClick={() => void updateStatus(payment, 'rejected')}
                      style={styles.reject}
                    >
                      Reject
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    maxWidth: 850,
    margin: '20px auto',
    padding: 20,
    background: '#fffaf2',
    border: '1px solid #eadfce',
    borderRadius: 14,
    color: '#263d32',
  },
  heading: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
  },
  title: { margin: '0 0 6px', color: '#174b38' },
  subtitle: { margin: 0, color: '#64736b', fontSize: 13 },
  refresh: {
    padding: '10px 14px',
    border: '1px solid #174b38',
    borderRadius: 8,
    background: '#fff',
    color: '#174b38',
    cursor: 'pointer',
  },
  summary: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 8,
    margin: '18px 0',
  },
  tab: {
    padding: '9px 13px',
    border: '1px solid #ddd',
    borderRadius: 20,
    background: '#fff',
    color: '#43534a',
    cursor: 'pointer',
  },
  selectedTab: {
    padding: '9px 13px',
    border: '1px solid #174b38',
    borderRadius: 20,
    background: '#174b38',
    color: '#fff',
    cursor: 'pointer',
  },
  list: { display: 'grid', gap: 14 },
  card: {
    padding: 16,
    background: '#fff',
    border: '1px solid #eadfce',
    borderRadius: 12,
  },
  cardHeading: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
    flexWrap: 'wrap',
  },
  amount: { margin: 0, color: '#174b38', fontSize: 24 },
  date: { margin: '5px 0', color: '#64736b', fontSize: 12 },
  badge: {
    padding: '6px 10px',
    borderRadius: 20,
    fontSize: 11,
    fontWeight: 700,
  },
  details: {
    marginTop: 10,
    lineHeight: 1.5,
    fontSize: 13,
    overflowWrap: 'anywhere',
  },
  idText: { overflowWrap: 'anywhere' },
  screenshotArea: { marginTop: 12 },
  link: { color: '#17633c', fontWeight: 700 },
  screenshotButton: {
    padding: 9,
    border: '1px solid #17633c',
    borderRadius: 7,
    background: '#fff',
    color: '#17633c',
    cursor: 'pointer',
  },
  warning: { color: '#a16207', fontSize: 13 },
  verifyArea: { marginTop: 16, paddingTop: 14, borderTop: '1px solid #eee' },
  label: { display: 'block', fontWeight: 700, marginBottom: 7, fontSize: 13 },
  input: {
    width: '100%',
    boxSizing: 'border-box',
    padding: 12,
    border: '1px solid #cbd5d1',
    borderRadius: 8,
    fontSize: 16,
  },
  hint: { color: '#64736b', fontSize: 12, lineHeight: 1.5 },
  actions: { display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  approve: {
    padding: '11px 15px',
    background: '#166534',
    color: '#fff',
    border: 0,
    borderRadius: 7,
    cursor: 'pointer',
    fontWeight: 700,
  },
  reject: {
    padding: '11px 15px',
    background: '#b91c1c',
    color: '#fff',
    border: 0,
    borderRadius: 7,
    cursor: 'pointer',
    fontWeight: 700,
  },
  message: {
    padding: 12,
    margin: '12px 0',
    background: '#f0f5ed',
    color: '#315b3c',
    borderRadius: 8,
    lineHeight: 1.6,
  },
  empty: {
    padding: 15,
    color: '#64736b',
    background: '#fff',
    borderRadius: 8,
  },
};
