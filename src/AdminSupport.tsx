import { useCallback, useEffect, useState } from 'react';
import { supabase } from './lib/supabaseclient';

type Ticket = {
  id: string;
  user_id: string;
  customer_email: string | null;
  subject: string;
  category: string;
  message: string;
  status: string;
  admin_reply: string | null;
  created_at: string;
};

const statusOptions = [
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
];

const categoryLabels: Record<string, string> = {
  delivery: 'Delivery Problem',
  payment: 'Payment Problem',
  subscription: 'Subscription Problem',
  food: 'Food / Quality Feedback',
  app: 'App / Technical Problem',
  other: 'Other',
};

export default function AdminSupport() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState('all');
  const [notice, setNotice] = useState('');

  const loadTickets = useCallback(async () => {
    if (!supabase) {
      setNotice('Supabase कनेक्शन नहीं मिला।');
      setLoading(false);
      return;
    }

    setLoading(true);

    let query = supabase
      .from('support_tickets')
      .select(
        'id, user_id, customer_email, subject, category, message, status, admin_reply, created_at'
      )
      .order('created_at', { ascending: false });

    if (filter !== 'all') {
      query = query.eq('status', filter);
    }

    const { data, error } = await query;

    if (error) {
      setNotice(
        'Support Tickets लोड नहीं हुईं। Database Setup के बाद यह सुविधा शुरू होगी।'
      );
    } else {
      const rows = (data || []) as Ticket[];
      setTickets(rows);

      setReplyDrafts((previous) => {
        const next = { ...previous };
        rows.forEach((ticket) => {
          if (next[ticket.id] === undefined) {
            next[ticket.id] = ticket.admin_reply || '';
          }
        });
        return next;
      });

      setStatusDrafts((previous) => {
        const next = { ...previous };
        rows.forEach((ticket) => {
          next[ticket.id] = ticket.status;
        });
        return next;
      });
    }

    setLoading(false);
  }, [filter]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  async function saveTicket(ticket: Ticket) {
    if (!supabase) return;

    const reply = (replyDrafts[ticket.id] ?? '').trim();
    const status = statusDrafts[ticket.id] || ticket.status;

    setSavingId(ticket.id);
    setNotice('');

    const { error } = await supabase
      .from('support_tickets')
      .update({
        admin_reply: reply || null,
        status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', ticket.id);

    if (error) {
      setNotice('Update नहीं हुआ: ' + error.message);
    } else {
      setNotice('Customer Support Ticket अपडेट हो गई।');
      await loadTickets();
    }

    setSavingId(null);
  }

  const countOpen = tickets.filter((ticket) => ticket.status === 'open').length;
  const countProgress = tickets.filter(
    (ticket) => ticket.status === 'in_progress'
  ).length;
  const countResolved = tickets.filter(
    (ticket) => ticket.status === 'resolved'
  ).length;

  return (
    <section
      style={{
        background: '#fff',
        border: '1px solid #e2e8e2',
        borderRadius: 15,
        padding: 20,
        marginTop: 16,
      }}
    >
      <h2 style={{ color: '#174b38', marginTop: 0 }}>
        🎧 Customer Support Center
      </h2>

      <p style={{ color: '#65736b', lineHeight: 1.6 }}>
        Customer की शिकायतें पढ़ें, जवाब दें और समाधान का Status अपडेट करें।
      </p>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(115px, 1fr))',
          gap: 10,
          margin: '16px 0',
        }}
      >
        {[
          { label: 'Open', value: countOpen },
          { label: 'In Progress', value: countProgress },
          { label: 'Resolved', value: countResolved },
        ].map((item) => (
          <div
            key={item.label}
            style={{
              padding: 14,
              background: '#f4f6f1',
              borderRadius: 10,
            }}
          >
            <div style={{ color: '#65736b', fontSize: 12 }}>{item.label}</div>
            <strong style={{ fontSize: 25, color: '#174b38' }}>
              {item.value}
            </strong>
          </div>
        ))}
      </div>

      <div
        style={{
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          flexWrap: 'wrap',
          marginBottom: 16,
        }}
      >
        <select
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          style={{
            flex: '1 1 170px',
            padding: 11,
            border: '1px solid #d5ddd5',
            borderRadius: 8,
          }}
        >
          <option value="all">All Tickets</option>
          {statusOptions.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => void loadTickets()}
          disabled={loading}
          style={{
            padding: 11,
            background: '#174b38',
            color: '#fff',
            border: 0,
            borderRadius: 8,
            cursor: 'pointer',
          }}
        >
          ↻ Refresh
        </button>
      </div>

      {notice && (
        <p
          role="status"
          style={{
            background: '#f2eee2',
            padding: 12,
            borderRadius: 8,
            overflowWrap: 'anywhere',
          }}
        >
          {notice}
        </p>
      )}

      {loading ? (
        <p>Tickets लोड हो रही हैं...</p>
      ) : tickets.length === 0 ? (
        <p style={{ color: '#65736b' }}>
          इस Filter में कोई Support Ticket नहीं मिली।
        </p>
      ) : (
        <div style={{ display: 'grid', gap: 15 }}>
          {tickets.map((ticket) => (
            <article
              key={ticket.id}
              style={{
                border: '1px solid #e4e9e3',
                borderRadius: 12,
                padding: 16,
                overflowWrap: 'anywhere',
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
                <strong style={{ color: '#174b38', fontSize: 17 }}>
                  {ticket.subject}
                </strong>
                <span style={{ fontSize: 12, color: '#65736b' }}>
                  {new Date(ticket.created_at).toLocaleString('en-IN')}
                </span>
              </div>

              <p style={{ fontSize: 13, color: '#65736b' }}>
                Customer: {ticket.customer_email || ticket.user_id}
                <br />
                Category: {categoryLabels[ticket.category] || ticket.category}
              </p>

              <div
                style={{
                  background: '#f7f7f2',
                  padding: 13,
                  borderRadius: 9,
                  whiteSpace: 'pre-wrap',
                  lineHeight: 1.6,
                }}
              >
                {ticket.message}
              </div>

              <label
                style={{
                  display: 'block',
                  fontWeight: 700,
                  marginTop: 16,
                }}
              >
                Status
              </label>

              <select
                value={statusDrafts[ticket.id] || ticket.status}
                onChange={(event) =>
                  setStatusDrafts((previous) => ({
                    ...previous,
                    [ticket.id]: event.target.value,
                  }))
                }
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: 11,
                  marginTop: 7,
                  border: '1px solid #d5ddd5',
                  borderRadius: 8,
                }}
              >
                {statusOptions.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>

              <label
                style={{
                  display: 'block',
                  fontWeight: 700,
                  marginTop: 15,
                }}
              >
                Admin Reply
              </label>

              <textarea
                rows={4}
                maxLength={2000}
                value={replyDrafts[ticket.id] ?? ''}
                onChange={(event) =>
                  setReplyDrafts((previous) => ({
                    ...previous,
                    [ticket.id]: event.target.value,
                  }))
                }
                placeholder="Customer को जवाब लिखें..."
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: 12,
                  marginTop: 7,
                  border: '1px solid #d5ddd5',
                  borderRadius: 8,
                  resize: 'vertical',
                }}
              />

              <button
                type="button"
                disabled={savingId === ticket.id}
                onClick={() => void saveTicket(ticket)}
                style={{
                  marginTop: 10,
                  padding: '11px 17px',
                  background: '#174b38',
                  color: '#fff',
                  border: 0,
                  borderRadius: 8,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {savingId === ticket.id ? 'Saving...' : 'Save Reply & Status'}
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
