import { useEffect, useState } from 'react';
import { supabase } from './lib/supabaseclient';

export default function AdminCustomers() {
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  const formatDate = (value: string | null) => {
    if (!value) return '—';
    const date = new Date(value + 'T00:00:00');
    return Number.isNaN(date.getTime())
      ? value
      : date.toLocaleDateString('en-IN');
  };

  const statusLabel = (status: string) => {
    const labels: Record<string, string> = {
      pending: 'Pending',
      active: 'Active',
      paused: 'Paused',
      expired: 'Expired',
      cancelled: 'Cancelled',
    };
    return labels[status] || status || '—';
  };

  const statusStyle = (status: string) => {
    const styles: Record<string, React.CSSProperties> = {
      active: {
        color: '#166534',
        background: '#dcfce7',
        border: '1px solid #86efac',
      },
      pending: {
        color: '#9a3412',
        background: '#ffedd5',
        border: '1px solid #fdba74',
      },
      paused: {
        color: '#854d0e',
        background: '#fef9c3',
        border: '1px solid #fde047',
      },
      expired: {
        color: '#475569',
        background: '#f1f5f9',
        border: '1px solid #cbd5e1',
      },
      cancelled: {
        color: '#b91c1c',
        background: '#fee2e2',
        border: '1px solid #fca5a5',
      },
    };
    return styles[status] || styles.expired;
  };

  const relationshipLabel = (relationship: string) => {
    const labels: Record<string, string> = {
      self: 'स्वयं',
      wife: 'पत्नी',
      husband: 'पति',
      son: 'बेटा',
      daughter: 'बेटी',
      father: 'पिता',
      mother: 'माता',
      other: 'अन्य',
    };
    return labels[relationship] || relationship || 'अन्य';
  };

  const cardStyle: React.CSSProperties = {
    padding: 12,
    marginTop: 9,
    border: '1px solid #e2e8e2',
    borderRadius: 10,
    background: '#fff',
  };

  const mutedStyle: React.CSSProperties = {
    fontSize: 12,
    color: '#64748b',
    overflowWrap: 'anywhere',
  };

  async function loadCustomers() {
    if (!supabase) {
      setMessage('Supabase कनेक्शन उपलब्ध नहीं है।');
      setLoading(false);
      return;
    }

    setLoading(true);
    setMessage('');

    try {
      const { data: profiles, error: profileError } = await supabase
        .from('profiles')
        .select('id, full_name, phone, role, created_at')
        .eq('role', 'customer')
        .order('created_at', { ascending: false });

      if (profileError) throw profileError;

      const userIds = (profiles || []).map((p: any) => p.id);

      if (userIds.length === 0) {
        setCustomers([]);
        setLoading(false);
        return;
      }

      const { data: households, error: householdError } = await supabase
        .from('households')
        .select('id, parent_user_id, household_name')
        .in('parent_user_id', userIds);

      if (householdError) throw householdError;

      const householdIds = (households || []).map((h: any) => h.id);

      if (householdIds.length === 0) {
        setCustomers(
          (profiles || []).map((profile: any) => ({
            ...profile,
            household: null,
            addresses: [],
            children: [],
            recipients: [],
            subscriptions: [],
          }))
        );
        setLoading(false);
        return;
      }

      const [
        childrenResult,
        recipientsResult,
        addressesResult,
        subscriptionsResult,
        plansResult,
      ] = await Promise.all([
        supabase
          .from('children')
          .select(
            'id, household_id, child_name, date_of_birth, age_group, school_name, class_name, section, roll_number, food_instructions, active'
          )
          .in('household_id', householdIds),

        supabase
          .from('household_recipients')
          .select(
            'id, household_id, full_name, relationship, date_of_birth, age_group, active'
          )
          .in('household_id', householdIds),

        supabase
          .from('delivery_addresses')
          .select(
            'id, household_id, address, landmark, city, pincode, is_primary, verification_status'
          )
          .in('household_id', householdIds),

        supabase
          .from('subscriptions')
          .select(
            'id, household_id, child_id, recipient_id, service_type, plan_id, address_id, start_date, end_date, amount, status'
          )
          .in('household_id', householdIds),

        supabase.from('plans').select('id, plan_name, category, price'),
      ]);

      if (childrenResult.error) throw childrenResult.error;
      if (recipientsResult.error) throw recipientsResult.error;
      if (addressesResult.error) throw addressesResult.error;
      if (subscriptionsResult.error) throw subscriptionsResult.error;
      if (plansResult.error) throw plansResult.error;

      const children = childrenResult.data || [];
      const childIds = children.map((child: any) => child.id);

      let foodSafety: any[] = [];
      if (childIds.length > 0) {
        const { data: safetyData, error: safetyError } = await supabase
          .from('child_food_safety')
          .select('child_id, allergy_details, kitchen_instructions')
          .in('child_id', childIds);

        if (safetyError) throw safetyError;
        foodSafety = safetyData || [];
      }

      const recipients = recipientsResult.data || [];
      const addresses = addressesResult.data || [];
      const subscriptions = subscriptionsResult.data || [];
      const plans = plansResult.data || [];

      const result = (profiles || []).map((profile: any) => {
        const household = (households || []).find(
          (h: any) => h.parent_user_id === profile.id
        );

        const householdId = household?.id;

        const customerAddresses = addresses
          .filter((a: any) => a.household_id === householdId)
          .sort(
            (a: any, b: any) => Number(b.is_primary) - Number(a.is_primary)
          );

        const customerChildren = children
          .filter((c: any) => c.household_id === householdId)
          .map((child: any) => ({
            ...child,
            foodSafety:
              foodSafety.find((item: any) => item.child_id === child.id) ||
              null,
          }));

        const customerRecipients = recipients.filter(
          (r: any) => r.household_id === householdId
        );

        const customerSubscriptions = subscriptions
          .filter((s: any) => s.household_id === householdId)
          .map((s: any) => ({
            ...s,
            plan: plans.find((p: any) => p.id === s.plan_id),
            address: addresses.find((a: any) => a.id === s.address_id),
          }));

        return {
          ...profile,
          household,
          addresses: customerAddresses,
          children: customerChildren,
          recipients: customerRecipients,
          subscriptions: customerSubscriptions,
        };
      });

      setCustomers(result);
    } catch (error: any) {
      setMessage(
        'जानकारी लोड नहीं हुई: ' + (error?.message || 'Unknown error')
      );
      setCustomers([]);
    } finally {
      setLoading(false);
    }
  }

  function renderSubscription(sub: any) {
    const cancelled = sub.status === 'cancelled';

    return (
      <div
        key={sub.id}
        style={{
          padding: 11,
          marginTop: 8,
          border: cancelled ? '1px solid #fca5a5' : '1px solid #e2e8e2',
          borderRadius: 9,
          background: cancelled ? '#fff1f2' : '#f8faf7',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <strong style={{ color: cancelled ? '#991b1b' : '#263b2c' }}>
            {sub.plan?.plan_name || 'प्लान उपलब्ध नहीं'}
          </strong>
          <span
            style={{
              ...statusStyle(sub.status),
              padding: '4px 9px',
              borderRadius: 20,
              fontSize: 11,
              fontWeight: 700,
            }}
          >
            {statusLabel(sub.status)}
          </span>
        </div>

        <p style={{ margin: '7px 0 3px', fontSize: 13 }}>
          {sub.service_type === 'breakfast'
            ? '🍱 Morning Breakfast'
            : '🧒 Kids Tiffin'}
          {' · '}₹{sub.amount ?? sub.plan?.price ?? '—'}
        </p>

        <p style={{ margin: '3px 0', fontSize: 12, color: '#475569' }}>
          {formatDate(sub.start_date)} – {formatDate(sub.end_date)}
        </p>

        {sub.address && (
          <p style={{ margin: '5px 0', fontSize: 12, color: '#475569' }}>
            📍{' '}
            {[
              sub.address.address,
              sub.address.landmark,
              sub.address.city,
              sub.address.pincode,
            ]
              .filter(Boolean)
              .join(', ')}
          </p>
        )}

        <details style={{ marginTop: 6 }}>
          <summary
            style={{ cursor: 'pointer', fontSize: 11, color: '#64748b' }}
          >
            Subscription ID और अन्य जानकारी
          </summary>
          <p style={mutedStyle}>Subscription ID: {sub.id}</p>
          <p style={mutedStyle}>Address ID: {sub.address_id || '—'}</p>
        </details>
      </div>
    );
  }

  useEffect(() => {
    loadCustomers();
  }, []);

  return (
    <section
      style={{
        marginTop: 20,
        padding: 12,
        border: '1px solid #e2e8e2',
        borderRadius: 12,
        background: '#f8faf7',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <h2 style={{ margin: '5px 0 12px', fontSize: 19 }}>
          👨‍👩‍👧 Customer Management
        </h2>
        <button
          onClick={loadCustomers}
          disabled={loading}
          style={{
            padding: '8px 12px',
            marginBottom: 8,
            cursor: loading ? 'wait' : 'pointer',
            border: '1px solid #bbd2c0',
            borderRadius: 8,
            background: '#e8f3e9',
            color: '#245b35',
            fontWeight: 600,
          }}
        >
          {loading ? 'लोड हो रहा है...' : '↻ Refresh'}
        </button>
      </div>

      {loading && <p>ग्राहकों की जानकारी लोड हो रही है...</p>}
      {message && <p style={{ color: '#b91c1c' }}>{message}</p>}

      {!loading && customers.length === 0 && !message && (
        <p>अभी कोई ग्राहक उपलब्ध नहीं है।</p>
      )}

      {customers.map((customer) => {
        const assignedSubscriptionIds = new Set<string>();

        return (
          <div
            key={customer.id}
            style={{
              padding: 12,
              marginBottom: 12,
              border: '1px solid #d8e0d8',
              borderRadius: 11,
              background: '#fff',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <h3 style={{ margin: '2px 0', fontSize: 16 }}>
                👤 {customer.full_name || 'नाम उपलब्ध नहीं'}
              </h3>
              <span style={{ fontSize: 12, color: '#64748b' }}>
                📞 {customer.phone || 'मोबाइल उपलब्ध नहीं'}
              </span>
            </div>

            <details style={{ marginTop: 6 }}>
              <summary
                style={{ cursor: 'pointer', fontSize: 11, color: '#64748b' }}
              >
                Customer ID और रजिस्ट्रेशन जानकारी
              </summary>
              <p style={mutedStyle}>User ID: {customer.id}</p>
              <p style={mutedStyle}>
                रजिस्ट्रेशन: {formatDate(customer.created_at?.slice(0, 10))}
              </p>
            </details>

            <details style={{ marginTop: 10 }} open>
              <summary
                style={{ cursor: 'pointer', fontWeight: 700, fontSize: 14 }}
              >
                🏠 घर के डिलीवरी पते ({customer.addresses.length})
              </summary>

              {customer.addresses.length === 0 ? (
                <p style={{ fontSize: 12, color: '#64748b' }}>
                  अभी कोई डिलीवरी पता दर्ज नहीं है।
                </p>
              ) : (
                customer.addresses.map((address: any) => (
                  <div
                    key={address.id}
                    style={{ ...cardStyle, background: '#f7f9f6' }}
                  >
                    <p style={{ margin: '0 0 5px', fontSize: 13 }}>
                      {[
                        address.address,
                        address.landmark,
                        address.city,
                        address.pincode,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                    {address.is_primary && (
                      <span
                        style={{
                          color: '#166534',
                          fontSize: 11,
                          fontWeight: 700,
                        }}
                      >
                        Default Primary Address
                      </span>
                    )}
                    <details style={{ marginTop: 5 }}>
                      <summary
                        style={{
                          cursor: 'pointer',
                          fontSize: 11,
                          color: '#64748b',
                        }}
                      >
                        Address ID
                      </summary>
                      <p style={mutedStyle}>{address.id}</p>
                    </details>
                  </div>
                ))
              )}
            </details>

            <details style={{ marginTop: 12 }} open>
              <summary
                style={{ cursor: 'pointer', fontWeight: 700, fontSize: 14 }}
              >
                🧒 बच्चों की जानकारी ({customer.children.length})
              </summary>

              {customer.children.length === 0 ? (
                <p style={{ fontSize: 12, color: '#64748b' }}>
                  अभी बच्चे की जानकारी दर्ज नहीं है।
                </p>
              ) : (
                customer.children.map((child: any) => {
                  const memberSubscriptions = customer.subscriptions.filter(
                    (s: any) => s.child_id === child.id
                  );

                  memberSubscriptions.forEach((s: any) =>
                    assignedSubscriptionIds.add(s.id)
                  );

                  return (
                    <div key={child.id} style={cardStyle}>
                      <strong style={{ fontSize: 14 }}>
                        🧒 {child.child_name || 'नाम उपलब्ध नहीं'}
                      </strong>
                      <p
                        style={{
                          margin: '5px 0',
                          fontSize: 12,
                          lineHeight: 1.7,
                        }}
                      >
                        Age Group: <strong>{child.age_group || '—'}</strong>
                        {' · '}स्कूल: {child.school_name || '—'}
                        {' · '}कक्षा: {child.class_name || '—'}
                        {' · '}सेक्शन: {child.section || '—'}
                        {' · '}रोल नंबर: {child.roll_number || '—'}
                      </p>

                      {child.food_instructions && (
                        <div
                          style={{
                            marginTop: 7,
                            padding: 9,
                            borderRadius: 8,
                            background: '#f0f7ed',
                          }}
                        >
                          <strong style={{ fontSize: 12 }}>
                            🍽️ Food Preferences / Instructions
                          </strong>
                          <p
                            style={{
                              margin: '4px 0 0',
                              fontSize: 12,
                              whiteSpace: 'pre-wrap',
                            }}
                          >
                            {child.food_instructions}
                          </p>
                        </div>
                      )}

                      {child.foodSafety?.allergy_details && (
                        <div
                          style={{
                            marginTop: 7,
                            padding: 9,
                            borderRadius: 8,
                            background: '#fff1f0',
                            border: '1px solid #fecaca',
                          }}
                        >
                          <strong style={{ fontSize: 12, color: '#b42318' }}>
                            ⚠ Food Allergy
                          </strong>
                          <p
                            style={{
                              margin: '4px 0 0',
                              fontSize: 12,
                              whiteSpace: 'pre-wrap',
                            }}
                          >
                            {child.foodSafety.allergy_details}
                          </p>
                        </div>
                      )}

                      {child.foodSafety?.kitchen_instructions && (
                        <div
                          style={{
                            marginTop: 7,
                            padding: 9,
                            borderRadius: 8,
                            background: '#fff8e7',
                            border: '1px solid #f4dfaa',
                          }}
                        >
                          <strong style={{ fontSize: 12 }}>
                            👩‍🍳 Kitchen / Special Instructions
                          </strong>
                          <p
                            style={{
                              margin: '4px 0 0',
                              fontSize: 12,
                              whiteSpace: 'pre-wrap',
                            }}
                          >
                            {child.foodSafety.kitchen_instructions}
                          </p>
                        </div>
                      )}

                      <span
                        style={{
                          display: 'inline-block',
                          marginTop: 7,
                          fontSize: 11,
                          color: child.active ? '#166534' : '#b91c1c',
                        }}
                      >
                        {child.active ? '● Active' : '● Inactive'}
                      </span>

                      <details style={{ marginTop: 6 }}>
                        <summary
                          style={{
                            cursor: 'pointer',
                            fontSize: 11,
                            color: '#64748b',
                          }}
                        >
                          Child ID
                        </summary>
                        <p style={mutedStyle}>{child.id}</p>
                      </details>

                      <div style={{ marginTop: 9 }}>
                        <strong style={{ fontSize: 12 }}>
                          इस बच्चे की Subscription
                        </strong>
                        {memberSubscriptions.length === 0 ? (
                          <p style={{ fontSize: 12, color: '#64748b' }}>
                            कोई Subscription नहीं।
                          </p>
                        ) : (
                          memberSubscriptions.map(renderSubscription)
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </details>

            <details style={{ marginTop: 12 }} open>
              <summary
                style={{ cursor: 'pointer', fontWeight: 700, fontSize: 14 }}
              >
                🍱 Morning Breakfast सदस्य ({customer.recipients.length})
              </summary>

              {customer.recipients.length === 0 ? (
                <p style={{ fontSize: 12, color: '#64748b' }}>
                  अभी कोई Breakfast सदस्य दर्ज नहीं है।
                </p>
              ) : (
                customer.recipients.map((recipient: any) => {
                  const memberSubscriptions = customer.subscriptions.filter(
                    (s: any) => s.recipient_id === recipient.id
                  );

                  memberSubscriptions.forEach((s: any) =>
                    assignedSubscriptionIds.add(s.id)
                  );

                  return (
                    <div key={recipient.id} style={cardStyle}>
                      <strong style={{ fontSize: 14 }}>
                        🍱 {recipient.full_name}
                      </strong>
                      <p style={{ margin: '5px 0', fontSize: 12 }}>
                        रिश्ता: {relationshipLabel(recipient.relationship)}
                        {' · '}उम्र समूह: {recipient.age_group || '—'}
                      </p>
                      <span
                        style={{
                          fontSize: 11,
                          color: recipient.active ? '#166534' : '#b91c1c',
                        }}
                      >
                        {recipient.active ? '● Active' : '● Inactive'}
                      </span>

                      <details style={{ marginTop: 6 }}>
                        <summary
                          style={{
                            cursor: 'pointer',
                            fontSize: 11,
                            color: '#64748b',
                          }}
                        >
                          Member ID
                        </summary>
                        <p style={mutedStyle}>{recipient.id}</p>
                      </details>

                      <div style={{ marginTop: 9 }}>
                        <strong style={{ fontSize: 12 }}>
                          इस सदस्य की Subscription
                        </strong>
                        {memberSubscriptions.length === 0 ? (
                          <p style={{ fontSize: 12, color: '#64748b' }}>
                            कोई Subscription नहीं।
                          </p>
                        ) : (
                          memberSubscriptions.map(renderSubscription)
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </details>

            {customer.subscriptions.some(
              (s: any) => !assignedSubscriptionIds.has(s.id)
            ) && (
              <details style={{ marginTop: 12 }}>
                <summary
                  style={{ cursor: 'pointer', fontWeight: 700, fontSize: 13 }}
                >
                  📋 अन्य Subscription
                </summary>
                {customer.subscriptions
                  .filter((s: any) => !assignedSubscriptionIds.has(s.id))
                  .map(renderSubscription)}
              </details>
            )}
          </div>
        );
      })}
    </section>
  );
}
