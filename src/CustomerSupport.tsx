import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { supabase } from './lib/supabaseclient';

type Ticket = {
  id: string;
  subject: string;
  category: string;
  message: string;
  status: string;
  admin_reply?: string | null;
  created_at: string;
};

const categories = [
  { value: 'delivery', label: 'Delivery Problem' },
  { value: 'payment', label: 'Payment Problem' },
  { value: 'subscription', label: 'Subscription Problem' },
  { value: 'food', label: 'Food / Quality Feedback' },
  { value: 'app', label: 'App / Technical Problem' },
  { value: 'other', label: 'Other' },
];

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: 12,
  margin: '7px 0 15px',
  border: '1px solid #d8ded7',
  borderRadius: 8,
  fontSize: 15,
};

export default function CustomerSupport({ user }: { user: any }) {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('delivery');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const loadTickets = useCallback(async () => {
    if (!supabase || !user?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);

    const { data, error } = await supabase
      .from('support_tickets')
      .select('id, subject, category, message, status, admin_reply, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      setNotice(
        'Support History अभी उपलब्ध नहीं है। Database Setup के बाद यह सुविधा शुरू होगी।'
      );
    } else {
      setTickets((data || []) as Ticket[]);
    }

    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  async function submitTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!supabase || !user?.id) {
      setNotice('आपका Login Session उपलब्ध नहीं है। दोबारा Login करें।');
      return;
    }

    if (subject.trim().length < 4) {
      setNotice('कृपया विषय कम से कम 4 अक्षरों में लिखें।');
      return;
    }

    if (message.trim().length < 10) {
      setNotice('कृपया अपनी समस्या कम से कम 10 अक्षरों में समझाएँ।');
      return;
    }

    setSaving(true);
    setNotice('');

    const { error } = await supabase.from('support_tickets').insert({
      user_id: user.id,
      customer_email: user.email || null,
      subject: subject.trim(),
      category,
      message: message.trim(),
      status: 'open',
    });

    if (error) {
      setNotice('Ticket दर्ज नहीं हुई: ' + error.message);
    } else {
      setNotice('आपकी शिकायत सफलतापूर्वक दर्ज हो गई है। धन्यवाद!');
      setSubject('');
      setMessage('');
      await loadTickets();
    }

    setSaving(false);
  }

  function statusLabel(status: string) {
    const labels: Record<string, string> = {
      open: 'नई शिकायत',
      in_progress: 'काम चल रहा है',
      resolved: 'समाधान हो गया',
      closed: 'बंद',
    };

    return labels[status] || status;
  }

  function categoryLabel(value: string) {
    return categories.find((item) => item.value === value)?.label || value;
  }

  return (
    <section
      style={{
        marginTop: 22,
        padding: 20,
        border: '1px solid #e5e1d6',
        borderRadius: 15,
        background: '#fff',
      }}
    >
      <h2 style={{ color: '#174b38', marginTop: 0 }}>
        🎧 Help & Customer Support
      </h2>

      <p style={{ color: '#65736b', lineHeight: 1.6 }}>
        Delivery, Payment, Subscription या Food से संबंधित कोई समस्या हो तो यहाँ
        शिकायत दर्ज करें।
      </p>

      <form onSubmit={(event) => void submitTicket(event)}>
        <label>समस्या का प्रकार *</label>
        <select
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          style={inputStyle}
        >
          {categories.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>

        <label>समस्या का विषय *</label>
        <input
          required
          minLength={4}
          maxLength={120}
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
          placeholder="जैसे आज की Delivery नहीं मिली"
          style={inputStyle}
        />

        <label>पूरी जानकारी *</label>
        <textarea
          required
          minLength={10}
          maxLength={2000}
          rows={5}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="कृपया अपनी समस्या विस्तार से लिखें..."
          style={{ ...inputStyle, resize: 'vertical' }}
        />

        <button
          type="submit"
          disabled={saving}
          style={{
            width: '100%',
            padding: 13,
            background: '#174b38',
            color: '#fff',
            border: 0,
            borderRadius: 9,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          {saving ? 'Ticket दर्ज हो रही है...' : 'शिकायत दर्ज करें'}
        </button>
      </form>

      {notice && (
        <p
          role="status"
          style={{
            padding: 12,
            background: '#f2eee2',
            borderRadius: 8,
            lineHeight: 1.5,
            overflowWrap: 'anywhere',
          }}
        >
          {notice}
        </p>
      )}

      <div style={{ marginTop: 25 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <h3 style={{ margin: 0, color: '#174b38' }}>मेरी शिकायतें</h3>

          <button
            type="button"
            onClick={() => void loadTickets()}
            disabled={loading}
            style={{
              padding: '8px 12px',
              borderRadius: 8,
              border: '1px solid #174b38',
              background: '#fff',
              color: '#174b38',
              cursor: 'pointer',
            }}
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <p>शिकायतें लोड हो रही हैं...</p>
        ) : tickets.length === 0 ? (
          <p style={{ color: '#65736b' }}>अभी कोई शिकायत दर्ज नहीं है।</p>
        ) : (
          <div style={{ display: 'grid', gap: 12, marginTop: 14 }}>
            {tickets.map((ticket) => (
              <article
                key={ticket.id}
                style={{
                  padding: 15,
                  border: '1px solid #e5e9e3',
                  borderRadius: 10,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <strong style={{ color: '#174b38' }}>{ticket.subject}</strong>

                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color:
                        ticket.status === 'resolved'
                          ? '#168447'
                          : ticket.status === 'open'
                          ? '#b66b25'
                          : '#53645a',
                    }}
                  >
                    {statusLabel(ticket.status)}
                  </span>
                </div>

                <p style={{ fontSize: 12, color: '#65736b' }}>
                  {categoryLabel(ticket.category)} •{' '}
                  {new Date(ticket.created_at).toLocaleString('en-IN')}
                </p>

                <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
                  {ticket.message}
                </p>

                {ticket.admin_reply && (
                  <div
                    style={{
                      padding: 12,
                      background: '#f2f6f0',
                      borderRadius: 8,
                      marginTop: 10,
                    }}
                  >
                    <strong style={{ color: '#174b38' }}>
                      KANHA BITES Support का जवाब
                    </strong>
                    <p style={{ marginBottom: 0, whiteSpace: 'pre-wrap' }}>
                      {ticket.admin_reply}
                    </p>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>

      <div
        style={{
          marginTop: 18,
          padding: 13,
          background: '#f7f5ee',
          borderRadius: 9,
          color: '#53645a',
          fontSize: 13,
          lineHeight: 1.6,
        }}
      >
        <strong>सीधे संपर्क के लिए:</strong>
        <br />
        फोन: 9116080032
        <br />
        Instagram: @kanhabitesjpr
      </div>
    </section>
  );
}
