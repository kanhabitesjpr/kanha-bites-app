import { useCallback, useEffect, useState } from 'react';
import { supabase } from './lib/supabaseclient';

type Props = {
  user: any;
  refreshSignal?: number;
};

const money = (value: number | string | null | undefined) =>
  `₹${Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  })}`;

const dateText = (value: string | null | undefined) =>
  value
    ? new Date(value).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '—';

export default function CustomerBilling({ user, refreshSignal = 0 }: Props) {
  const [family, setFamily] = useState<any>(null);
  const [children, setChildren] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [walletBalance, setWalletBalance] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadBilling = useCallback(async () => {
    if (!supabase) {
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
        setFamily(null);
        setChildren([]);
        setPayments([]);
        setInvoices([]);
        setWalletBalance(0);
        return;
      }

      const householdId = household.id;

      const [familyResult, childrenResult, subscriptionsResult, walletResult] =
        await Promise.all([
          supabase
            .from('household_billing_summary')
            .select('*')
            .eq('household_id', householdId)
            .maybeSingle(),

          supabase
            .from('child_billing_summary')
            .select('*')
            .eq('household_id', householdId),

          supabase
            .from('subscriptions')
            .select('id')
            .eq('household_id', householdId),

          supabase
            .from('referral_wallet_transactions')
            .select('amount')
            .eq('household_id', householdId),
        ]);

      if (familyResult.error) throw familyResult.error;
      if (childrenResult.error) throw childrenResult.error;
      if (subscriptionsResult.error) throw subscriptionsResult.error;
      if (walletResult.error) throw walletResult.error;

      setFamily(familyResult.data);
      setChildren(childrenResult.data || []);

      const walletTotal = (walletResult.data || []).reduce(
        (total, item) => total + Number(item.amount || 0),
        0
      );

      setWalletBalance(Math.max(0, walletTotal));

      const subscriptionIds = (subscriptionsResult.data || []).map(
        (item) => item.id
      );

      if (subscriptionIds.length === 0) {
        setPayments([]);
        setInvoices([]);
        return;
      }

      const [paymentResult, invoiceResult] = await Promise.all([
        supabase
          .from('payment_submissions')
          .select(
            'id, subscription_id, amount, payment_method, utr_number, status, created_at, verified_at'
          )
          .in('subscription_id', subscriptionIds)
          .order('created_at', { ascending: false }),

        supabase
          .from('invoices')
          .select(
            'id, invoice_number, payment_id, subscription_id, invoice_date, amount, created_at'
          )
          .in('subscription_id', subscriptionIds)
          .order('created_at', { ascending: false }),
      ]);

      if (paymentResult.error) throw paymentResult.error;
      if (invoiceResult.error) throw invoiceResult.error;

      setPayments(paymentResult.data || []);
      setInvoices(invoiceResult.data || []);
    } catch (err: any) {
      setError('Billing जानकारी लोड नहीं हुई: ' + err.message);
    } finally {
      setLoading(false);
    }
  }, [user.id]);

  useEffect(() => {
    void loadBilling();
  }, [loadBilling, refreshSignal]);

  return (
    <section style={styles.container}>
      <div style={styles.heading}>
        <div>
          <h2 style={styles.title}>📒 मेरा Billing Summary</h2>
          <p style={styles.subtitle}>बच्चों और परिवार का पूरा हिसाब एक जगह।</p>
        </div>

        <button
          type="button"
          onClick={() => void loadBilling()}
          disabled={loading}
          style={styles.refreshButton}
        >
          {loading ? 'लोड हो रहा है...' : '↻ Refresh'}
        </button>
      </div>

      {loading && <p style={styles.muted}>Billing जानकारी लोड हो रही है...</p>}

      {error && (
        <div style={styles.error}>
          {error}
          <button
            type="button"
            onClick={() => void loadBilling()}
            style={styles.retryButton}
          >
            दोबारा कोशिश करें
          </button>
        </div>
      )}

      {!loading && !error && !family && (
        <p style={styles.muted}>
          Billing देखने के लिए पहले अपनी Family Details और Subscription पूरी
          करें।
        </p>
      )}

      {!loading && !error && family && (
        <>
          <div style={styles.balanceGrid}>
            <div style={styles.balanceCard}>
              <span style={styles.cardLabel}>कुल बकाया</span>
              <strong style={styles.dueAmount}>
                {money(family.total_due)}
              </strong>
            </div>

            <div style={styles.balanceCard}>
              <span style={styles.cardLabel}>Advance Balance</span>
              <strong style={styles.advanceAmount}>
                {money(family.advance_balance)}
              </strong>
            </div>

            <div style={styles.balanceCard}>
              <span style={styles.cardLabel}>कुल बच्चे</span>
              <strong style={styles.childCount}>
                {family.total_children ?? 0}
              </strong>
            </div>
          </div>

          <div style={styles.walletCard}>
            <div>
              <span style={styles.walletLabel}>🎁 Referral Wallet Balance</span>
              <p style={styles.walletDescription}>
                सफल Referral से मिला क्रेडिट। इसे भविष्य की Subscription में
                इस्तेमाल किया जा सकता है।
              </p>
            </div>
            <strong style={styles.walletAmount}>{money(walletBalance)}</strong>
          </div>

          <div style={styles.section}>
            <h3 style={styles.sectionTitle}>बच्चों का अलग-अलग हिसाब</h3>

            {children.length === 0 ? (
              <p style={styles.muted}>अभी कोई Child Billing उपलब्ध नहीं है।</p>
            ) : (
              <div style={styles.list}>
                {children.map((child) => (
                  <div key={child.child_id} style={styles.listRow}>
                    <div>
                      <strong style={styles.name}>{child.child_name}</strong>
                      <p style={styles.smallText}>
                        Advance: {money(child.advance_balance)}
                      </p>
                    </div>

                    <div style={styles.amountColumn}>
                      <strong style={styles.dueAmount}>
                        {money(child.total_due)}
                      </strong>
                      <span style={styles.smallText}>बकाया</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={styles.section}>
            <h3 style={styles.sectionTitle}>Payment History</h3>

            {payments.length === 0 ? (
              <p style={styles.muted}>अभी कोई Payment जमा नहीं हुआ है।</p>
            ) : (
              <div style={styles.list}>
                {payments.map((payment) => (
                  <div key={payment.id} style={styles.listRow}>
                    <div style={{ minWidth: 0 }}>
                      <strong style={styles.name}>
                        {money(payment.amount)}
                      </strong>
                      <p style={styles.smallText}>
                        {String(payment.payment_method || 'UPI').toUpperCase()}
                        {' · '}
                        {dateText(payment.created_at)}
                      </p>
                      {payment.utr_number && (
                        <p style={styles.smallText}>
                          UTR: {payment.utr_number}
                        </p>
                      )}
                    </div>

                    <span
                      style={{
                        ...styles.status,
                        ...(payment.status === 'verified'
                          ? styles.verified
                          : payment.status === 'rejected'
                          ? styles.rejected
                          : styles.pending),
                      }}
                    >
                      {payment.status === 'verified'
                        ? 'Verified'
                        : payment.status === 'rejected'
                        ? 'Rejected'
                        : 'Pending'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={styles.section}>
            <h3 style={styles.sectionTitle}>मेरे Invoices</h3>

            {invoices.length === 0 ? (
              <p style={styles.muted}>
                अभी कोई Invoice उपलब्ध नहीं है। Verified Payment के बाद Invoice
                यहाँ दिखाई देगा।
              </p>
            ) : (
              <div style={styles.list}>
                {invoices.map((invoice) => (
                  <div key={invoice.id} style={styles.listRow}>
                    <div>
                      <strong style={styles.name}>
                        {invoice.invoice_number}
                      </strong>
                      <p style={styles.smallText}>
                        तारीख: {dateText(invoice.invoice_date)}
                      </p>
                    </div>

                    <strong style={styles.dueAmount}>
                      {money(invoice.amount)}
                    </strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    margin: '22px 0',
    padding: 20,
    background: '#ffffff',
    border: '1px solid #e6e7df',
    borderRadius: 16,
    color: '#24352e',
  },
  heading: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 18,
  },
  title: {
    margin: 0,
    color: '#174b38',
    fontSize: 21,
  },
  subtitle: {
    margin: '5px 0 0',
    color: '#64736b',
    fontSize: 13,
  },
  refreshButton: {
    border: '1px solid #dce5dc',
    background: '#f4f7f1',
    color: '#174b38',
    borderRadius: 8,
    padding: '9px 13px',
    cursor: 'pointer',
    fontWeight: 600,
  },
  balanceGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
    gap: 12,
  },
  balanceCard: {
    padding: 15,
    borderRadius: 12,
    background: '#f7f8f3',
    border: '1px solid #e9ece3',
  },
  cardLabel: {
    display: 'block',
    color: '#64736b',
    fontSize: 13,
    marginBottom: 8,
  },
  dueAmount: {
    color: '#a34b2d',
    fontSize: 21,
  },
  advanceAmount: {
    color: '#176345',
    fontSize: 21,
  },
  childCount: {
    color: '#174b38',
    fontSize: 21,
  },
  walletCard: {
    marginTop: 14,
    padding: 16,
    borderRadius: 12,
    background: '#f0f7ef',
    border: '1px solid #dcebd9',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
  },
  walletLabel: {
    color: '#176345',
    fontWeight: 700,
    fontSize: 15,
  },
  walletDescription: {
    color: '#64736b',
    fontSize: 12,
    margin: '6px 0 0',
    maxWidth: 420,
  },
  walletAmount: {
    color: '#176345',
    fontSize: 24,
  },
  section: {
    marginTop: 24,
  },
  sectionTitle: {
    color: '#174b38',
    fontSize: 17,
    margin: '0 0 12px',
  },
  list: {
    borderTop: '1px solid #edf0e9',
  },
  listRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    padding: '13px 2px',
    borderBottom: '1px solid #edf0e9',
  },
  name: {
    color: '#24352e',
    fontSize: 14,
    overflowWrap: 'anywhere',
  },
  smallText: {
    color: '#758078',
    fontSize: 12,
    margin: '5px 0 0',
    overflowWrap: 'anywhere',
  },
  amountColumn: {
    textAlign: 'right',
    flexShrink: 0,
  },
  status: {
    fontSize: 11,
    fontWeight: 700,
    padding: '6px 9px',
    borderRadius: 20,
    flexShrink: 0,
  },
  verified: {
    background: '#e7f5eb',
    color: '#176345',
  },
  pending: {
    background: '#fff4df',
    color: '#98621b',
  },
  rejected: {
    background: '#fff0ed',
    color: '#a52b2b',
  },
  muted: {
    color: '#758078',
    fontSize: 13,
  },
  error: {
    background: '#fff0ed',
    color: '#a52b2b',
    border: '1px solid #f0c9c1',
    borderRadius: 9,
    padding: 12,
    fontSize: 13,
  },
  retryButton: {
    display: 'block',
    marginTop: 10,
    padding: '8px 12px',
    border: 0,
    borderRadius: 7,
    background: '#174b38',
    color: '#fff',
    cursor: 'pointer',
  },
};
