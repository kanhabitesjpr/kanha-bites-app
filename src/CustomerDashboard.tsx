import { useCallback, useEffect, useState } from 'react';
import { supabase } from './lib/supabaseclient';

import CustomerDetails from './CustomerDetails';
import CustomerAddress from './CustomerAddress';
import CustomerSubscription from './CustomerSubscription';
import CustomerPayment from './CustomerPayment';
import CustomerOrderHistory from './CustomerOrderHistory';
import CustomerVacationRequest from './CustomerVacationRequest';
import CustomerBilling from './CustomerBilling';
import CustomerLiveTracking from './CustomerLiveTracking';
import CustomerSupport from './CustomerSupport';
import CustomerReferral from './CustomerReferral';
import CustomerNotifications from './CustomerNotifications';
import CustomerBreakfastMembers from './CustomerBreakfastMembers';

type CustomerDashboardProps = {
  user: any;
  onLogout: () => void;
};

type Plan = {
  id: string;
  plan_name: string;
  category: string;
  price: number;
  duration_days: number;
  delivery_days_per_week: number;
  description: string | null;
};

export default function CustomerDashboard({
  user,
  onLogout,
}: CustomerDashboardProps) {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshSignal, setRefreshSignal] = useState(0);

  const refreshCustomerData = useCallback(() => {
    setRefreshSignal((value) => value + 1);
  }, []);

  const loadPlans = useCallback(async () => {
    if (!supabase) {
      setError('Database connection नहीं मिला।');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const { data, error: planError } = await supabase
        .from('plans')
        .select(
          'id, plan_name, category, price, duration_days, delivery_days_per_week, description'
        )
        .eq('active', true)
        .order('price', { ascending: true });

      if (planError) throw planError;

      setPlans((data || []) as Plan[]);
    } catch (err: any) {
      setError(err.message || 'Plans लोड नहीं हो पाए।');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  const customerName =
    user?.user_metadata?.full_name || user?.user_metadata?.name || 'Customer';

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div>
          <h2 style={styles.brand}>🍱 KANHA BITES</h2>
          <p style={styles.headerSubtitle}>Customer Dashboard</p>
        </div>

        <button type="button" onClick={onLogout} style={styles.logout}>
          Logout
        </button>
      </header>

      <section style={styles.welcome}>
        <h2 style={styles.welcomeTitle}>नमस्ते, {customerName}! 👋</h2>
        <p style={styles.welcomeText}>
          बच्चों का लंच, स्कूल से पहले अब आपके घर!
        </p>
        <p style={styles.email}>{user?.email}</p>
      </section>

      <section style={styles.customerSection}>
        <h2 style={styles.sectionHeading}>आपका Customer Account</h2>

        <CustomerNotifications />

        <CustomerLiveTracking user={user} />

        <CustomerSubscription
          user={user}
          onSubscriptionCreated={refreshCustomerData}
        />

        <CustomerPayment user={user} refreshSignal={refreshSignal} />

        <CustomerBilling user={user} refreshSignal={refreshSignal} />

        <CustomerOrderHistory user={user} refreshSignal={refreshSignal} />

        <CustomerVacationRequest user={user} />

        <CustomerAddress user={user} />

        <CustomerDetails user={user} />

        <CustomerBreakfastMembers user={user} />

        <CustomerReferral />

        <CustomerSupport user={user} />

      </section>

      <section style={styles.plansSection}>
        <div style={styles.plansHeading}>
          <div>
            <h2 style={styles.sectionHeading}>हमारे Lunch Plans</h2>
            <p style={styles.plansSubtitle}>
              अपनी सुविधा के अनुसार प्लान चुनें।
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadPlans()}
            disabled={loading}
            style={styles.refreshButton}
          >
            {loading ? 'लोड हो रहा है...' : '↻ Refresh Plans'}
          </button>
        </div>

        {loading && <p style={styles.muted}>Plans लोड हो रहे हैं...</p>}

        {error && (
          <div style={styles.error}>
            <p>{error}</p>
            <button
              type="button"
              onClick={() => void loadPlans()}
              style={styles.retryButton}
            >
              दोबारा कोशिश करें
            </button>
          </div>
        )}

        {!loading && !error && plans.length === 0 && (
          <p style={styles.muted}>अभी कोई Active Plan उपलब्ध नहीं है।</p>
        )}

        <div style={styles.planGrid}>
          {plans.map((plan) => (
            <article key={plan.id} style={styles.planCard}>
              <p style={styles.category}>{plan.category}</p>

              <h3 style={styles.planName}>{plan.plan_name}</h3>

              <h2 style={styles.price}>
                ₹{Number(plan.price).toLocaleString('en-IN')}
              </h2>

              <div style={styles.planDetails}>
                <p>अवधि: {plan.duration_days} दिन</p>
                <p>डिलीवरी: {plan.delivery_days_per_week} दिन प्रति सप्ताह</p>

                {plan.description && <p>{plan.description}</p>}
              </div>
            </article>
          ))}
        </div>
      </section>

      <footer style={styles.footer}>
        <strong>KANHA BITES</strong>
        <p>घर जैसा स्वाद, बच्चों के लिए प्यार के साथ।</p>
        <p>{user?.email}</p>
      </footer>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    maxWidth: 1100,
    margin: '0 auto',
    padding: 20,
    color: '#24352e',
    background: '#fbfaf6',
    minHeight: '100vh',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 14,
    paddingBottom: 18,
    borderBottom: '1px solid #e7e3d9',
  },
  brand: {
    margin: 0,
    color: '#174b38',
    fontSize: 25,
    fontWeight: 800,
    letterSpacing: 0.5,
  },
  headerSubtitle: {
    margin: '5px 0 0',
    color: '#64736b',
  },
  logout: {
    background: '#174b38',
    color: '#fff',
    border: 0,
    borderRadius: 9,
    padding: '10px 18px',
    fontWeight: 600,
    cursor: 'pointer',
  },
  welcome: {
    background: '#f2eee2',
    padding: 22,
    borderRadius: 16,
    marginTop: 22,
    border: '1px solid #e8e1d2',
  },
  welcomeTitle: {
    color: '#174b38',
    margin: '0 0 8px',
    fontSize: 23,
  },
  welcomeText: {
    color: '#53645a',
    margin: '0 0 12px',
  },
  email: {
    color: '#64736b',
    fontSize: 13,
    margin: 0,
    overflowWrap: 'anywhere',
  },
  customerSection: {
    marginTop: 24,
  },
  sectionHeading: {
    color: '#174b38',
    fontSize: 22,
    margin: '0 0 8px',
  },
  plansSection: {
    marginTop: 32,
  },
  plansHeading: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 18,
  },
  plansSubtitle: {
    color: '#64736b',
    margin: 0,
  },
  refreshButton: {
    padding: '9px 13px',
    border: '1px solid #174b38',
    borderRadius: 8,
    background: '#fff',
    color: '#174b38',
    cursor: 'pointer',
  },
  planGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
    gap: 16,
  },
  planCard: {
    border: '1px solid #e3e5dc',
    borderRadius: 15,
    padding: 20,
    background: '#fff',
    boxShadow: '0 4px 14px rgba(31, 58, 43, 0.06)',
  },
  category: {
    color: '#b66b25',
    fontSize: 12,
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    margin: '0 0 8px',
  },
  planName: {
    color: '#174b38',
    fontSize: 20,
    margin: '0 0 10px',
    fontWeight: 750,
  },
  price: {
    color: '#174b38',
    fontSize: 29,
    margin: '0 0 14px',
    fontWeight: 800,
  },
  planDetails: {
    borderTop: '1px solid #edf0e9',
    paddingTop: 12,
    color: '#53645a',
    fontSize: 14,
    lineHeight: 1.7,
  },
  muted: {
    color: '#53645a',
  },
  error: {
    color: '#a52b2b',
    background: '#fff0ed',
    border: '1px solid #f0c9c1',
    borderRadius: 10,
    padding: 14,
  },
  retryButton: {
    padding: '8px 12px',
    background: '#174b38',
    color: '#fff',
    border: 0,
    borderRadius: 7,
    cursor: 'pointer',
  },
  footer: {
    marginTop: 35,
    padding: 20,
    textAlign: 'center',
    borderTop: '1px solid #e7e3d9',
    color: '#64736b',
    fontSize: 13,
  },
};
