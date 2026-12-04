import { useEffect, useState } from 'react';
import { supabase } from './lib/supabaseclient';

const card: React.CSSProperties = {
  background: '#fff',
  border: '1px solid #deded8',
  borderRadius: 12,
  padding: 16,
  marginBottom: 14,
};

const btn: React.CSSProperties = {
  padding: '10px 16px',
  border: 0,
  borderRadius: 7,
  color: '#fff',
  cursor: 'pointer',
  fontWeight: 600,
};

export default function AdminVacationRequests() {
  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState('');
  const [filter, setFilter] = useState('all');
  const [message, setMessage] = useState('');

  async function loadRequests() {
    if (!supabase) {
      setMessage('Supabase कनेक्शन उपलब्ध नहीं है।');
      setLoading(false);
      return;
    }

    setLoading(true);
    setMessage('');

    try {
      const { data: rows, error } = await supabase
        .from('vacation_requests')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      const list = rows || [];

      if (!list.length) {
        setRequests([]);
        setLoading(false);
        return;
      }

      const subscriptionIds = [
        ...new Set(list.map((r: any) => r.subscription_id).filter(Boolean)),
      ];

      const { data: subscriptions, error: subError } = await supabase
        .from('subscriptions')
        .select('*')
        .in('id', subscriptionIds);

      if (subError) throw subError;

      const subs = subscriptions || [];
      const householdIds = [
        ...new Set(subs.map((s: any) => s.household_id).filter(Boolean)),
      ];
      const childIds = [
        ...new Set(subs.map((s: any) => s.child_id).filter(Boolean)),
      ];
      const recipientIds = [
        ...new Set(subs.map((s: any) => s.recipient_id).filter(Boolean)),
      ];

      let households: any[] = [];
      let children: any[] = [];
      let recipients: any[] = [];
      let profiles: any[] = [];
      let plans: any[] = [];

      if (householdIds.length) {
        const result = await supabase
          .from('households')
          .select('id,parent_user_id,household_name')
          .in('id', householdIds);

        if (result.error) throw result.error;
        households = result.data || [];
      }

      const parentIds = [
        ...new Set(
          households.map((h: any) => h.parent_user_id).filter(Boolean)
        ),
      ];

      const results = await Promise.all([
        childIds.length
          ? supabase
              .from('children')
              .select('id,child_name,school_name')
              .in('id', childIds)
          : Promise.resolve({ data: [], error: null }),

        recipientIds.length
          ? supabase
              .from('household_recipients')
              .select('id,full_name,relationship')
              .in('id', recipientIds)
          : Promise.resolve({ data: [], error: null }),

        parentIds.length
          ? supabase
              .from('profiles')
              .select('id,full_name,phone')
              .in('id', parentIds)
          : Promise.resolve({ data: [], error: null }),

        supabase.from('plans').select('id,plan_name,category,price'),
      ]);

      for (const result of results) {
        if (result.error) throw result.error;
      }

      children = results[0].data || [];
      recipients = results[1].data || [];
      profiles = results[2].data || [];
      plans = results[3].data || [];

      const enriched = list.map((request: any) => {
        const subscription = subs.find(
          (s: any) => s.id === request.subscription_id
        );
        const household = households.find(
          (h: any) => h.id === subscription?.household_id
        );
        const child = children.find(
          (c: any) => c.id === subscription?.child_id
        );
        const recipient = recipients.find(
          (r: any) => r.id === subscription?.recipient_id
        );
        const customer = profiles.find(
          (p: any) => p.id === household?.parent_user_id
        );
        const plan = plans.find((p: any) => p.id === subscription?.plan_id);

        return {
          ...request,
          subscription,
          household,
          child,
          recipient,
          customer,
          plan,
        };
      });

      setRequests(enriched);
    } catch (error: any) {
      setMessage('Requests लोड नहीं हुईं: ' + error.message);
      setRequests([]);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadRequests();
  }, []);

  async function updateStatus(id: string, status: 'approved' | 'rejected') {
    if (!supabase || updatingId) return;

    const request = requests.find((r) => r.id === id);

    if (!request || request.status !== 'pending') {
      setMessage('यह Request पहले ही Process हो चुकी है। Refresh करके जाँचें।');
      return;
    }

    const confirmed = window.confirm(
      status === 'approved'
        ? 'क्या आप इस छुट्टी की Request को Approve करना चाहते हैं?'
        : 'क्या आप इस छुट्टी की Request को Reject करना चाहते हैं?'
    );

    if (!confirmed) return;

    setUpdatingId(id);
    setMessage('');

    try {
      const { data: auth } = await supabase.auth.getUser();

      const { data, error } = await supabase
        .from('vacation_requests')
        .update({
          status,
          reviewed_by: auth.user?.id || null,
        })
        .eq('id', id)
        .eq('status', 'pending')
        .select('id')
        .maybeSingle();

      if (error) throw error;
      if (!data) throw new Error('यह Request पहले ही अपडेट हो चुकी है।');

      setMessage(
        status === 'approved'
          ? 'छुट्टी की Request सफलतापूर्वक Approve हो गई।'
          : 'छुट्टी की Request Reject कर दी गई।'
      );

      await loadRequests();
    } catch (error: any) {
      setMessage('Update नहीं हुआ: ' + error.message);
    }

    setUpdatingId('');
  }

  const visible = requests.filter(
    (r) => filter === 'all' || r.status === filter
  );

  const pending = requests.filter((r) => r.status === 'pending').length;

  function formatDate(value: string) {
    if (!value) return '-';
    return new Date(value + 'T00:00:00').toLocaleDateString('en-IN');
  }

  return (
    <section
      style={{
        marginTop: 25,
        padding: 18,
        border: '1px solid #deded8',
        borderRadius: 14,
        background: '#f8f8f4',
        color: '#26352d',
      }}
    >
      <h2>🏖️ Vacation Requests Management</h2>
      <p>ग्राहकों की छुट्टी की Requests देखें और Approve या Reject करें।</p>

      <div
        style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}
      >
        <div style={{ ...card, flex: '1 1 130px', margin: 0 }}>
          <strong>Total Requests</strong>
          <h2>{requests.length}</h2>
        </div>
        <div style={{ ...card, flex: '1 1 130px', margin: 0 }}>
          <strong>Pending Requests</strong>
          <h2 style={{ color: '#b7791f' }}>{pending}</h2>
        </div>
      </div>

      <div
        style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}
      >
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          style={{ padding: 10, borderRadius: 7 }}
        >
          <option value="all">सभी Requests</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>

        <button
          onClick={loadRequests}
          disabled={loading}
          style={{ ...btn, background: '#1e563f' }}
        >
          ↻ Refresh
        </button>
      </div>

      {message && (
        <p
          style={{
            padding: 12,
            background: '#edf2ed',
            borderRadius: 8,
            overflowWrap: 'anywhere',
          }}
        >
          {message}
        </p>
      )}

      {loading && <p>Requests लोड हो रही हैं...</p>}

      {!loading && visible.length === 0 && (
        <p>इस Filter में कोई Request उपलब्ध नहीं है।</p>
      )}

      {!loading &&
        visible.map((r) => {
          const memberName =
            r.child?.child_name ||
            r.recipient?.full_name ||
            'Member की जानकारी उपलब्ध नहीं';

          const statusColor =
            r.status === 'approved'
              ? '#168447'
              : r.status === 'rejected'
              ? '#c62828'
              : '#b7791f';

          return (
            <div key={r.id} style={card}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <h3 style={{ marginTop: 0 }}>{memberName}</h3>
                <strong
                  style={{ color: statusColor, textTransform: 'uppercase' }}
                >
                  {r.status || 'Unknown'}
                </strong>
              </div>

              <p>
                <strong>ग्राहक:</strong>{' '}
                {r.customer?.full_name || r.household?.household_name || '-'}
              </p>
              <p>
                <strong>मोबाइल:</strong> {r.customer?.phone || '-'}
              </p>

              {r.child?.school_name && (
                <p>
                  <strong>स्कूल:</strong> {r.child.school_name}
                </p>
              )}

              {r.recipient?.relationship && (
                <p>
                  <strong>Relationship:</strong> {r.recipient.relationship}
                </p>
              )}

              <hr />

              <p>
                <strong>Service:</strong> {r.subscription?.service_type || '-'}
              </p>
              <p>
                <strong>Plan:</strong> {r.plan?.plan_name || '-'}
              </p>
              <p>
                <strong>Subscription ID:</strong> {r.subscription_id}
              </p>
              <p>
                <strong>छुट्टी शुरू:</strong> {formatDate(r.from_date)}
              </p>
              <p>
                <strong>छुट्टी समाप्त:</strong> {formatDate(r.to_date)}
              </p>
              <p>
                <strong>कारण:</strong> {r.reason || 'कारण नहीं बताया गया'}
              </p>
              <p>
                <strong>Request Date:</strong>{' '}
                {r.created_at
                  ? new Date(r.created_at).toLocaleString('en-IN')
                  : '-'}
              </p>

              {r.status === 'pending' && (
                <div
                  style={{
                    display: 'flex',
                    gap: 10,
                    flexWrap: 'wrap',
                    marginTop: 14,
                  }}
                >
                  <button
                    disabled={updatingId === r.id}
                    onClick={() => updateStatus(r.id, 'approved')}
                    style={{
                      ...btn,
                      background: '#168447',
                      opacity: updatingId === r.id ? 0.6 : 1,
                    }}
                  >
                    {updatingId === r.id ? 'Updating...' : '✓ Approve Request'}
                  </button>

                  <button
                    disabled={updatingId === r.id}
                    onClick={() => updateStatus(r.id, 'rejected')}
                    style={{
                      ...btn,
                      background: '#c62828',
                      opacity: updatingId === r.id ? 0.6 : 1,
                    }}
                  >
                    ✕ Reject Request
                  </button>
                </div>
              )}
            </div>
          );
        })}
    </section>
  );
}
