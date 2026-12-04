import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import './App.css';
import { supabase } from './lib/supabaseclient';
import CustomerDashboard from './CustomerDashboard';
import AdminDashboard from './AdminDashboard';
import RiderDashboard from './RiderDashboard';
import InstallApp from './InstallApp';
import KitchenDashboard from './KitchenDashboard';
import KanhaChat from './KanhaChat';

type Page = 'home' | 'login' | 'register' | 'forgot' | 'reset';

type AppUser = {
  id: string;
  email?: string;
  user_metadata?: {
    full_name?: string;
    phone?: string;
  };
};

export default function App() {
  const [page, setPage] = useState<Page>('home');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [user, setUser] = useState<AppUser | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [showKitchenPanel, setShowKitchenPanel] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [roleLoading, setRoleLoading] = useState(false);
  const [roleError, setRoleError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  const roleRequestRef = useRef(0);

  const loadUserRole = useCallback(async (userId: string) => {
    if (!supabase) {
      setRoleError('Supabase कनेक्शन उपलब्ध नहीं है।');
      setRoleLoading(false);
      return;
    }

    const requestId = roleRequestRef.current + 1;
    roleRequestRef.current = requestId;
    setRoleLoading(true);
    setRoleError('');
    setUserRole(null);

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', userId)
        .maybeSingle();

      if (roleRequestRef.current !== requestId) return;

      if (error) {
        setRoleError(
          'आपकी प्रोफाइल का Role लोड नहीं हो पाया। ' + error.message
        );
        return;
      }

      const role =
        typeof data?.role === 'string' ? data.role.toLowerCase() : '';

      if (!role) {
        setRoleError(
          'आपका Profile Role अभी सेट नहीं है। Admin से profiles टेबल में आपका सही Role सेट करवाएँ।'
        );
        return;
      }

      if (!['admin', 'rider', 'customer', 'kitchen'].includes(role)) {
        setRoleError(
          'आपके अकाउंट का Role मान्य नहीं है। कृपया Admin से संपर्क करें।'
        );
        return;
      }

      setUserRole(role);
    } catch (error) {
      if (roleRequestRef.current !== requestId) return;
      const detail = error instanceof Error ? error.message : 'अज्ञात समस्या';
      setRoleError('Profile लोड करने में समस्या: ' + detail);
    } finally {
      if (roleRequestRef.current === requestId) {
        setRoleLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      setRoleError('Supabase कनेक्शन नहीं मिला। Environment Variables जाँचें।');
      return;
    }

    let mounted = true;
    const client = supabase;

    const initializeSession = async () => {
      const { data, error } = await client.auth.getSession();
      if (!mounted) return;

      if (error) {
        setRoleError('Login Session लोड नहीं हुआ: ' + error.message);
        setAuthLoading(false);
        return;
      }

      const currentUser = data.session?.user ?? null;
      setUser(currentUser as AppUser | null);
      setAuthLoading(false);

      if (currentUser) {
        void loadUserRole(currentUser.id);
      } else {
        setUserRole(null);
        setRoleLoading(false);
      }
    };

    void initializeSession();

    const { data: authListener } = client.auth.onAuthStateChange(
      (event, session) => {
        if (!mounted) return;

        const currentUser = session?.user ?? null;
        setUser(currentUser as AppUser | null);
        setUserRole(null);
        setRoleError('');

        if (event === 'PASSWORD_RECOVERY') {
          setIsPasswordRecovery(true);
          setPage('reset');
          setMessage('अपना नया Password सेट करें।');
        }

        if (currentUser) {
          setRoleLoading(true);
          Promise.resolve().then(() => {
            if (mounted) void loadUserRole(currentUser.id);
          });
        } else {
          roleRequestRef.current += 1;
          setRoleLoading(false);
        }
      }
    );

    return () => {
      mounted = false;
      roleRequestRef.current += 1;
      authListener.subscription.unsubscribe();
    };
  }, [loadUserRole]);

  function choosePlan() {
    setPage('register');
    setMessage('');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');

    if (!supabase) {
      setMessage('Supabase कनेक्शन नहीं मिला। Configuration जाँचें।');
      return;
    }

    setSubmitting(true);

    try {
      if (page === 'register') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              full_name: name.trim(),
              phone: phone.trim(),
            },
          },
        });

        if (error) throw error;

        if (data.session) {
          setMessage('आपका अकाउंट बन गया है। Dashboard लोड हो रहा है।');
        } else {
          setMessage(
            'Registration सफल हुआ! अपना Email खोलें और Confirmation Link पर क्लिक करें। उसके बाद Login करें।'
          );
        }
      } else if (page === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });

        if (error) throw error;
        setMessage('Login सफल हुआ! आपका Dashboard लोड हो रहा है।');
      }
    } catch (error) {
      const detail =
        error instanceof Error ? error.message : 'कुछ गलती हुई है।';
      setMessage('Error: ' + detail);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');

    if (!supabase) {
      setMessage('Supabase कनेक्शन नहीं मिला।');
      return;
    }

    if (!email.trim()) {
      setMessage('कृपया अपना Email भरें।');
      return;
    }

    setSubmitting(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        {
          redirectTo: window.location.origin,
        }
      );

      if (error) throw error;

      setMessage(
        'यदि इस Email से अकाउंट मौजूद है, तो Password Reset Link भेज दिया गया है। अपना Inbox और Spam Folder चेक करें।'
      );
    } catch (error) {
      const detail =
        error instanceof Error ? error.message : 'कुछ गलती हुई है।';
      setMessage('Error: ' + detail);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');

    if (!supabase) {
      setMessage('Supabase कनेक्शन नहीं मिला।');
      return;
    }

    if (password.length < 6) {
      setMessage('Password कम से कम 6 अक्षरों का होना चाहिए।');
      return;
    }

    if (password !== confirmPassword) {
      setMessage('दोनों Password एक जैसे नहीं हैं।');
      return;
    }

    setSubmitting(true);

    try {
      const { error } = await supabase.auth.updateUser({
        password,
      });

      if (error) throw error;

      setPassword('');
      setConfirmPassword('');
      setIsPasswordRecovery(false);
      setMessage('आपका Password सफलतापूर्वक बदल गया है।');

      if (user) {
        await loadUserRole(user.id);
      } else {
        setPage('login');
      }
    } catch (error) {
      const detail =
        error instanceof Error ? error.message : 'कुछ गलती हुई है।';
      setMessage('Password Update Error: ' + detail);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResendConfirmation() {
    if (!supabase) {
      setMessage('Supabase कनेक्शन नहीं मिला।');
      return;
    }

    if (!email.trim()) {
      setMessage('कृपया अपना Email भरें।');
      return;
    }

    setSubmitting(true);

    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: window.location.origin },
    });

    setSubmitting(false);

    if (error) {
      setMessage('Error: ' + error.message);
    } else {
      setMessage(
        'नया Confirmation Email भेज दिया गया है। अपना Gmail चेक करें।'
      );
    }
  }

  async function handleLogout() {
    if (!supabase) return;

    const { error } = await supabase.auth.signOut();

    if (error) {
      setRoleError('Logout Error: ' + error.message);
      return;
    }

    roleRequestRef.current += 1;
    setUser(null);
    setUserRole(null);
    setRoleError('');
    setRoleLoading(false);
    setIsPasswordRecovery(false);
    setPage('home');
  }

  async function retryRoleLoad() {
    if (!user) return;
    await loadUserRole(user.id);
  }

  if (authLoading) {
    return <div className="app">KANHA BITES लोड हो रहा है...</div>;
  }

  if (isPasswordRecovery || page === 'reset') {
    return (
      <div className="app">
        <section className="form-section">
          <div className="form-card">
            <div className="form-icon">🔐</div>
            <h2>नया Password बनाएँ</h2>
            <p>अपने KANHA BITES अकाउंट के लिए नया Password सेट करें।</p>

            <form onSubmit={(event) => void handleResetPassword(event)}>
              <label>नया Password</label>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="नया Password लिखें"
                minLength={6}
                autoComplete="new-password"
                required
              />

              <label>Confirm Password</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="Password दोबारा लिखें"
                minLength={6}
                autoComplete="new-password"
                required
              />

              <button
                className="submit-btn"
                type="submit"
                disabled={submitting}
              >
                {submitting ? 'अपडेट हो रहा है...' : 'Password Update करें'}
              </button>
            </form>

            {message && <div className="success-message">{message}</div>}
          </div>
        </section>
      </div>
    );
  }

  if (user && (roleLoading || (!userRole && !roleError))) {
    return <div className="app">आपका Dashboard लोड हो रहा है...</div>;
  }

  if (user && roleError && !userRole) {
    return (
      <div className="app">
        <section className="form-section">
          <div className="form-card">
            <div className="form-icon">🍱</div>
            <h2>KANHA BITES Account</h2>
            <p>{roleError}</p>
            <button
              className="submit-btn"
              type="button"
              onClick={() => void retryRoleLoad()}
            >
              दोबारा कोशिश करें
            </button>
            <button
              className="header-btn"
              type="button"
              onClick={() => void handleLogout()}
              style={{ marginTop: 12 }}
            >
              Logout
            </button>
          </div>
        </section>
      </div>
    );
  }

  if (user && userRole) {
    return (
      <div className="app">
        <header className="header">
          <div className="brand">
            <span className="brand-icon">🍱</span>
            <div>
              <div className="logo">KANHA BITES</div>
              <small>Welcome to your dashboard</small>
            </div>
          </div>
          <button
            className="header-btn"
            type="button"
            onClick={() => void handleLogout()}
          >
            Logout
          </button>
        </header>

        <main className="hero-content">
          {userRole === 'admin' ? (
            showKitchenPanel ? (
              <>
                <button
                  type="button"
                  className="header-btn"
                  onClick={() => setShowKitchenPanel(false)}
                  style={{ marginBottom: 16 }}
                >
                  ← वापस Admin Dashboard
                </button>
                <KitchenDashboard user={user} />
              </>
            ) : (
              <>
                <h1>Admin Panel</h1>
                <p>स्वागत है, {user.user_metadata?.full_name || user.email}</p>
                <button
                  type="button"
                  className="submit-btn"
                  onClick={() => setShowKitchenPanel(true)}
                  style={{ marginBottom: 20 }}
                >
                  🍱 Kitchen Panel खोलें
                </button>
                <AdminDashboard />
              </>
            )
          ) : userRole === 'rider' ? (
            <RiderDashboard user={user} onLogout={handleLogout} />
          ) : userRole === 'kitchen' ? (
            <KitchenDashboard user={user} />
          ) : (
            <CustomerDashboard user={user} onLogout={handleLogout} />
          )}
        </main>
        <KanhaChat role={userRole} />
      </div>
    );
  }

  return (
    <div className="app">
      <header className="header">
        <div className="brand" onClick={() => setPage('home')}>
          <span className="brand-icon">🍱</span>
          <div>
            <div className="logo">KANHA BITES</div>
            <small>Fresh Food • Happy Kids</small>
          </div>
        </div>

        <button
          className="header-btn"
          type="button"
          onClick={() => {
            setPage('login');
            setMessage('');
          }}
        >
          Login
        </button>
      </header>

      {page === 'home' && (
        <>
          <InstallApp />

          <section className="hero">
            <div className="hero-content">
              <span className="tag">HEALTHY FOOD • HAPPY CHILDHOOD</span>
              <h1>
                अब बच्चों का Breakfast भी, Lunch भी!
                <br />
                स्कूल बस आने से पहले, KANHA BITES के साथ।
              </h1>
              <p>
                घर-जैसे स्वाद के साथ ताज़ा और आकर्षक खाना।
                <br />
                आपकी सुबह की तैयारी अब होगी और आसान।
              </p>

              <div className="hero-info">
                <span>📅 सोमवार से शनिवार</span>
                <span>🕕 सुबह 6 से 8 बजे डिलीवरी</span>
              </div>

              <button
                className="main-btn"
                type="button"
                onClick={() => setPage('register')}
              >
                अभी रजिस्टर करें →
              </button>
            </div>

            <div className="food-illustration">
              <div className="food-emoji">🥪</div>
              <div className="food-caption">Tasty • Fresh • Homemade</div>
            </div>
          </section>

          <section className="features">
            <div className="feature">
              <span>🥗</span>
              <h3>ताजा खाना</h3>
              <p>रोजाना ताजा तैयार किया हुआ भोजन</p>
            </div>
            <div className="feature">
              <span>🍱</span>
              <h3>रोज नई वैरायटी</h3>
              <p>बच्चों के लिए स्वादिष्ट मेन्यू</p>
            </div>
            <div className="feature">
              <span>🏠</span>
              <h3>घर तक डिलीवरी</h3>
              <p>स्कूल जाने से पहले आपके घर</p>
            </div>
          </section>

          <section className="menu-section">
            <span className="tag">OUR FOOD</span>
            <h2>बच्चों की पसंद का स्वाद 😋</h2>
            <p>हर दिन कुछ नया और स्वादिष्ट।</p>
            <div className="menu-grid">
              <div className="menu-item">
                🫓<b>Paneer Paratha</b>
              </div>
              <div className="menu-item">
                🥣<b>Idli</b>
              </div>
              <div className="menu-item">
                🍝<b>Pasta</b>
              </div>
              <div className="menu-item">
                🍕<b>Pizza</b>
              </div>
            </div>
          </section>

          <section className="plans-section">
            <span className="tag">OUR SUBSCRIPTION</span>
            <h2>अपना लंच प्लान चुनें</h2>
            <p>बच्चों के लिए सुविधाजनक टिफिन सब्सक्रिप्शन।</p>
            <div className="plans">
              <div className="plan-card">
                <span className="plan-label">WEEKLY PLAN</span>
                <h3>साप्ताहिक प्लान</h3>
                <div className="price">₹599</div>
                <p>7 दिन की अवधि</p>
                <p>सोमवार से शनिवार डिलीवरी</p>
                <button type="button" onClick={choosePlan}>
                  यह प्लान चुनें
                </button>
              </div>
              <div className="plan-card popular">
                <span className="plan-label">MONTHLY PLAN</span>
                <h3>मासिक प्लान</h3>
                <div className="price">₹1,999</div>
                <p>30 दिन की अवधि</p>
                <p>सोमवार से शनिवार डिलीवरी</p>
                <button type="button" onClick={choosePlan}>
                  यह प्लान चुनें
                </button>
              </div>
            </div>
          </section>

          <section className="cta">
            <h2>बच्चों के लंच की चिंता अब खत्म!</h2>
            <p>आज ही KANHA BITES के साथ जुड़ें।</p>
            <button
              className="main-btn"
              type="button"
              onClick={() => setPage('register')}
            >
              Register Now
            </button>
          </section>
        </>
      )}

      {(page === 'login' || page === 'register') && (
        <section className="form-section">
          <div className="form-card">
            <button
              className="back-btn"
              type="button"
              onClick={() => {
                setPage('home');
                setMessage('');
              }}
            >
              ← वापस जाएँ
            </button>

            <div className="form-icon">🍱</div>

            <h2>
              {page === 'register' ? 'Customer Registration' : 'Welcome Back!'}
            </h2>

            <p>
              {page === 'register'
                ? 'KANHA BITES के साथ जुड़ने के लिए जानकारी भरें।'
                : 'अपने अकाउंट में लॉगिन करें।'}
            </p>

            <form onSubmit={(event) => void handleSubmit(event)}>
              {page === 'register' && (
                <>
                  <label>आपका नाम</label>
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="अपना पूरा नाम लिखें"
                    required
                  />

                  <label>मोबाइल नंबर</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(event) =>
                      setPhone(
                        event.target.value.replace(/\D/g, '').slice(0, 10)
                      )
                    }
                    placeholder="10 अंकों का मोबाइल नंबर"
                    pattern="[0-9]{10}"
                    required
                  />
                </>
              )}

              <label>Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="अपना ईमेल लिखें"
                autoComplete="email"
                required
              />

              <label>Password</label>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="पासवर्ड लिखें"
                minLength={6}
                autoComplete={
                  page === 'register' ? 'new-password' : 'current-password'
                }
                required
              />

              <button
                className="submit-btn"
                type="submit"
                disabled={submitting}
              >
                {submitting
                  ? 'कृपया प्रतीक्षा करें...'
                  : page === 'register'
                  ? 'Registration करें'
                  : 'Login करें'}
              </button>
            </form>

            {page === 'login' && (
              <button
                type="button"
                disabled={submitting}
                className="text-btn"
                onClick={() => {
                  setPage('forgot');
                  setMessage('');
                }}
                style={{ marginTop: 14 }}
              >
                Forgot Password?
              </button>
            )}

            {page === 'register' && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleResendConfirmation()}
                style={{ marginTop: 12 }}
              >
                Resend Confirmation Email
              </button>
            )}

            {message && <div className="success-message">{message}</div>}

            <p className="switch-page">
              {page === 'register'
                ? 'पहले से अकाउंट है?'
                : 'नया अकाउंट बनाना है?'}

              <button
                className="text-btn"
                type="button"
                onClick={() => {
                  setPage(page === 'register' ? 'login' : 'register');
                  setMessage('');
                }}
              >
                {page === 'register' ? 'Login करें' : 'Register करें'}
              </button>
            </p>
          </div>
        </section>
      )}

      {page === 'forgot' && (
        <section className="form-section">
          <div className="form-card">
            <button
              className="back-btn"
              type="button"
              onClick={() => {
                setPage('login');
                setMessage('');
              }}
            >
              ← Login पर वापस जाएँ
            </button>

            <div className="form-icon">🔑</div>
            <h2>Forgot Password?</h2>
            <p>
              अपना Registered Email लिखें। हम आपको Password Reset Link भेजेंगे।
            </p>

            <form onSubmit={(event) => void handleForgotPassword(event)}>
              <label>Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="अपना Registered Email लिखें"
                autoComplete="email"
                required
              />

              <button
                className="submit-btn"
                type="submit"
                disabled={submitting}
              >
                {submitting ? 'भेजा जा रहा है...' : 'Reset Link भेजें'}
              </button>
            </form>

            {message && <div className="success-message">{message}</div>}
          </div>
        </section>
      )}

      {page === 'home' && <KanhaChat role="guest" />}

      <footer className="footer">
        <h3>🍱 KANHA BITES</h3>
        <p>Fresh Morning Tiffin for Happy Kids</p>
        <p>📍 कमलांचल, मुरलीपुरा, जयपुर</p>
        <p>📞 9116080032</p>
        <p>Instagram: @kanhabitesjpr</p>
        <small>© 2026 KANHA BITES. All Rights Reserved.</small>
      </footer>
    </div>
  );
}
