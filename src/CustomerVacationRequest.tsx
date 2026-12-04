import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { supabase } from './lib/supabaseclient';

type Subscription = {
  id: string;
  start_date: string;
  end_date: string;
  status: string;
};

const today = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

const formatDate = (value: string) => {
  if (!value) return '—';
  return new Date(value + 'T00:00:00+05:30').toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

export default function CustomerVacationRequest({ user }: { user: any }) {
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [subscriptionId, setSubscriptionId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase || !user?.id) {
      setMessage('Customer Login या Database Connection उपलब्ध नहीं है।');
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
        setRequests([]);
        setMessage('आपके खाते की Household जानकारी उपलब्ध नहीं है।');
        return;
      }

      const { data: subscriptionData, error: subscriptionError } =
        await supabase
          .from('subscriptions')
          .select('id, start_date, end_date, status')
          .eq('household_id', household.id)
          .in('status', ['active', 'pending'])
          .order('created_at', { ascending: false });

      if (subscriptionError) throw subscriptionError;

      const subscriptionList = (subscriptionData || []) as Subscription[];
      const subscriptionIds = subscriptionList.map((item) => item.id);

      let requestData: any[] = [];

      if (subscriptionIds.length > 0) {
        const { data, error } = await supabase
          .from('vacation_requests')
          .select(
            'id, subscription_id, from_date, to_date, reason, status, created_at'
          )
          .in('subscription_id', subscriptionIds)
          .order('created_at', { ascending: false });

        if (error) throw error;
        requestData = data || [];
      }

      setSubscriptions(subscriptionList);
      setRequests(requestData);

      setSubscriptionId((current) =>
        subscriptionList.some((item) => item.id === current) ? current : ''
      );
    } catch (error: any) {
      setMessage('जानकारी लोड नहीं हुई: ' + error.message);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedSubscription = subscriptions.find(
    (item) => item.id === subscriptionId
  );

  async function submitRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');

    if (!supabase || !selectedSubscription || !fromDate || !toDate) {
      setMessage('कृपया Subscription और दोनों तारीखें चुनें।');
      return;
    }

    if (fromDate < today()) {
      setMessage('बीती हुई तारीख के लिए छुट्टी की रिक्वेस्ट नहीं भेज सकते।');
      return;
    }

    if (toDate < fromDate) {
      setMessage(
        'छुट्टी की अंतिम तारीख, शुरू होने की तारीख से पहले नहीं हो सकती।'
      );
      return;
    }

    if (
      fromDate < selectedSubscription.start_date ||
      toDate > selectedSubscription.end_date
    ) {
      setMessage('छुट्टी की तारीख Subscription की अवधि के अंदर रखें।');
      return;
    }

    const overlappingRequest = requests.find((request) => {
      const activeRequest =
        request.subscription_id === subscriptionId &&
        ['pending', 'approved'].includes(String(request.status).toLowerCase());

      const overlaps =
        fromDate <= request.to_date && toDate >= request.from_date;

      return activeRequest && overlaps;
    });

    if (overlappingRequest) {
      setMessage(
        'इस अवधि में पहले से Pending या Approved छुट्टी की रिक्वेस्ट मौजूद है।'
      );
      return;
    }

    setSaving(true);

    try {
      const { error } = await supabase.from('vacation_requests').insert({
        subscription_id: subscriptionId,
        from_date: fromDate,
        to_date: toDate,
        reason: reason.trim() || null,
        status: 'pending',
      });

      if (error) throw error;

      setMessage(
        'आपकी छुट्टी की रिक्वेस्ट Admin को भेज दी गई है। Approval के बाद ही छुट्टी लागू होगी।'
      );

      setFromDate('');
      setToDate('');
      setReason('');

      await loadData();
    } catch (error: any) {
      setMessage('रिक्वेस्ट भेजने में समस्या हुई: ' + error.message);
    } finally {
      setSaving(false);
    }
  }

  const statusLabel: Record<string, string> = {
    pending: 'जाँच बाकी है',
    approved: 'स्वीकृत',
    rejected: 'अस्वीकृत',
  };

  return (
    <section style={styles.container}>
      <h2 style={styles.title}>🏖️ Lunch Pause / छुट्टी की रिक्वेस्ट</h2>

      <p style={styles.description}>
        बच्चे की स्कूल छुट्टी या बाहर जाने के दौरान कुछ दिनों के लिए लंच रोकने
        की रिक्वेस्ट भेजें। Admin की मंजूरी के बाद ही छुट्टी लागू होगी।
      </p>

      <button
        type="button"
        onClick={() => void loadData()}
        disabled={loading || saving}
        style={styles.refresh}
      >
        {loading ? 'लोड हो रहा है...' : '↻ Refresh'}
      </button>

      {loading && <p>जानकारी लोड हो रही है...</p>}

      {!loading && subscriptions.length === 0 && (
        <p style={styles.notice}>
          कोई Active या Pending Subscription उपलब्ध नहीं है।
        </p>
      )}

      {!loading && subscriptions.length > 0 && (
        <form onSubmit={submitRequest}>
          <label style={styles.label}>Subscription चुनें *</label>

          <select
            value={subscriptionId}
            onChange={(event) => {
              setSubscriptionId(event.target.value);
              setFromDate('');
              setToDate('');
            }}
            required
            style={styles.input}
          >
            <option value="">Subscription चुनें</option>
            {subscriptions.map((subscription) => (
              <option key={subscription.id} value={subscription.id}>
                {formatDate(subscription.start_date)} से{' '}
                {formatDate(subscription.end_date)} ({subscription.status})
              </option>
            ))}
          </select>

          {selectedSubscription && (
            <div style={styles.period}>
              <strong>Subscription की अवधि</strong>
              <p>
                {formatDate(selectedSubscription.start_date)} –{' '}
                {formatDate(selectedSubscription.end_date)}
              </p>
            </div>
          )}

          <label style={styles.label}>छुट्टी शुरू होने की तारीख *</label>
          <input
            type="date"
            value={fromDate}
            min={
              selectedSubscription
                ? selectedSubscription.start_date > today()
                  ? selectedSubscription.start_date
                  : today()
                : today()
            }
            max={selectedSubscription?.end_date}
            onChange={(event) => {
              setFromDate(event.target.value);
              if (toDate && event.target.value > toDate) setToDate('');
            }}
            required
            disabled={!selectedSubscription}
            style={styles.input}
          />

          <label style={styles.label}>छुट्टी समाप्त होने की तारीख *</label>
          <input
            type="date"
            value={toDate}
            min={fromDate || today()}
            max={selectedSubscription?.end_date}
            onChange={(event) => setToDate(event.target.value)}
            required
            disabled={!selectedSubscription || !fromDate}
            style={styles.input}
          />

          <label style={styles.label}>छुट्टी का कारण (वैकल्पिक)</label>
          <textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="जैसे: स्कूल की छुट्टी, बाहर जाना आदि"
            rows={3}
            maxLength={500}
            style={styles.input}
          />

          <button
            type="submit"
            disabled={saving || !selectedSubscription}
            style={styles.submit}
          >
            {saving ? 'रिक्वेस्ट भेज रहे हैं...' : 'छुट्टी की रिक्वेस्ट भेजें'}
          </button>
        </form>
      )}

      {message && (
        <p role="status" style={styles.message}>
          {message}
        </p>
      )}

      {requests.length > 0 && (
        <div style={styles.history}>
          <h3 style={styles.historyTitle}>आपकी छुट्टी की रिक्वेस्ट</h3>

          {requests.map((request) => (
            <div key={request.id} style={styles.requestCard}>
              <p>
                <strong>शुरू:</strong> {formatDate(request.from_date)}
              </p>
              <p>
                <strong>समाप्त:</strong> {formatDate(request.to_date)}
              </p>
              <p>
                <strong>कारण:</strong> {request.reason || 'नहीं बताया गया'}
              </p>
              <p>
                <strong>स्टेटस:</strong>{' '}
                {statusLabel[request.status] || request.status}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    marginTop: 25,
    padding: 18,
    background: '#fffaf2',
    border: '1px solid #eadfce',
    borderRadius: 14,
    color: '#263d32',
  },
  title: { marginTop: 0, color: '#174b38' },
  description: { color: '#64736b', lineHeight: 1.6 },
  label: {
    display: 'block',
    marginTop: 14,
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
  },
  period: {
    padding: 12,
    marginBottom: 10,
    background: '#f0f5ed',
    borderRadius: 9,
    color: '#315b3c',
  },
  refresh: {
    padding: '9px 13px',
    marginBottom: 12,
    border: '1px solid #174b38',
    borderRadius: 8,
    background: '#fff',
    color: '#174b38',
    cursor: 'pointer',
  },
  submit: {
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
  notice: {
    padding: 12,
    background: '#f5f3eb',
    borderRadius: 8,
    color: '#53645a',
  },
  message: { marginTop: 14, lineHeight: 1.6, color: '#315b3c' },
  history: {
    marginTop: 24,
    borderTop: '1px solid #e5dfd3',
    paddingTop: 12,
  },
  historyTitle: { color: '#174b38' },
  requestCard: {
    padding: 12,
    marginBottom: 10,
    background: '#fff',
    border: '1px solid #e8e3d9',
    borderRadius: 9,
    fontSize: 13,
  },
};
