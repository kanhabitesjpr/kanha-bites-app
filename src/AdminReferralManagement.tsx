import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from './lib/supabaseclient';

type Referral = {
  id: string;
  referrer_household_id: string;
  referred_household_id: string | null;
  referral_code: string | null;
  status: 'pending' | 'qualified' | 'rewarded' | 'rejected';
  reward_amount: number;
  qualified_subscription_id: string | null;
  rewarded_at: string | null;
  created_at: string;
};

const money = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(value || 0);

const dateText = (value: string | null) =>
  value ? new Date(value).toLocaleString('en-IN') : '—';

export default function AdminReferralManagement() {
  const [items, setItems] = useState<Referral[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReferrals = useCallback(async () => {
    if (!supabase) {
      setError('Supabase connection उपलब्ध नहीं है।');
      setItems([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    const { data, error: queryError } = await supabase
      .from('customer_referrals')
      .select(
        `
        id,
        referrer_household_id,
        referred_household_id,
        referral_code,
        status,
        reward_amount,
        qualified_subscription_id,
        rewarded_at,
        created_at
      `
      )
      .order('created_at', { ascending: false });

    if (queryError) {
      setError(queryError.message);
      setItems([]);
    } else {
      setItems((data || []) as Referral[]);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    loadReferrals();
  }, [loadReferrals]);

  const stats = useMemo(() => {
    const rewarded = items.filter((x) => x.status === 'rewarded');
    const pending = items.filter((x) => x.status === 'pending');
    const qualified = items.filter((x) => x.status === 'qualified');
    const rejected = items.filter((x) => x.status === 'rejected');

    return {
      total: items.length,
      rewarded: rewarded.length,
      pending: pending.length,
      qualified: qualified.length,
      rejected: rejected.length,
      totalReward: rewarded.reduce(
        (sum, item) => sum + Number(item.reward_amount || 0),
        0
      ),
    };
  }, [items]);

  const statusStyle = (status: string) => {
    const styles: Record<string, React.CSSProperties> = {
      pending: { background: '#fff7e6', color: '#9a6700' },
      qualified: { background: '#eaf2ff', color: '#175cd3' },
      rewarded: { background: '#e8f7ed', color: '#16803c' },
      rejected: { background: '#feeceb', color: '#b42318' },
    };

    return styles[status] || { background: '#f2f4f7', color: '#344054' };
  };

  const cardStyle: React.CSSProperties = {
    background: '#fff',
    border: '1px solid #e5e7eb',
    borderRadius: 12,
    padding: 16,
    minWidth: 130,
  };

  return (
    <div style={{ padding: 20, color: '#172b24' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
          marginBottom: 20,
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: 22 }}>Referral Management</h2>
          <p style={{ margin: '6px 0 0', color: '#667085' }}>
            KANHA BITES Referral Rewards
          </p>
        </div>

        <button
          onClick={loadReferrals}
          disabled={loading}
          style={{
            padding: '10px 16px',
            border: 0,
            borderRadius: 8,
            background: '#176b45',
            color: '#fff',
            cursor: loading ? 'wait' : 'pointer',
            fontWeight: 600,
          }}
        >
          {loading ? 'Loading...' : 'Refresh'}
        </button>
      </div>

      {error && (
        <div
          style={{
            padding: 12,
            marginBottom: 16,
            borderRadius: 8,
            background: '#feeceb',
            color: '#b42318',
          }}
        >
          {error}
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
          gap: 12,
          marginBottom: 22,
        }}
      >
        <div style={cardStyle}>
          <div style={{ color: '#667085', fontSize: 13 }}>Total Referrals</div>
          <strong style={{ fontSize: 25 }}>{stats.total}</strong>
        </div>

        <div style={cardStyle}>
          <div style={{ color: '#667085', fontSize: 13 }}>Pending</div>
          <strong style={{ fontSize: 25 }}>{stats.pending}</strong>
        </div>

        <div style={cardStyle}>
          <div style={{ color: '#667085', fontSize: 13 }}>Qualified</div>
          <strong style={{ fontSize: 25 }}>{stats.qualified}</strong>
        </div>

        <div style={cardStyle}>
          <div style={{ color: '#667085', fontSize: 13 }}>Rewarded</div>
          <strong style={{ fontSize: 25 }}>{stats.rewarded}</strong>
        </div>

        <div style={cardStyle}>
          <div style={{ color: '#667085', fontSize: 13 }}>Rejected</div>
          <strong style={{ fontSize: 25 }}>{stats.rejected}</strong>
        </div>

        <div style={cardStyle}>
          <div style={{ color: '#667085', fontSize: 13 }}>Total Rewards</div>
          <strong style={{ fontSize: 22 }}>{money(stats.totalReward)}</strong>
        </div>
      </div>

      <div
        style={{
          background: '#fff',
          border: '1px solid #e5e7eb',
          borderRadius: 12,
          overflowX: 'auto',
        }}
      >
        <div style={{ padding: 16, fontWeight: 700 }}>Referral Records</div>

        {loading ? (
          <p style={{ padding: 16, color: '#667085' }}>
            Referral records लोड हो रहे हैं...
          </p>
        ) : items.length === 0 ? (
          <p style={{ padding: 16, color: '#667085' }}>
            अभी कोई Referral Record उपलब्ध नहीं है।
          </p>
        ) : (
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              minWidth: 900,
              fontSize: 13,
            }}
          >
            <thead>
              <tr style={{ background: '#f8faf9', textAlign: 'left' }}>
                {[
                  'Referral Code',
                  'Referrer Household',
                  'Referred Household',
                  'Reward',
                  'Status',
                  'Subscription ID',
                  'Created',
                  'Rewarded At',
                ].map((label) => (
                  <th
                    key={label}
                    style={{
                      padding: 12,
                      borderBottom: '1px solid #e5e7eb',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td style={cellStyle}>{item.referral_code || '—'}</td>
                  <td style={cellStyle}>{item.referrer_household_id}</td>
                  <td style={cellStyle}>{item.referred_household_id || '—'}</td>
                  <td style={cellStyle}>{money(Number(item.reward_amount))}</td>
                  <td style={cellStyle}>
                    <span
                      style={{
                        ...statusStyle(item.status),
                        padding: '5px 9px',
                        borderRadius: 20,
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.status}
                    </span>
                  </td>
                  <td style={cellStyle}>
                    {item.qualified_subscription_id || '—'}
                  </td>
                  <td style={cellStyle}>{dateText(item.created_at)}</td>
                  <td style={cellStyle}>{dateText(item.rewarded_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <p style={{ color: '#667085', fontSize: 12, marginTop: 12 }}>
        Referral rewards और status database payment triggers द्वारा नियंत्रित
        होते हैं। इस स्क्रीन से कोई reward manually credit नहीं किया जाता।
      </p>
    </div>
  );
}

const cellStyle: React.CSSProperties = {
  padding: 12,
  borderBottom: '1px solid #eaecf0',
  verticalAlign: 'top',
};
