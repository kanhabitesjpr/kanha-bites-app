import { useCallback, useEffect, useState } from 'react';
import { supabase } from './lib/supabaseclient';

type Referral = {
  id: string;
  referral_code: string;
  reward_amount: number;
  status: string;
  created_at: string;
};

type WalletTransaction = {
  id: string;
  amount: number;
  transaction_type: string;
  note: string | null;
  created_at: string;
};

const cardStyle: React.CSSProperties = {
  background: '#fff',
  border: '1px solid #e3e9e2',
  borderRadius: 14,
  padding: 18,
  marginBottom: 14,
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: 12,
  border: '1px solid #d5ddd5',
  borderRadius: 9,
  marginTop: 8,
};

const buttonStyle: React.CSSProperties = {
  padding: '12px 18px',
  background: '#174b38',
  color: '#fff',
  border: 0,
  borderRadius: 9,
  fontWeight: 700,
  cursor: 'pointer',
};

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    pending: 'Payment Verification Pending',
    credited: '₹100 Reward Credited',
    rejected: 'Rejected',
  };

  return labels[status] || status;
}

export default function CustomerReferral() {
  const [referralCode, setReferralCode] = useState('');
  const [enteredCode, setEnteredCode] = useState('');
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [balance, setBalance] = useState(0);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [message, setMessage] = useState('');

  const loadReferralData = useCallback(async () => {
    if (!supabase) {
      setMessage('Supabase कनेक्शन उपलब्ध नहीं है।');
      setLoading(false);
      return;
    }

    setLoading(true);

    const [codeResult, referralResult, walletResult] = await Promise.all([
      supabase.rpc('get_or_create_referral_code'),
      supabase
        .from('referrals')
        .select('id, referral_code, reward_amount, status, created_at')
        .order('created_at', { ascending: false }),
      supabase
        .from('referral_wallet_transactions')
        .select('id, amount, transaction_type, note, created_at')
        .order('created_at', { ascending: false }),
    ]);

    if (codeResult.error) {
      setMessage(
        'Referral Code अभी लोड नहीं हुआ। Database Setup के बाद उपलब्ध होगा।'
      );
    } else {
      const result = codeResult.data;
      const code =
        typeof result === 'string'
          ? result
          : result && typeof result === 'object' && 'code' in result
          ? String(result.code || '')
          : '';

      setReferralCode(code);
    }

    if (referralResult.error) {
      setReferrals([]);
    } else {
      setReferrals((referralResult.data || []) as Referral[]);
    }

    if (walletResult.error) {
      setTransactions([]);
      setBalance(0);
    } else {
      const rows = (walletResult.data || []) as WalletTransaction[];
      setTransactions(rows);
      setBalance(
        rows.reduce(
          (total, transaction) => total + Number(transaction.amount || 0),
          0
        )
      );
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    void loadReferralData();
  }, [loadReferralData]);

  async function applyReferralCode() {
    if (!supabase) return;

    const code = enteredCode.trim().toUpperCase();

    if (!code) {
      setMessage('कृपया Referral Code डालें।');
      return;
    }

    setApplying(true);
    setMessage('');

    const { error } = await supabase.rpc('apply_referral_code', {
      p_code: code,
    });

    if (error) {
      setMessage('Referral Code Apply नहीं हुआ: ' + error.message);
    } else {
      setMessage(
        'Referral Code सफलतापूर्वक Apply हो गया। पहली पूरी Payment Verify होने के बाद Referrer को Reward मिलेगा।'
      );
      setEnteredCode('');
      await loadReferralData();
    }

    setApplying(false);
  }

  async function copyCode() {
    if (!referralCode) return;

    try {
      await navigator.clipboard.writeText(referralCode);
      setMessage('आपका Referral Code Copy हो गया।');
    } catch {
      setMessage('Code Copy नहीं हुआ। इसे Select करके Copy करें।');
    }
  }

  return (
    <section style={cardStyle}>
      <h2 style={{ color: '#174b38', marginTop: 0 }}>🎁 Refer & Earn</h2>

      <p style={{ color: '#65736b', lineHeight: 1.6 }}>
        अपने दोस्तों और परिवार को KANHA BITES से जोड़ें। आपके Referral से नया
        Customer पहली Subscription की पूरी Payment करता है और Admin Payment
        Verify करता है, तो आपको ₹100 Referral Reward मिलेगा।
      </p>

      <div
        style={{
          background: '#f2f6ef',
          borderRadius: 12,
          padding: 16,
          margin: '16px 0',
        }}
      >
        <p style={{ marginTop: 0, color: '#65736b' }}>
          आपका Referral Wallet Balance
        </p>

        <strong style={{ fontSize: 30, color: '#174b38' }}>
          ₹{balance.toFixed(2)}
        </strong>

        <p style={{ fontSize: 12, color: '#65736b', marginBottom: 0 }}>
          Reward केवल भविष्य की Subscription के भुगतान में इस्तेमाल होगा।
        </p>
      </div>

      <div style={{ marginBottom: 22 }}>
        <h3 style={{ color: '#174b38' }}>आपका Referral Code</h3>

        {loading ? (
          <p>Referral Code लोड हो रहा है...</p>
        ) : (
          <div
            style={{
              display: 'flex',
              gap: 9,
              flexWrap: 'wrap',
              alignItems: 'center',
            }}
          >
            <div
              style={{
                flex: '1 1 160px',
                padding: 13,
                background: '#f7f7f2',
                border: '1px dashed #8ca795',
                borderRadius: 9,
                fontWeight: 800,
                fontSize: 20,
                letterSpacing: 2,
                color: '#174b38',
                overflowWrap: 'anywhere',
              }}
            >
              {referralCode || 'अभी उपलब्ध नहीं'}
            </div>

            <button
              type="button"
              onClick={() => void copyCode()}
              disabled={!referralCode}
              style={buttonStyle}
            >
              Copy Code
            </button>
          </div>
        )}

        <p style={{ fontSize: 13, color: '#65736b' }}>
          अपना Code दोस्तों को भेजें। Referral Reward तभी मिलेगा जब नया Customer
          आपकी Referral से जुड़कर पहली पूरी Payment करवाएगा।
        </p>
      </div>

      <div
        style={{
          borderTop: '1px solid #e5e9e3',
          paddingTop: 16,
          marginTop: 16,
        }}
      >
        <h3 style={{ color: '#174b38' }}>किसी का Referral Code Apply करें</h3>

        <input
          value={enteredCode}
          onChange={(event) => setEnteredCode(event.target.value.toUpperCase())}
          placeholder="Referral Code यहाँ डालें"
          maxLength={40}
          style={inputStyle}
        />

        <button
          type="button"
          onClick={() => void applyReferralCode()}
          disabled={applying || !enteredCode.trim()}
          style={{ ...buttonStyle, marginTop: 10 }}
        >
          {applying ? 'Applying...' : 'Apply Referral Code'}
        </button>

        <p style={{ fontSize: 12, color: '#65736b' }}>
          Referral Code एक बार ही Apply किया जा सकेगा। अपना Code खुद इस्तेमाल
          नहीं कर सकते।
        </p>
      </div>

      {message && (
        <p
          role="status"
          style={{
            background: '#f5f1e6',
            borderRadius: 8,
            padding: 12,
            overflowWrap: 'anywhere',
          }}
        >
          {message}
        </p>
      )}

      <div style={{ borderTop: '1px solid #e5e9e3', paddingTop: 16 }}>
        <h3 style={{ color: '#174b38' }}>आपके Referral</h3>

        {referrals.length === 0 ? (
          <p style={{ color: '#65736b' }}>अभी कोई Referral Record नहीं है।</p>
        ) : (
          <div style={{ display: 'grid', gap: 9 }}>
            {referrals.map((referral) => (
              <div
                key={referral.id}
                style={{
                  padding: 12,
                  border: '1px solid #e5e9e3',
                  borderRadius: 9,
                }}
              >
                <strong>{referral.referral_code}</strong>
                <p style={{ margin: '6px 0' }}>
                  Reward: ₹{referral.reward_amount}
                </p>
                <span style={{ fontSize: 13, color: '#65736b' }}>
                  {statusLabel(referral.status)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={{ borderTop: '1px solid #e5e9e3', paddingTop: 16 }}>
        <h3 style={{ color: '#174b38' }}>Wallet History</h3>

        {transactions.length === 0 ? (
          <p style={{ color: '#65736b' }}>
            अभी कोई Wallet Transaction नहीं है।
          </p>
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            {transactions.map((transaction) => (
              <div
                key={transaction.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: 10,
                  background: '#f8f9f5',
                  borderRadius: 8,
                }}
              >
                <div>
                  <strong>
                    {transaction.note || transaction.transaction_type}
                  </strong>
                  <div style={{ fontSize: 12, color: '#65736b' }}>
                    {new Date(transaction.created_at).toLocaleDateString(
                      'en-IN'
                    )}
                  </div>
                </div>

                <strong
                  style={{
                    color:
                      Number(transaction.amount) >= 0 ? '#174b38' : '#b04435',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {Number(transaction.amount) >= 0 ? '+' : ''}₹
                  {Number(transaction.amount).toFixed(2)}
                </strong>
              </div>
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => void loadReferralData()}
        disabled={loading}
        style={{ ...buttonStyle, marginTop: 16 }}
      >
        ↻ Refresh Referral Details
      </button>
    </section>
  );
}
