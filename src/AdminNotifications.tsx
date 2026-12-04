import { useEffect, useState } from 'react';
import { supabase } from './lib/supabaseclient';

type Customer = {
  id: string;
  name: string;
  phone?: string;
};

export default function AdminNotifications() {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [type, setType] = useState('general');
  const [audience, setAudience] = useState('all_customers');

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomers, setSelectedCustomers] = useState<string[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');

  const [busy, setBusy] = useState(false);
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (audience === 'specific_customer' || audience === 'multiple_customers') {
      loadCustomers();
    }
  }, [audience]);

  async function loadCustomers() {
    if (!supabase) {
      setNotice('Supabase कनेक्शन उपलब्ध नहीं है।');
      return;
    }

    setLoadingCustomers(true);
    setNotice('');

    try {
      const { data, error } = await supabase.rpc(
        'admin_get_notification_customers'
      );

      if (error) throw error;

      const formattedCustomers: Customer[] = (data || []).map((item: any) => ({
        id: item.customer_id,
        name: item.customer_name || 'Unnamed Customer',
        phone: item.phone || '',
      }));

      setCustomers(formattedCustomers);
    } catch (error: any) {
      setNotice(error?.message || 'Customer List लोड नहीं हो सकी।');
    } finally {
      setLoadingCustomers(false);
    }
  }

  function toggleCustomer(customerId: string) {
    setSelectedCustomers((previous) =>
      previous.includes(customerId)
        ? previous.filter((id) => id !== customerId)
        : [...previous, customerId]
    );
  }

  async function sendNotification() {
    if (!title.trim() || !message.trim()) {
      setNotice('Title और Message दोनों भरें।');
      return;
    }

    if (!supabase) {
      setNotice('Supabase कनेक्शन उपलब्ध नहीं है।');
      return;
    }

    if (audience === 'specific_customer' && selectedCustomers.length !== 1) {
      setNotice('कृपया एक Customer चुनें।');
      return;
    }

    if (audience === 'multiple_customers' && selectedCustomers.length === 0) {
      setNotice('कृपया कम से कम एक Customer चुनें।');
      return;
    }

    setBusy(true);
    setNotice('');

    try {
      const customerIds =
        audience === 'specific_customer' || audience === 'multiple_customers'
          ? selectedCustomers
          : [];

      const { data, error } = await supabase.rpc('admin_send_notification', {
        p_title: title.trim(),
        p_message: message.trim(),
        p_type: type,
        p_audience: audience,
        p_customer_ids: customerIds,
      });

      if (error) throw error;

      setNotice(`सफलता! ${data} Customer(s) को Notification भेज दिया गया।`);

      setTitle('');
      setMessage('');
      setSelectedCustomers([]);
      setCustomerSearch('');
    } catch (error: any) {
      setNotice(error?.message || 'Notification भेजने में समस्या हुई।');
    } finally {
      setBusy(false);
    }
  }

  const filteredCustomers = customers.filter((customer) => {
    const search = customerSearch.toLowerCase();

    return (
      customer.name.toLowerCase().includes(search) ||
      (customer.phone || '').toLowerCase().includes(search)
    );
  });

  return (
    <section
      style={{
        background: '#fffdf7',
        border: '1px solid #e5dfd1',
        borderRadius: 14,
        padding: 20,
        marginBottom: 20,
      }}
    >
      <h2 style={{ color: '#234b36', marginTop: 0 }}>Customer Notifications</h2>

      <p>Customers को ऐप के अंदर सूचना भेजें।</p>

      <label>Notification Title</label>
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="जैसे: Holiday Update"
        maxLength={100}
        style={inputStyle}
      />

      <label>Message</label>
      <textarea
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder="अपना संदेश लिखें..."
        rows={4}
        maxLength={1000}
        style={inputStyle}
      />

      <label>Notification Type</label>
      <select
        value={type}
        onChange={(e) => setType(e.target.value)}
        style={inputStyle}
      >
        <option value="general">General</option>
        <option value="subscription">Subscription</option>
        <option value="payment">Payment</option>
        <option value="delivery">Delivery</option>
        <option value="holiday">Holiday</option>
        <option value="offer">Offer</option>
      </select>

      <label>Send To</label>
      <select
        value={audience}
        onChange={(e) => {
          setAudience(e.target.value);
          setSelectedCustomers([]);
          setCustomerSearch('');
          setNotice('');
        }}
        style={inputStyle}
      >
        <option value="all_customers">All Customers</option>
        <option value="specific_customer">Specific Customer</option>
        <option value="multiple_customers">Multiple Customers</option>
        <option value="kids_customers">Kids Tiffin Customers</option>
        <option value="breakfast_customers">Breakfast Customers</option>
      </select>

      {(audience === 'specific_customer' ||
        audience === 'multiple_customers') && (
        <>
          <label>
            {audience === 'specific_customer'
              ? 'Select One Customer'
              : 'Select Multiple Customers'}
          </label>

          <input
            value={customerSearch}
            onChange={(e) => setCustomerSearch(e.target.value)}
            placeholder="नाम या मोबाइल नंबर से खोजें..."
            style={inputStyle}
          />

          {loadingCustomers ? (
            <p>Customers लोड हो रहे हैं...</p>
          ) : (
            <div
              style={{
                border: '1px solid #d8d2c5',
                borderRadius: 8,
                background: 'white',
                maxHeight: 240,
                overflowY: 'auto',
                marginBottom: 14,
              }}
            >
              {filteredCustomers.length === 0 ? (
                <p style={{ padding: 12 }}>कोई Customer नहीं मिला।</p>
              ) : (
                filteredCustomers.map((customer) => {
                  const checked = selectedCustomers.includes(customer.id);

                  return (
                    <label
                      key={customer.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: 12,
                        borderBottom: '1px solid #eee8dc',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type={
                          audience === 'specific_customer'
                            ? 'radio'
                            : 'checkbox'
                        }
                        name="notification_customer"
                        checked={checked}
                        onChange={() => {
                          if (audience === 'specific_customer') {
                            setSelectedCustomers([customer.id]);
                          } else {
                            toggleCustomer(customer.id);
                          }
                        }}
                      />

                      <span>
                        <strong>{customer.name}</strong>
                        {customer.phone && (
                          <span
                            style={{
                              display: 'block',
                              color: '#777',
                              fontSize: 13,
                            }}
                          >
                            {customer.phone}
                          </span>
                        )}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          )}

          <p style={{ color: '#28563d', fontWeight: 600 }}>
            Selected Customers: {selectedCustomers.length}
          </p>
        </>
      )}

      {audience === 'kids_customers' && (
        <p style={{ color: '#28563d' }}>
          Active और Pending Kids Tiffin Customers को भेजा जाएगा।
        </p>
      )}

      {audience === 'breakfast_customers' && (
        <p style={{ color: '#28563d' }}>
          Active और Pending Breakfast Customers को भेजा जाएगा।
        </p>
      )}

      {audience === 'all_customers' && (
        <p style={{ color: '#28563d' }}>
          सभी Customer Accounts को Notification भेजा जाएगा।
        </p>
      )}

      <button
        onClick={sendNotification}
        disabled={busy || loadingCustomers}
        style={{
          background: '#28563d',
          color: 'white',
          border: 0,
          borderRadius: 8,
          padding: '12px 20px',
          marginTop: 12,
          cursor: busy ? 'wait' : 'pointer',
          opacity: busy || loadingCustomers ? 0.7 : 1,
        }}
      >
        {busy ? 'Sending...' : 'Send Notification'}
      </button>

      {notice && (
        <p
          style={{
            marginTop: 12,
            color: notice.startsWith('सफलता') ? '#28563d' : '#b42318',
            fontWeight: 500,
          }}
        >
          {notice}
        </p>
      )}
    </section>
  );
}

const inputStyle: React.CSSProperties = {
  display: 'block',
  width: '100%',
  boxSizing: 'border-box',
  padding: 11,
  margin: '7px 0 14px',
  border: '1px solid #d8d2c5',
  borderRadius: 8,
  background: 'white',
  fontSize: 14,
};
