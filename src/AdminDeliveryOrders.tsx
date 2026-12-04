import { useCallback, useEffect, useState } from 'react';
import { supabase } from './lib/supabaseclient';

type AnyRow = Record<string, any>;

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'preparing', label: 'Preparing' },
  { value: 'ready', label: 'Ready' },
  { value: 'out_for_delivery', label: 'Out for Delivery' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'failed', label: 'Failed' },
  { value: 'cancelled', label: 'Cancelled' },
];

export default function AdminDeliveryOrders() {
  const [orders, setOrders] = useState<AnyRow[]>([]);
  const [riders, setRiders] = useState<AnyRow[]>([]);
  const [addresses, setAddresses] = useState<AnyRow[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [savingRider, setSavingRider] = useState(false);
  const [autoAssigning, setAutoAssigning] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, AnyRow>>({});
  const [gpsSessions, setGpsSessions] = useState<AnyRow[]>([]);
  const [gpsLocations, setGpsLocations] = useState<AnyRow[]>([]);
  const [gpsBusy, setGpsBusy] = useState<string | null>(null);

  const loadGpsTestData = useCallback(async () => {
    if (!supabase) return;

    const [sessionResult, locationResult] = await Promise.all([
      supabase
        .from('rider_gps_test_sessions')
        .select('rider_id, started_at, expires_at, is_active'),
      supabase
        .from('rider_gps_test_locations')
        .select('rider_id, latitude, longitude, accuracy, updated_at'),
    ]);

    if (!sessionResult.error) {
      setGpsSessions(sessionResult.data || []);
    }

    if (!locationResult.error) {
      setGpsLocations(locationResult.data || []);
    }
  }, []);

  const loadData = useCallback(async () => {
    if (!supabase) {
      setMessage('Supabase कनेक्शन उपलब्ध नहीं है।');
      return;
    }

    setLoading(true);
    setMessage('');

    const [orderResult, riderResult] = await Promise.all([
      supabase
        .from('delivery_orders')
        .select('*')
        .order('delivery_date', { ascending: false })
        .limit(100),

      supabase
        .from('rider_profiles')
        .select(
          'id, rider_code, user_id, active, service_area, service_pincodes, max_active_orders, on_duty, duty_updated_at'
        ),
    ]);

    if (orderResult.error) {
      setMessage('ऑर्डर लोड नहीं हुए: ' + orderResult.error.message);
      setLoading(false);
      return;
    }

    if (riderResult.error) {
      setMessage('राइडर लोड नहीं हुए: ' + riderResult.error.message);
      setLoading(false);
      return;
    }

    const orderRows = orderResult.data || [];
    const riderRows = riderResult.data || [];

    const userIds = Array.from(
      new Set(riderRows.map((r) => r.user_id).filter(Boolean))
    );

    let profileRows: AnyRow[] = [];

    if (userIds.length > 0) {
      const profileResult = await supabase
        .from('profiles')
        .select('id, full_name, phone')
        .in('id', userIds);

      if (profileResult.error) {
        setMessage(
          'Rider Profile लोड नहीं हुई: ' + profileResult.error.message
        );
        setLoading(false);
        return;
      }

      profileRows = profileResult.data || [];
    }

    const profileMap = new Map(
      profileRows.map((profile) => [profile.id, profile])
    );

    const ridersWithDetails = riderRows.map((rider) => {
      const profile = profileMap.get(rider.user_id);

      return {
        ...rider,
        full_name: profile?.full_name || '',
        phone: profile?.phone || '',
        service_pincodes: rider.service_pincodes || [],
        max_active_orders: rider.max_active_orders || 10,
        on_duty: rider.on_duty === true,
      };
    });

    const addressIds = Array.from(
      new Set(orderRows.map((order) => order.address_id).filter(Boolean))
    );

    let addressRows: AnyRow[] = [];

    if (addressIds.length > 0) {
      const addressResult = await supabase
        .from('delivery_addresses')
        .select('id, pincode')
        .in('id', addressIds);

      if (addressResult.error) {
        setMessage(
          'Delivery Address लोड नहीं हुए: ' + addressResult.error.message
        );
        setLoading(false);
        return;
      }

      addressRows = addressResult.data || [];
    }

    setOrders(orderRows);
    setRiders(ridersWithDetails);
    setAddresses(addressRows);

    const nextDrafts: Record<string, AnyRow> = {};

    ridersWithDetails.forEach((rider) => {
      nextDrafts[rider.id] = {
        service_area: rider.service_area || '',
        service_pincodes: (rider.service_pincodes || []).join(', '),
        max_active_orders: String(rider.max_active_orders || 10),
        on_duty: rider.on_duty === true,
      };
    });

    setDrafts(nextDrafts);
    setLoading(false);
    await loadGpsTestData();
  }, [loadGpsTestData]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // GPS Test location को Admin panel में नियमित रूप से refresh करें।
  useEffect(() => {
    const timer = setInterval(() => {
      void loadGpsTestData();
    }, 10000);

    return () => clearInterval(timer);
  }, [loadGpsTestData]);

  function updateDraft(riderId: string, field: string, value: any) {
    setDrafts((previous) => ({
      ...previous,
      [riderId]: {
        ...previous[riderId],
        [field]: value,
      },
    }));
  }

  async function saveRider(rider: AnyRow) {
    if (!supabase || savingRider || autoAssigning || busy) return;

    const draft = drafts[rider.id];
    if (!draft) return;

    const capacity = Number(draft.max_active_orders);

    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 200) {
      setMessage('Maximum Delivery Capacity 1 से 200 के बीच होनी चाहिए।');
      return;
    }

    const pincodes = String(draft.service_pincodes || '')
      .split(',')
      .map((item: string) => item.trim())
      .filter(Boolean);

    if (pincodes.some((pin: string) => !/^\d{6}$/.test(pin))) {
      setMessage('हर PIN Code 6 अंकों का होना चाहिए।');
      return;
    }

    setSavingRider(true);
    setMessage('Rider Settings सेव हो रही हैं...');

    try {
      const serviceArea = String(draft.service_area || '').trim() || null;
      const uniquePincodes = [...new Set(pincodes)];
      const onDuty = Boolean(draft.on_duty);

      const { data, error } = await supabase
        .from('rider_profiles')
        .update({
          service_area: serviceArea,
          service_pincodes: uniquePincodes,
          max_active_orders: capacity,
          on_duty: onDuty,
          duty_updated_at: new Date().toISOString(),
        })
        .eq('id', rider.id)
        .select('id')
        .maybeSingle();

      if (error) {
        setMessage('Rider Settings सेव नहीं हुईं: ' + error.message);
        return;
      }

      if (!data) {
        setMessage(
          'Rider रिकॉर्ड अपडेट नहीं हुआ। Admin Permission और RLS जाँचें।'
        );
        return;
      }

      setRiders((previous) =>
        previous.map((item) =>
          item.id === rider.id
            ? {
                ...item,
                service_area: serviceArea,
                service_pincodes: uniquePincodes,
                max_active_orders: capacity,
                on_duty: onDuty,
              }
            : item
        )
      );

      setMessage('✓ Rider Settings सफलतापूर्वक सेव हो गई हैं।');
    } catch (error: any) {
      setMessage(
        'Rider Settings सेव करते समय Error: ' +
          (error?.message || 'Unknown Error')
      );
    } finally {
      setSavingRider(false);
    }
  }

  async function startGpsTest(rider: AnyRow) {
    if (!supabase || gpsBusy) return;

    if (!rider.active || !rider.on_duty) {
      setMessage('GPS Test के लिए Rider Active और On Duty होना चाहिए।');
      return;
    }

    const confirmed = window.confirm(
      `${
        rider.full_name || rider.rider_code
      } के लिए 15 मिनट का GPS Test शुरू करें?`
    );

    if (!confirmed) return;

    setGpsBusy(rider.id);
    setMessage('GPS Test Session शुरू हो रहा है...');

    try {
      const { error } = await supabase.rpc('admin_start_rider_gps_test', {
        p_rider_id: rider.id,
      });

      if (error) {
        setMessage('GPS Test शुरू नहीं हुआ: ' + error.message);
        return;
      }

      setMessage(
        '✓ GPS Test शुरू हो गया। अब Rider के फोन में Rider Panel खोलें।'
      );

      await loadGpsTestData();
    } finally {
      setGpsBusy(null);
    }
  }

  async function stopGpsTest(rider: AnyRow) {
    if (!supabase || gpsBusy) return;

    setGpsBusy(rider.id);

    try {
      const { error } = await supabase.rpc('admin_stop_rider_gps_test', {
        p_rider_id: rider.id,
      });

      if (error) {
        setMessage('GPS Test बंद नहीं हुआ: ' + error.message);
        return;
      }

      setMessage('GPS Test बंद कर दिया गया और Test Location हटा दी गई।');
      await loadGpsTestData();
    } finally {
      setGpsBusy(null);
    }
  }

  function getGpsSession(riderId: string) {
    return gpsSessions.find(
      (session) =>
        session.rider_id === riderId &&
        session.is_active === true &&
        new Date(session.expires_at).getTime() > Date.now()
    );
  }

  function getGpsLocation(riderId: string) {
    return gpsLocations.find((location) => location.rider_id === riderId);
  }

  async function updateOrder(
    orderId: string,
    changes: AnyRow,
    successMessage: string
  ) {
    if (!supabase || busy) return;

    setBusy(true);
    setMessage('');

    const { error } = await supabase
      .from('delivery_orders')
      .update(changes)
      .eq('id', orderId);

    if (error) {
      setMessage('अपडेट नहीं हुआ: ' + error.message);
    } else {
      setMessage(successMessage);
      await loadData();
    }

    setBusy(false);
  }

  async function assignRider(order: AnyRow, riderId: string) {
    if (!riderId) {
      if (order.status === 'delivered' || order.status === 'out_for_delivery') {
        setMessage('इस ऑर्डर से Rider हटाने से पहले Admin से पुष्टि करें।');
        return;
      }

      await updateOrder(
        order.id,
        { rider_id: null },
        'Rider Assignment हटा दिया गया।'
      );
      return;
    }

    if (order.status === 'delivered' || order.status === 'cancelled') {
      setMessage('Delivered या Cancelled ऑर्डर असाइन नहीं किया जा सकता।');
      return;
    }

    await updateOrder(
      order.id,
      {
        rider_id: riderId,
        fulfillment_by: 'kanha',
      },
      'Rider सफलतापूर्वक असाइन हो गया।'
    );
  }

  async function updateStatus(orderId: string, status: string) {
    if (status === 'delivered') {
      setMessage(
        'Delivered Status Admin सीधे सेट नहीं कर सकता। Rider को ग्राहक का सही OTP Verify करना होगा।'
      );
      return;
    }

    if (!STATUS_OPTIONS.some((item) => item.value === status)) {
      setMessage('अमान्य Delivery Status।');
      return;
    }

    await updateOrder(orderId, { status }, 'Delivery Status अपडेट हो गया।');
  }

  function getWorkload(riderId: string) {
    return orders.filter(
      (order) =>
        order.rider_id === riderId &&
        !['delivered', 'cancelled', 'failed'].includes(order.status)
    ).length;
  }

  function getOrderPincode(order: AnyRow) {
    return String(
      addresses.find((address) => address.id === order.address_id)?.pincode ||
        ''
    ).trim();
  }

  async function autoAssign() {
    if (!supabase || busy || savingRider || autoAssigning) return;

    const eligibleRiders = riders.filter(
      (rider) => rider.active && rider.on_duty
    );

    if (eligibleRiders.length === 0) {
      setMessage('कोई Active और On Duty Rider उपलब्ध नहीं है।');
      return;
    }

    const unassignedOrders = orders.filter(
      (order) =>
        !order.rider_id &&
        order.status === 'pending' &&
        order.fulfillment_by !== 'external'
    );

    if (unassignedOrders.length === 0) {
      setMessage('कोई Pending और बिना Rider वाला ऑर्डर नहीं मिला।');
      return;
    }

    setAutoAssigning(true);
    setMessage('Riders को ऑर्डर असाइन किए जा रहे हैं...');

    let assignedCount = 0;
    let skippedCount = 0;
    let errorMessage = '';

    try {
      const workload = new Map<string, number>();

      eligibleRiders.forEach((rider) => {
        workload.set(rider.id, getWorkload(rider.id));
      });

      for (const order of unassignedOrders) {
        const pincode = getOrderPincode(order);

        if (!pincode) {
          skippedCount++;
          continue;
        }

        const matchingRiders = eligibleRiders
          .filter((rider) => {
            const riderPins = (rider.service_pincodes || []).map(
              (pin: string) => String(pin).trim()
            );

            const currentWorkload = workload.get(rider.id) || 0;
            const capacity = Number(rider.max_active_orders || 10);

            return riderPins.includes(pincode) && currentWorkload < capacity;
          })
          .sort(
            (a, b) => (workload.get(a.id) || 0) - (workload.get(b.id) || 0)
          );

        if (matchingRiders.length === 0) {
          skippedCount++;
          continue;
        }

        const selectedRider = matchingRiders[0];

        const { error } = await supabase
          .from('delivery_orders')
          .update({
            rider_id: selectedRider.id,
            fulfillment_by: 'kanha',
          })
          .eq('id', order.id)
          .is('rider_id', null)
          .eq('status', 'pending');

        if (error) {
          errorMessage = error.message;
          break;
        }

        workload.set(
          selectedRider.id,
          (workload.get(selectedRider.id) || 0) + 1
        );

        assignedCount++;
      }

      await loadData();

      if (errorMessage) {
        setMessage(
          assignedCount + ' ऑर्डर असाइन हुए। आगे Error: ' + errorMessage
        );
      } else {
        setMessage(
          'Auto Assignment पूरा हुआ। ' +
            assignedCount +
            ' ऑर्डर असाइन हुए। ' +
            skippedCount +
            ' ऑर्डर PIN Code, Duty या Capacity के कारण छोड़े गए।'
        );
      }
    } catch (error: any) {
      setMessage(
        'Auto Assignment में Error: ' + (error?.message || 'Unknown Error')
      );
    } finally {
      setAutoAssigning(false);
    }
  }

  const riderName = (riderId: string) => {
    const rider = riders.find((item) => item.id === riderId);
    if (!rider) return 'Rider उपलब्ध नहीं';
    return rider.full_name || rider.rider_code || 'Rider';
  };

  const statusName = (status: string) =>
    STATUS_OPTIONS.find((item) => item.value === status)?.label ||
    status ||
    '-';

  const activeRiders = riders.filter((rider) => rider.active);
  const onDutyRiders = activeRiders.filter((rider) => rider.on_duty);

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <div>
          <div style={styles.eyebrow}>KANHA BITES • OPERATIONS</div>
          <h1 style={styles.title}>Delivery Management</h1>
          <p style={styles.subtitle}>
            Rider Management, Assignment और Delivery Status
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading || busy}
          style={styles.secondaryButton}
        >
          ↻ Refresh
        </button>
      </header>

      {message && (
        <div role="alert" style={styles.message}>
          {message}
        </div>
      )}

      <section style={styles.summary}>
        <div style={styles.stat}>
          <strong>{orders.length}</strong>
          <span>लोड हुए ऑर्डर</span>
        </div>
        <div style={styles.stat}>
          <strong>{activeRiders.length}</strong>
          <span>Active Riders</span>
        </div>
        <div style={styles.stat}>
          <strong>{onDutyRiders.length}</strong>
          <span>On Duty Riders</span>
        </div>
        <div style={styles.stat}>
          <strong>
            {
              orders.filter(
                (order) => order.status === 'pending' && !order.rider_id
              ).length
            }
          </strong>
          <span>बिना Rider वाले Pending Orders</span>
        </div>
      </section>

      <section style={styles.section}>
        <h2 style={styles.sectionTitle}>Rider Management</h2>
        <p style={styles.sectionText}>
          Rider का Service Area, PIN Code, Capacity और Duty Status यहाँ
          नियंत्रित करें।
        </p>

        {riders.length === 0 ? (
          <div style={styles.empty}>अभी कोई Rider Profile उपलब्ध नहीं है।</div>
        ) : (
          <div style={styles.orderList}>
            {riders.map((rider) => {
              const draft = drafts[rider.id] || {};
              const session = getGpsSession(rider.id);
              const location = getGpsLocation(rider.id);
              const isGpsActive = Boolean(session);
              const mapUrl = location
                ? `https://www.google.com/maps?q=${location.latitude},${location.longitude}`
                : '';

              return (
                <article key={rider.id} style={styles.card}>
                  <div style={styles.cardHeader}>
                    <div>
                      <h3 style={styles.orderTitle}>
                        {rider.full_name || rider.rider_code}
                      </h3>
                      <span style={styles.dateText}>
                        {rider.rider_code} •{' '}
                        {rider.phone || 'मोबाइल उपलब्ध नहीं'}
                      </span>
                    </div>
                    <span style={styles.statusBadge}>
                      {rider.active ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  <div style={styles.infoGrid}>
                    <div>
                      <span style={styles.label}>Current Workload</span>
                      <strong>{getWorkload(rider.id)}</strong>
                    </div>
                    <div>
                      <span style={styles.label}>Current Duty</span>
                      <strong>{rider.on_duty ? 'On Duty' : 'Off Duty'}</strong>
                    </div>
                  </div>

                  <label style={styles.fieldLabel}>Service Area</label>
                  <input
                    value={draft.service_area || ''}
                    onChange={(event) =>
                      updateDraft(rider.id, 'service_area', event.target.value)
                    }
                    placeholder="जैसे: Murlipura"
                    style={styles.input}
                    disabled={busy}
                  />

                  <label style={styles.fieldLabel}>
                    Service PIN Codes (Comma Separated)
                  </label>
                  <input
                    value={draft.service_pincodes || ''}
                    onChange={(event) =>
                      updateDraft(
                        rider.id,
                        'service_pincodes',
                        event.target.value
                      )
                    }
                    placeholder="जैसे: 302013, 302039"
                    style={styles.input}
                    disabled={busy}
                  />

                  <label style={styles.fieldLabel}>
                    Maximum Active Deliveries
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="200"
                    value={draft.max_active_orders || '10'}
                    onChange={(event) =>
                      updateDraft(
                        rider.id,
                        'max_active_orders',
                        event.target.value
                      )
                    }
                    style={styles.input}
                    disabled={busy}
                  />

                  <label style={styles.dutyLabel}>
                    <input
                      type="checkbox"
                      checked={Boolean(draft.on_duty)}
                      onChange={(event) =>
                        updateDraft(rider.id, 'on_duty', event.target.checked)
                      }
                      disabled={busy || !rider.active}
                    />
                    Rider को On Duty रखें
                  </label>

                  <button
                    type="button"
                    style={styles.saveButton}
                    onClick={() => void saveRider(rider)}
                    disabled={
                      savingRider || autoAssigning || busy || !rider.active
                    }
                  >
                    {savingRider ? 'Saving...' : 'Save Rider Settings'}
                  </button>

                  <div style={styles.gpsPanel}>
                    <h3 style={styles.gpsTitle}>📍 Admin GPS Test Mode</h3>
                    <p style={styles.gpsDescription}>
                      यह 15 मिनट का अलग GPS टेस्ट है। इसकी Location Customer
                      Tracking में नहीं दिखाई जाएगी।
                    </p>

                    <div style={styles.gpsStatus}>
                      <strong>
                        {isGpsActive
                          ? 'TEST SESSION ACTIVE'
                          : 'TEST SESSION INACTIVE'}
                      </strong>
                      {session && (
                        <span>
                          समाप्ति:{' '}
                          {new Date(session.expires_at).toLocaleTimeString(
                            'en-IN'
                          )}
                        </span>
                      )}
                    </div>

                    {location ? (
                      <div style={styles.locationBox}>
                        <div>
                          Latitude: {Number(location.latitude).toFixed(6)}
                        </div>
                        <div>
                          Longitude: {Number(location.longitude).toFixed(6)}
                        </div>
                        {location.accuracy != null && (
                          <div>
                            Accuracy: {Math.round(location.accuracy)} मीटर
                          </div>
                        )}
                        <div>
                          Last Update:{' '}
                          {new Date(location.updated_at).toLocaleTimeString(
                            'en-IN'
                          )}
                        </div>
                        <a
                          href={mapUrl}
                          target="_blank"
                          rel="noreferrer"
                          style={styles.mapLink}
                        >
                          Google Maps पर Location देखें ↗
                        </a>
                      </div>
                    ) : (
                      <div style={styles.noLocation}>
                        {isGpsActive
                          ? 'Rider GPS Location की प्रतीक्षा है...'
                          : 'अभी कोई Test Location उपलब्ध नहीं है।'}
                      </div>
                    )}

                    <div style={styles.gpsButtons}>
                      <button
                        type="button"
                        style={styles.gpsStartButton}
                        onClick={() => void startGpsTest(rider)}
                        disabled={
                          gpsBusy !== null ||
                          isGpsActive ||
                          !rider.active ||
                          !rider.on_duty
                        }
                      >
                        {gpsBusy === rider.id
                          ? 'Processing...'
                          : 'Start GPS Test'}
                      </button>

                      <button
                        type="button"
                        style={styles.gpsStopButton}
                        onClick={() => void stopGpsTest(rider)}
                        disabled={gpsBusy !== null || !isGpsActive}
                      >
                        Stop Test
                      </button>
                    </div>

                    {!rider.active || !rider.on_duty ? (
                      <small style={styles.gpsWarning}>
                        GPS Test शुरू करने के लिए Rider Active और On Duty होना
                        चाहिए।
                      </small>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section style={styles.assignmentPanel}>
        <div>
          <h2 style={styles.panelTitle}>Automatic Assignment</h2>
          <p style={styles.panelText}>
            केवल Active और On Duty Riders को उनके PIN Code और उपलब्ध Delivery
            Capacity के अनुसार Pending Orders असाइन होंगे।
          </p>
        </div>

        <button
          type="button"
          onClick={() => void autoAssign()}
          disabled={
            loading ||
            busy ||
            savingRider ||
            autoAssigning ||
            onDutyRiders.length === 0
          }
          style={styles.autoButton}
        >
          {autoAssigning ? 'Processing...' : 'Auto Assign Riders'}
        </button>
      </section>

      {loading ? (
        <div style={styles.empty}>डेटा लोड हो रहा है...</div>
      ) : orders.length === 0 ? (
        <div style={styles.empty}>अभी कोई Delivery Order उपलब्ध नहीं है।</div>
      ) : (
        <section style={styles.orderList}>
          <h2 style={styles.sectionTitle}>Delivery Orders</h2>

          {orders.map((order) => (
            <article key={order.id} style={styles.card}>
              <div style={styles.cardHeader}>
                <div>
                  <h3 style={styles.orderTitle}>
                    Order: {String(order.id).slice(0, 8)}
                  </h3>
                  <span style={styles.dateText}>
                    Delivery Date: {order.delivery_date || '-'}
                  </span>
                </div>
                <span style={styles.statusBadge}>
                  {statusName(order.status)}
                </span>
              </div>

              <div style={styles.infoGrid}>
                <div>
                  <span style={styles.label}>Meal Slot</span>
                  <strong>{order.meal_slot || '-'}</strong>
                </div>
                <div>
                  <span style={styles.label}>Order Source</span>
                  <strong>{order.order_source || '-'}</strong>
                </div>
                <div>
                  <span style={styles.label}>PIN Code</span>
                  <strong>{getOrderPincode(order) || 'उपलब्ध नहीं'}</strong>
                </div>
                <div>
                  <span style={styles.label}>Fulfillment</span>
                  <strong>{order.fulfillment_by || '-'}</strong>
                </div>
                <div>
                  <span style={styles.label}>Assigned Rider</span>
                  <strong>
                    {order.rider_id
                      ? riderName(order.rider_id)
                      : 'अभी असाइन नहीं'}
                  </strong>
                </div>
              </div>

              <label style={styles.fieldLabel}>
                Rider Assign / Change / Remove
              </label>

              <select
                value={order.rider_id || ''}
                disabled={
                  busy ||
                  order.status === 'delivered' ||
                  order.status === 'cancelled'
                }
                onChange={(event) =>
                  void assignRider(order, event.target.value)
                }
                style={styles.select}
              >
                <option value="">Rider हटाएँ / असाइन नहीं</option>
                {activeRiders.map((rider) => (
                  <option key={rider.id} value={rider.id}>
                    {(rider.full_name || rider.rider_code || 'Rider') +
                      ' • ' +
                      rider.rider_code +
                      (rider.on_duty ? ' • On Duty' : ' • Off Duty')}
                  </option>
                ))}
              </select>

              <label style={styles.fieldLabel}>Delivery Status</label>
              <select
                value={order.status || 'pending'}
                disabled={busy}
                onChange={(event) =>
                  void updateStatus(order.id, event.target.value)
                }
                style={styles.select}
              >
                
                {STATUS_OPTIONS.map((status) => (
                  <option
                    key={status.value}
                    value={status.value}
                    disabled={status.value === 'delivered'}
                  >
                    {status.label}
                    {status.value === 'delivered'
                      ? ' (OTP Verification जरूरी)'
                      : ''}
                  </option>
                ))}
              </select>
            </article>
          ))}
        </section>
      )}

      <p style={styles.note}>
        Automatic Assignment PIN Code, Duty Status और Workload/Capacity के आधार
        पर काम करता है। PIN Code उपलब्ध न होने या कोई योग्य Rider न मिलने पर
        ऑर्डर बिना Assignment के रहेगा। Manual Assignment Admin के नियंत्रण में
        रहेगा।
      </p>
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    maxWidth: 1050,
    margin: '0 auto',
    padding: '22px 16px 48px',
    color: '#18352b',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 14,
    flexWrap: 'wrap',
    marginBottom: 20,
  },
  eyebrow: {
    color: '#b66a2c',
    fontSize: 11,
    fontWeight: 800,
    letterSpacing: 1.5,
  },
  title: {
    margin: '6px 0',
    fontSize: 27,
    color: '#173d30',
  },
  subtitle: {
    margin: 0,
    color: '#718078',
    fontSize: 13,
  },
  secondaryButton: {
    border: '1px solid #cbd8cf',
    borderRadius: 9,
    padding: '10px 15px',
    background: 'white',
    color: '#1e563f',
    fontWeight: 700,
    cursor: 'pointer',
  },
  summary: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 12,
    padding: 16,
    background: '#f5f2e9',
    border: '1px solid #e8e1d2',
    borderRadius: 14,
    marginBottom: 22,
  },
  stat: {
    display: 'grid',
    gap: 4,
    minWidth: 130,
    padding: '3px 12px',
    borderLeft: '1px solid #ded8ca',
  },
  section: {
    marginBottom: 22,
  },
  sectionTitle: {
    color: '#173d30',
    fontSize: 19,
    margin: '0 0 7px',
  },
  sectionText: {
    color: '#718078',
    fontSize: 13,
    margin: '0 0 15px',
  },
  assignmentPanel: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    flexWrap: 'wrap',
    background: '#edf5ef',
    border: '1px solid #d6e6d9',
    borderRadius: 14,
    padding: 16,
    marginBottom: 20,
  },
  panelTitle: {
    margin: '0 0 5px',
    fontSize: 17,
    color: '#1e563f',
  },
  panelText: {
    margin: 0,
    color: '#617368',
    fontSize: 12,
    lineHeight: 1.5,
    maxWidth: 570,
  },
  autoButton: {
    border: 0,
    borderRadius: 9,
    padding: '12px 16px',
    background: '#1e563f',
    color: 'white',
    fontWeight: 800,
    cursor: 'pointer',
  },
  message: {
    background: '#f5f2e9',
    color: '#385b46',
    border: '1px solid #e1e5d8',
    padding: 12,
    borderRadius: 10,
    marginBottom: 16,
    fontSize: 13,
  },
  orderList: {
    display: 'grid',
    gap: 14,
  },
  card: {
    background: 'white',
    border: '1px solid #e4e9e3',
    borderRadius: 14,
    padding: 16,
    boxShadow: '0 3px 14px rgba(24,53,43,.04)',
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
    marginBottom: 14,
  },
  orderTitle: {
    margin: '0 0 5px',
    fontSize: 16,
    color: '#173d30',
  },
  dateText: {
    fontSize: 11,
    color: '#718078',
  },
  statusBadge: {
    background: '#f5f2e9',
    color: '#52645a',
    borderRadius: 20,
    padding: '6px 11px',
    fontSize: 11,
    fontWeight: 800,
  },
  infoGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
    gap: 12,
    marginBottom: 15,
  },
  label: {
    display: 'block',
    color: '#849087',
    fontSize: 11,
    marginBottom: 5,
  },
  fieldLabel: {
    display: 'block',
    color: '#52645a',
    fontSize: 12,
    fontWeight: 700,
    margin: '12px 0 6px',
  },
  input: {
    display: 'block',
    width: '100%',
    boxSizing: 'border-box',
    padding: 11,
    border: '1px solid #d9e0d9',
    borderRadius: 9,
    background: '#fff',
    color: '#18352b',
    fontSize: 13,
  },
  select: {
    display: 'block',
    width: '100%',
    padding: 11,
    border: '1px solid #d9e0d9',
    borderRadius: 9,
    background: '#fff',
    color: '#18352b',
    fontSize: 13,
  },
  dutyLabel: {
    display: 'flex',
    alignItems: 'center',
    gap: 9,
    margin: '14px 0',
    color: '#385b46',
    fontSize: 13,
    fontWeight: 700,
  },
  saveButton: {
    border: 0,
    borderRadius: 9,
    padding: '11px 15px',
    background: '#b66a2c',
    color: 'white',
    fontWeight: 800,
    cursor: 'pointer',
    width: '100%',
  },
  gpsPanel: {
    marginTop: 18,
    padding: 14,
    borderRadius: 12,
    background: '#f1f6f1',
    border: '1px solid #d7e5d8',
  },
  gpsTitle: {
    margin: '0 0 6px',
    fontSize: 15,
    color: '#1e563f',
  },
  gpsDescription: {
    margin: '0 0 12px',
    fontSize: 12,
    lineHeight: 1.5,
    color: '#64756a',
  },
  gpsStatus: {
    display: 'flex',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    fontSize: 12,
    color: '#1e563f',
    marginBottom: 10,
  },
  locationBox: {
    padding: 11,
    borderRadius: 9,
    background: 'white',
    border: '1px solid #e0e8df',
    fontSize: 12,
    lineHeight: 1.8,
    color: '#52645a',
    overflowWrap: 'anywhere',
  },
  noLocation: {
    padding: 11,
    borderRadius: 9,
    background: 'white',
    color: '#78847c',
    fontSize: 12,
  },
  mapLink: {
    display: 'inline-block',
    marginTop: 5,
    color: '#1e6847',
    fontWeight: 800,
    textDecoration: 'underline',
  },
  gpsButtons: {
    display: 'flex',
    gap: 9,
    flexWrap: 'wrap',
    marginTop: 12,
  },
  gpsStartButton: {
    flex: 1,
    minWidth: 130,
    border: 0,
    borderRadius: 8,
    padding: 11,
    background: '#1e563f',
    color: 'white',
    fontWeight: 800,
    cursor: 'pointer',
  },
  gpsStopButton: {
    flex: 1,
    minWidth: 100,
    border: '1px solid #d5b9ad',
    borderRadius: 8,
    padding: 11,
    background: '#fff7f3',
    color: '#9b432b',
    fontWeight: 800,
    cursor: 'pointer',
  },
  gpsWarning: {
    display: 'block',
    marginTop: 9,
    color: '#9b632d',
    fontSize: 11,
  },
  empty: {
    background: '#f7f6f0',
    border: '1px dashed #c9cfc8',
    borderRadius: 14,
    padding: 28,
    textAlign: 'center',
    color: '#68766e',
  },
  note: {
    color: '#738078',
    fontSize: 12,
    lineHeight: 1.6,
    marginTop: 18,
  },
};
