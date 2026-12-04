import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { supabase } from './lib/supabaseclient';

type Props = {
  user: any;
  onSubscriptionCreated?: () => void;
};

type ServiceType = 'kids' | 'breakfast';

type DeliveryAddress = {
  id: string;
  address: string;
  city: string;
  pincode: string;
  is_primary: boolean;
};

function getLocalDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDays(dateString: string, days: number) {
  const date = new Date(`${dateString}T12:00:00`);
  date.setDate(date.getDate() + days);
  return getLocalDate(date);
}

export default function CustomerSubscription({
  user,
  onSubscriptionCreated,
}: Props) {
  const [serviceType, setServiceType] = useState<ServiceType>('kids');
  const [plans, setPlans] = useState<any[]>([]);
  const [children, setChildren] = useState<any[]>([]);
  const [recipients, setRecipients] = useState<any[]>([]);
  const [addresses, setAddresses] = useState<DeliveryAddress[]>([]);
  const [existingSubscriptions, setExistingSubscriptions] = useState<any[]>([]);

  const [childId, setChildId] = useState('');
  const [recipientId, setRecipientId] = useState('');
  const [addressId, setAddressId] = useState('');
  const [planId, setPlanId] = useState('');
  const [startDate, setStartDate] = useState(getLocalDate());

  const [householdId, setHouseholdId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [addingRecipient, setAddingRecipient] = useState(false);
  const [showRecipientForm, setShowRecipientForm] = useState(false);

  const [newRecipientName, setNewRecipientName] = useState('');
  const [newRelationship, setNewRelationship] = useState('self');
  const [newAgeGroup, setNewAgeGroup] = useState('');
  const [newFoodPreferences, setNewFoodPreferences] = useState('');
  const [newAllergyNotes, setNewAllergyNotes] = useState('');

  const [message, setMessage] = useState('');

  // Promo code and referral wallet
  const [promoCode, setPromoCode] = useState('');
  const [promoDiscount, setPromoDiscount] = useState(0);
  const [promoApplied, setPromoApplied] = useState(false);
  const [promoLoading, setPromoLoading] = useState(false);
  const [walletBalance, setWalletBalance] = useState(0);
  const [useReferralCredit, setUseReferralCredit] = useState(true);

  const primaryAddress = useMemo(
    () => addresses.find((item) => item.is_primary) || null,
    [addresses]
  );

  const filteredPlans = useMemo(
    () => plans.filter((plan) => plan.category === serviceType),
    [plans, serviceType]
  );

  const selectedPlan = useMemo(
    () => filteredPlans.find((plan) => plan.id === planId) || null,
    [filteredPlans, planId]
  );

  const planAmount = Number(selectedPlan?.price || 0);
  const estimatedPromoDiscount = Math.min(
    planAmount,
    promoApplied ? promoDiscount : 0
  );
  const amountAfterPromo = Math.max(0, planAmount - estimatedPromoDiscount);
  const estimatedReferralCredit = useReferralCredit
    ? Math.min(walletBalance, amountAfterPromo)
    : 0;
  const estimatedPayable = Math.max(
    0,
    amountAfterPromo - estimatedReferralCredit
  );

  const subscribedChildIds = useMemo(
    () =>
      new Set(
        existingSubscriptions
          .filter((item) => item.child_id)
          .map((item) => item.child_id)
      ),
    [existingSubscriptions]
  );

  const subscribedRecipientIds = useMemo(
    () =>
      new Set(
        existingSubscriptions
          .filter((item) => item.recipient_id)
          .map((item) => item.recipient_id)
      ),
    [existingSubscriptions]
  );

  const loadWalletBalance = useCallback(async () => {
    if (!supabase || !user?.id) return;

    const { data, error } = await supabase
      .from('referral_wallet_transactions')
      .select('amount')
      .eq('user_id', user.id);

    if (error) {
      console.warn('Referral wallet could not be loaded:', error.message);
      return;
    }

    const balance = (data || []).reduce(
      (sum: number, row: any) => sum + Number(row.amount || 0),
      0
    );

    setWalletBalance(Math.max(0, balance));
  }, [user?.id]);

  const loadData = useCallback(async () => {
    if (!supabase || !user?.id) {
      setMessage('Database connection नहीं मिला।');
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
        setHouseholdId('');
        setPlans([]);
        setChildren([]);
        setRecipients([]);
        setAddresses([]);
        setExistingSubscriptions([]);
        setMessage('पहले बच्चे की जानकारी और डिलीवरी पता सेव करें।');
        return;
      }

      setHouseholdId(household.id);

      const [
        planResult,
        childResult,
        recipientResult,
        addressResult,
        subscriptionResult,
      ] = await Promise.all([
        supabase
          .from('plans')
          .select(
            'id, plan_name, category, price, duration_days, delivery_days_per_week, description'
          )
          .eq('active', true)
          .order('price', { ascending: true }),

        supabase
          .from('children')
          .select('id, child_name')
          .eq('household_id', household.id)
          .eq('active', true),

        supabase
          .from('household_recipients')
          .select(
            'id, full_name, relationship, age_group, food_preferences, allergy_notes'
          )
          .eq('household_id', household.id)
          .eq('active', true),

        supabase
          .from('delivery_addresses')
          .select('id, address, city, pincode, is_primary')
          .eq('household_id', household.id)
          .order('is_primary', { ascending: false }),

        supabase
          .from('subscriptions')
          .select('child_id, recipient_id, status')
          .eq('household_id', household.id)
          .in('status', ['pending', 'active']),
      ]);

      if (planResult.error) throw planResult.error;
      if (childResult.error) throw childResult.error;
      if (recipientResult.error) throw recipientResult.error;
      if (addressResult.error) throw addressResult.error;
      if (subscriptionResult.error) throw subscriptionResult.error;

      const loadedAddresses = (addressResult.data || []) as DeliveryAddress[];

      setPlans(planResult.data ?? []);
      setChildren(childResult.data ?? []);
      setRecipients(recipientResult.data ?? []);
      setAddresses(loadedAddresses);
      setExistingSubscriptions(subscriptionResult.data ?? []);

      const primary = loadedAddresses.find((item) => item.is_primary);

      if (serviceType === 'kids') {
        setAddressId(primary?.id || '');
      }

      await loadWalletBalance();
    } catch (error: any) {
      setMessage(
        'जानकारी लोड नहीं हुई: ' +
          (error?.message || 'कृपया दोबारा कोशिश करें।')
      );
    } finally {
      setLoading(false);
    }
  }, [user?.id, serviceType, loadWalletBalance]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // CustomerAddress broadcasts this event after saving/changing the primary address.
  // Reload here so the subscription form never keeps a stale address list.
  useEffect(() => {
    const handleAddressesUpdated = () => {
      void loadData();
    };

    window.addEventListener('kanha:addresses-updated', handleAddressesUpdated);
    return () => {
      window.removeEventListener(
        'kanha:addresses-updated',
        handleAddressesUpdated
      );
    };
  }, [loadData]);

  function resetDiscounts() {
    setPromoCode('');
    setPromoDiscount(0);
    setPromoApplied(false);
  }

  function changeService(service: ServiceType) {
    setServiceType(service);
    setPlanId('');
    setChildId('');
    setRecipientId('');
    setMessage('');
    resetDiscounts();

    if (service === 'kids') {
      setAddressId(primaryAddress?.id || '');
    } else {
      setAddressId('');
    }
  }

  function changePlan(id: string) {
    setPlanId(id);
    resetDiscounts();
  }

  async function applyPromoCode() {
    if (!supabase || !promoCode.trim()) {
      setMessage('कृपया Promo Code लिखें।');
      return;
    }

    if (!selectedPlan) {
      setMessage('पहले अपना Subscription Plan चुनें।');
      return;
    }

    setPromoLoading(true);
    setMessage('');

    try {
      const { data, error } = await supabase.rpc(
        'customer_validate_promo_code',
        {
          p_code: promoCode.trim().toUpperCase(),
          p_plan_id: planId,
        }
      );

      if (error) throw error;

      const result = Array.isArray(data) ? data[0] : data;

      if (!result?.valid) {
        setPromoApplied(false);
        setPromoDiscount(0);
        setMessage(result?.message || 'यह Promo Code मान्य नहीं है।');
        return;
      }

      const discount = Number(result.discount_amount || 0);

      if (!Number.isFinite(discount) || discount <= 0) {
        throw new Error('Promo Code का Discount सही नहीं है।');
      }

      setPromoDiscount(Math.min(discount, planAmount));
      setPromoApplied(true);
      setMessage('Promo Code लागू हो गया! 🎉');
    } catch (error: any) {
      setPromoApplied(false);
      setPromoDiscount(0);
      setMessage(
        'Promo Code जाँच नहीं हो सका: ' +
          (error?.message || 'कृपया दोबारा कोशिश करें।')
      );
    } finally {
      setPromoLoading(false);
    }
  }

  function removePromoCode() {
    resetDiscounts();
    setMessage('Promo Code हटा दिया गया।');
  }

  async function addRecipient() {
    if (!supabase || !householdId) return;

    if (!newRecipientName.trim()) {
      setMessage('Breakfast लेने वाले सदस्य का नाम लिखें।');
      return;
    }

    setAddingRecipient(true);
    setMessage('');

    try {
      const { data, error } = await supabase
        .from('household_recipients')
        .insert({
          household_id: householdId,
          full_name: newRecipientName.trim(),
          relationship: newRelationship,
          age_group: newAgeGroup || null,
          food_preferences: newFoodPreferences.trim() || null,
          allergy_notes: newAllergyNotes.trim() || null,
        })
        .select(
          'id, full_name, relationship, age_group, food_preferences, allergy_notes'
        )
        .single();

      if (error) throw error;

      setRecipients((current) => [...current, data]);
      setRecipientId(data.id);

      setNewRecipientName('');
      setNewRelationship('self');
      setNewAgeGroup('');
      setNewFoodPreferences('');
      setNewAllergyNotes('');

      setShowRecipientForm(false);
      setMessage('Breakfast सदस्य की जानकारी सेव हो गई।');
    } catch (error: any) {
      setMessage('जानकारी सेव नहीं हुई: ' + error.message);
    } finally {
      setAddingRecipient(false);
    }
  }

  async function submitSubscription(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!supabase || !householdId) {
      setMessage('आपकी Family Details नहीं मिलीं।');
      return;
    }

    if (!planId || !startDate) {
      setMessage('प्लान और शुरू होने की तारीख चुनना जरूरी है।');
      return;
    }

    if (serviceType === 'kids' && !childId) {
      setMessage('कृपया बच्चे का नाम चुनें।');
      return;
    }

    if (serviceType === 'breakfast' && !recipientId) {
      setMessage('कृपया Breakfast लेने वाले सदस्य को चुनें।');
      return;
    }

    if (serviceType === 'kids' && !primaryAddress) {
      setMessage(
        'Kids Tiffin के लिए पहले Customer Address में Primary Address सेट करें।'
      );
      return;
    }

    if (serviceType === 'breakfast' && !addressId) {
      setMessage('Breakfast के लिए डिलीवरी का पता चुनें।');
      return;
    }

    if (startDate < getLocalDate()) {
      setMessage('शुरू होने की तारीख आज या भविष्य की होनी चाहिए।');
      return;
    }

    if (!selectedPlan) {
      setMessage('कृपया इस Service का सही Plan चुनें।');
      return;
    }

    if (serviceType === 'kids' && subscribedChildIds.has(childId)) {
      setMessage('इस बच्चे की पहले से Pending या Active Subscription है।');
      return;
    }

    if (
      serviceType === 'breakfast' &&
      subscribedRecipientIds.has(recipientId)
    ) {
      setMessage(
        'इस सदस्य की पहले से Pending या Active Breakfast Subscription है।'
      );
      return;
    }

    const duration = Number(selectedPlan.duration_days);

    if (!Number.isInteger(duration) || duration <= 0) {
      setMessage('इस Plan की अवधि सही नहीं है। Admin से संपर्क करें।');
      return;
    }

    const selectedAddressId =
      serviceType === 'kids' ? primaryAddress!.id : addressId;

    if (!addresses.some((item) => item.id === selectedAddressId)) {
      setMessage('चुना हुआ डिलीवरी पता उपलब्ध नहीं है।');
      return;
    }

    setSaving(true);
    setMessage('');

    try {
      const endDate = addDays(startDate, duration - 1);

      // Server-side RPC must revalidate promo, wallet balance,
      // plan price, eligibility and duplicate subscriptions.
      const { data, error } = await supabase.rpc(
        'customer_create_subscription_with_discounts',
        {
          p_household_id: householdId,
          p_service_type: serviceType,
          p_child_id: serviceType === 'kids' ? childId : null,
          p_recipient_id: serviceType === 'breakfast' ? recipientId : null,
          p_plan_id: planId,
          p_address_id: selectedAddressId,
          p_start_date: startDate,
          p_end_date: endDate,
          p_promo_code: promoApplied ? promoCode.trim().toUpperCase() : null,
          p_use_referral_credit: useReferralCredit,
        }
      );

      if (error) throw error;

      const result = Array.isArray(data) ? data[0] : data;

      if (result?.success === false) {
        throw new Error(result.message || 'Subscription Request असफल हुई।');
      }

      setMessage(
        'आपकी Subscription Request भेज दी गई है! Admin Payment Verify करेगा। 🎉'
      );

      setExistingSubscriptions((current) => [
        ...current,
        {
          child_id: serviceType === 'kids' ? childId : null,
          recipient_id: serviceType === 'breakfast' ? recipientId : null,
          status: 'pending',
        },
      ]);

      setPlanId('');
      setChildId('');
      setRecipientId('');
      setStartDate(getLocalDate());
      resetDiscounts();

      if (serviceType === 'breakfast') {
        setAddressId('');
      } else {
        setAddressId(primaryAddress?.id || '');
      }

      await loadWalletBalance();
      onSubscriptionCreated?.();
    } catch (error: any) {
      setMessage(
        'Request सेव नहीं हुई: ' +
          (error?.message || 'कृपया दोबारा कोशिश करें।')
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={containerStyle}>
      <h2 style={{ marginTop: 0 }}>🍱 अपनी Service चुनें</h2>
      <p>आप किसके लिए भोजन की Subscription लेना चाहते हैं?</p>

      {loading ? (
        <p>जानकारी लोड हो रही है...</p>
      ) : (
        <>
          <div style={serviceRowStyle}>
            <button
              type="button"
              onClick={() => changeService('kids')}
              style={{
                ...serviceButtonStyle,
                ...(serviceType === 'kids' ? selectedServiceStyle : {}),
              }}
            >
              🎒 Kids Tiffin
            </button>

            <button
              type="button"
              onClick={() => changeService('breakfast')}
              style={{
                ...serviceButtonStyle,
                ...(serviceType === 'breakfast' ? selectedServiceStyle : {}),
              }}
            >
              ☀️ Morning Breakfast
            </button>
          </div>

          <h3>
            {serviceType === 'kids'
              ? 'बच्चों के Lunch Plans'
              : 'Morning Breakfast Plans'}
          </h3>

          {filteredPlans.length === 0 ? (
            <div style={noticeStyle}>
              <strong>
                {serviceType === 'kids'
                  ? 'Kids Tiffin Plans अभी उपलब्ध नहीं हैं।'
                  : 'Morning Breakfast Plans अभी सेट नहीं हुए हैं।'}
              </strong>
              <p style={{ margin: '6px 0 0' }}>
                Admin Panel में इस Category के Active Weekly और Monthly Plans
                बनने के बाद वे यहाँ दिखाई देंगे।
              </p>
            </div>
          ) : (
            filteredPlans.map((plan) => (
              <div
                key={plan.id}
                style={{
                  ...planStyle,
                  ...(planId === plan.id ? selectedPlanStyle : {}),
                }}
              >
                <strong>{plan.plan_name}</strong>
                <h3 style={{ margin: '8px 0' }}>₹{plan.price}</h3>
                <p>
                  {plan.duration_days} कैलेंडर दिन
                  {plan.delivery_days_per_week
                    ? ` | ${plan.delivery_days_per_week} डिलीवरी दिन प्रति सप्ताह`
                    : ''}
                </p>
                {plan.description && <p>{plan.description}</p>}
                <button
                  type="button"
                  onClick={() => changePlan(plan.id)}
                  style={{
                    ...choosePlanButtonStyle,
                    ...(planId === plan.id ? selectedChoosePlanStyle : {}),
                  }}
                >
                  {planId === plan.id ? '✓ यह Plan चुना गया' : 'यह Plan चुनें'}
                </button>
              </div>
            ))
          )}

          <form onSubmit={submitSubscription}>
            {serviceType === 'kids' ? (
              <>
                <label style={labelStyle}>बच्चे का नाम *</label>
                <select
                  required
                  value={childId}
                  onChange={(e) => setChildId(e.target.value)}
                  style={inputStyle}
                >
                  <option value="">बच्चा चुनें</option>
                  {children.map((child) => (
                    <option
                      key={child.id}
                      value={child.id}
                      disabled={subscribedChildIds.has(child.id)}
                    >
                      {child.child_name}
                      {subscribedChildIds.has(child.id)
                        ? ' — पहले से Subscription है'
                        : ''}
                    </option>
                  ))}
                </select>

                {children.length === 0 && (
                  <p style={helpStyle}>
                    पहले Customer Details में बच्चे की जानकारी जोड़ें।
                  </p>
                )}
              </>
            ) : (
              <>
                <label style={labelStyle}>Breakfast कौन लेगा? *</label>
                <select
                  required
                  value={recipientId}
                  onChange={(e) => setRecipientId(e.target.value)}
                  style={inputStyle}
                >
                  <option value="">सदस्य चुनें</option>
                  {recipients.map((recipient) => (
                    <option
                      key={recipient.id}
                      value={recipient.id}
                      disabled={subscribedRecipientIds.has(recipient.id)}
                    >
                      {recipient.full_name}
                      {subscribedRecipientIds.has(recipient.id)
                        ? ' — पहले से Subscription है'
                        : ''}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setShowRecipientForm((value) => !value)}
                  style={secondaryButtonStyle}
                >
                  + नया Breakfast सदस्य जोड़ें
                </button>

                {showRecipientForm && (
                  <div style={recipientFormStyle}>
                    <h4>नए सदस्य की जानकारी</h4>

                    <label style={labelStyle}>पूरा नाम *</label>
                    <input
                      required
                      value={newRecipientName}
                      onChange={(e) => setNewRecipientName(e.target.value)}
                      placeholder="सदस्य का नाम"
                      style={inputStyle}
                    />

                    <label style={labelStyle}>आपसे संबंध</label>
                    <select
                      value={newRelationship}
                      onChange={(e) => setNewRelationship(e.target.value)}
                      style={inputStyle}
                    >
                      <option value="self">स्वयं</option>
                      <option value="parent">माता / पिता</option>
                      <option value="spouse">पति / पत्नी</option>
                      <option value="child">बेटा / बेटी</option>
                      <option value="other">अन्य</option>
                    </select>

                    <label style={labelStyle}>आयु वर्ग (वैकल्पिक)</label>
                    <select
                      value={newAgeGroup}
                      onChange={(e) => setNewAgeGroup(e.target.value)}
                      style={inputStyle}
                    >
                      <option value="">आयु वर्ग चुनें</option>
                      <option value="3-5">3–5 वर्ष</option>
                      <option value="5-8">5–8 वर्ष</option>
                      <option value="8-10">8–10 वर्ष</option>
                      <option value="10-12">10–12 वर्ष</option>
                      <option value="12-15">12–15 वर्ष</option>
                      <option value="15+">15+ वर्ष</option>
                      <option value="adult">वयस्क</option>
                    </select>

                    <label style={labelStyle}>खाने की पसंद (वैकल्पिक)</label>
                    <textarea
                      value={newFoodPreferences}
                      onChange={(e) => setNewFoodPreferences(e.target.value)}
                      placeholder="जैसे कम मिर्च, कम तेल, Jain आदि"
                      style={inputStyle}
                    />

                    <label style={labelStyle}>
                      Allergy / विशेष सावधानी (वैकल्पिक)
                    </label>
                    <textarea
                      value={newAllergyNotes}
                      onChange={(e) => setNewAllergyNotes(e.target.value)}
                      placeholder="यदि कोई खाद्य एलर्जी हो तो लिखें"
                      style={inputStyle}
                    />

                    <button
                      type="button"
                      disabled={addingRecipient}
                      onClick={() => void addRecipient()}
                      style={secondaryButtonStyle}
                    >
                      {addingRecipient
                        ? 'सेव हो रहा है...'
                        : 'सदस्य की जानकारी सेव करें'}
                    </button>
                  </div>
                )}

                {recipients.length === 0 && !showRecipientForm && (
                  <p style={recipientHelpStyle}>
                    अभी कोई Breakfast सदस्य सेव नहीं है। ऊपर “नया Breakfast
                    सदस्य जोड़ें” दबाकर अपना या परिवार के सदस्य का नाम जोड़ें।
                  </p>
                )}

                {showRecipientForm && (
                  <p style={helpStyle}>
                    अपने लिए Breakfast लेना हो तो अपना नाम लिखें और संबंध में
                    “स्वयं” चुनें।
                  </p>
                )}
              </>
            )}

            {serviceType === 'kids' ? (
              <>
                <label style={labelStyle}>Kids Tiffin का Primary Address</label>
                {primaryAddress ? (
                  <div style={addressCardStyle}>
                    <strong>⭐ आपका मुख्य घर का पता</strong>
                    <p style={{ margin: '8px 0 4px' }}>
                      {primaryAddress.address}
                    </p>
                    <p style={{ margin: 0, color: '#68756b' }}>
                      {primaryAddress.city} – {primaryAddress.pincode}
                    </p>
                    <p style={addressHelpStyle}>
                      Kids Tiffin इसी पते पर डिलीवर होगा। इसे बदलने के लिए
                      Customer Address सेक्शन में Primary Address बदलें।
                    </p>
                  </div>
                ) : (
                  <div style={noticeStyle}>
                    <strong>Primary Address उपलब्ध नहीं है।</strong>
                    <p style={{ margin: '6px 0 0' }}>
                      पहले Customer Address में अपना घर का पता सेव करके उसे
                      Primary Address बनाएँ।
                    </p>
                  </div>
                )}
              </>
            ) : (
              <>
                <label style={labelStyle}>Breakfast का डिलीवरी पता *</label>
                <select
                  required
                  value={addressId}
                  onChange={(e) => setAddressId(e.target.value)}
                  style={inputStyle}
                >
                  <option value="">डिलीवरी का पता चुनें</option>
                  {addresses.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.address}, {item.city} - {item.pincode}
                      {item.is_primary ? ' (Primary)' : ''}
                    </option>
                  ))}
                </select>
              </>
            )}

            <label style={labelStyle}>Subscription शुरू होने की तारीख *</label>
            <input
              type="date"
              required
              min={getLocalDate()}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              style={inputStyle}
            />
            <p style={helpStyle}>
              चुने हुए Plan की अवधि में शुरू होने का दिन भी शामिल है।
            </p>

            {/* Promo Code */}
            <div style={discountCardStyle}>
              <h3 style={{ marginTop: 0 }}>🎟️ Promo Code</h3>
              <div style={promoRowStyle}>
                <input
                  value={promoCode}
                  onChange={(e) => {
                    setPromoCode(e.target.value.toUpperCase());
                    setPromoApplied(false);
                    setPromoDiscount(0);
                  }}
                  placeholder="अपना Promo Code लिखें"
                  maxLength={40}
                  style={{ ...inputStyle, marginBottom: 0, flex: 1 }}
                />
                <button
                  type="button"
                  disabled={promoLoading || !promoCode.trim() || !planId}
                  onClick={() => void applyPromoCode()}
                  style={secondaryButtonStyle}
                >
                  {promoLoading ? 'Checking...' : 'Apply'}
                </button>
              </div>

              {promoApplied && (
                <div style={successTextStyle}>
                  ✓ Promo Code लागू है। Discount: ₹{estimatedPromoDiscount}
                  <button
                    type="button"
                    onClick={removePromoCode}
                    style={removeButtonStyle}
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>

            {/* Referral wallet */}
            <div style={discountCardStyle}>
              <h3 style={{ marginTop: 0 }}>🎁 Referral Wallet</h3>
              <p style={{ margin: '6px 0' }}>
                उपलब्ध Referral Balance:{' '}
                <strong>₹{walletBalance.toFixed(2)}</strong>
              </p>
              <label style={checkboxLabelStyle}>
                <input
                  type="checkbox"
                  checked={useReferralCredit}
                  onChange={(e) => setUseReferralCredit(e.target.checked)}
                />
                इस Subscription में Referral Balance इस्तेमाल करें
              </label>
              <p style={helpStyle}>
                Referral Credit भविष्य की Subscription के भुगतान में इस्तेमाल
                किया जा सकता है।
              </p>
            </div>

            {/* Estimated bill */}
            {selectedPlan && (
              <div style={billCardStyle}>
                <h3 style={{ marginTop: 0 }}>Subscription Amount Summary</h3>
                <div style={billRowStyle}>
                  <span>Plan Amount</span>
                  <strong>₹{planAmount.toFixed(2)}</strong>
                </div>
                <div style={billRowStyle}>
                  <span>Promo Discount (अनुमानित)</span>
                  <strong>- ₹{estimatedPromoDiscount.toFixed(2)}</strong>
                </div>
                <div style={billRowStyle}>
                  <span>Referral Credit (अनुमानित)</span>
                  <strong>- ₹{estimatedReferralCredit.toFixed(2)}</strong>
                </div>
                <div style={billTotalStyle}>
                  <span>अनुमानित Payable</span>
                  <strong>₹{estimatedPayable.toFixed(2)}</strong>
                </div>
                <p style={helpStyle}>
                  अंतिम Discount और Payable Amount Server द्वारा दोबारा जाँचे
                  जाएँगे। Admin Verification के बाद ही Subscription Active होगी।
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={
                saving ||
                !planId ||
                filteredPlans.length === 0 ||
                addresses.length === 0 ||
                (serviceType === 'kids' && !primaryAddress)
              }
              style={buttonStyle}
            >
              {saving ? 'Request भेज रहे हैं...' : 'Subscription Request भेजें'}
            </button>
          </form>

          {addresses.length === 0 && (
            <p style={helpStyle}>
              पहले Customer Address में डिलीवरी का पता सेव करें।
            </p>
          )}
        </>
      )}

      {message && (
        <p role="status" style={messageStyle}>
          {message}
        </p>
      )}
    </div>
  );
}

const recipientHelpStyle: React.CSSProperties = {
  fontSize: 13,
  color: '#68756b',
  marginTop: 10,
  marginBottom: 16,
  lineHeight: 1.6,
  padding: '10px 12px',
  background: '#f2f6f0',
  borderRadius: 8,
  overflowWrap: 'anywhere',
};

const containerStyle: React.CSSProperties = {
  maxWidth: 650,
  margin: '20px auto',
  padding: 20,
  background: '#fffaf2',
  borderRadius: 14,
  border: '1px solid #eadfce',
};

const serviceRowStyle: React.CSSProperties = {
  display: 'flex',
  gap: 10,
  margin: '18px 0',
  flexWrap: 'wrap',
};

const serviceButtonStyle: React.CSSProperties = {
  flex: 1,
  minWidth: 130,
  padding: 14,
  background: '#ffffff',
  color: '#254735',
  border: '1px solid #b8cbbd',
  borderRadius: 10,
  fontSize: 15,
  fontWeight: 600,
  cursor: 'pointer',
};

const selectedServiceStyle: React.CSSProperties = {
  background: '#24543b',
  color: '#ffffff',
  border: '1px solid #24543b',
};

const planStyle: React.CSSProperties = {
  padding: 15,
  marginBottom: 12,
  background: 'white',
  border: '1px solid #ead7c5',
  borderRadius: 10,
};

const selectedPlanStyle: React.CSSProperties = {
  border: '2px solid #24543b',
  background: '#f5faf3',
};

const choosePlanButtonStyle: React.CSSProperties = {
  width: '100%',
  padding: 10,
  background: '#f0f5ef',
  color: '#24543b',
  border: '1px solid #b8cbbd',
  borderRadius: 8,
  fontWeight: 600,
  cursor: 'pointer',
};

const selectedChoosePlanStyle: React.CSSProperties = {
  background: '#24543b',
  color: '#ffffff',
  borderColor: '#24543b',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontWeight: 600,
  marginTop: 12,
};

const inputStyle: React.CSSProperties = {
  display: 'block',
  width: '100%',
  boxSizing: 'border-box',
  padding: 12,
  margin: '7px 0 14px',
  border: '1px solid #ccc',
  borderRadius: 8,
  fontSize: 16,
  background: '#ffffff',
};

const buttonStyle: React.CSSProperties = {
  padding: '11px 14px',
  minHeight: 44,
  width: '100%',
  boxSizing: 'border-box',
  background: '#24543b',
  color: 'white',
  border: 0,
  borderRadius: 8,
  fontSize: 15,
  fontWeight: 600,
  cursor: 'pointer',
  marginTop: 10,
};

const secondaryButtonStyle: React.CSSProperties = {
  padding: 11,
  background: '#f0f5ef',
  color: '#24543b',
  border: '1px solid #b8cbbd',
  borderRadius: 8,
  fontSize: 15,
  cursor: 'pointer',
};

const recipientFormStyle: React.CSSProperties = {
  marginTop: 14,
  padding: 15,
  background: '#ffffff',
  border: '1px solid #d9e5d9',
  borderRadius: 10,
};

const noticeStyle: React.CSSProperties = {
  padding: 12,
  background: '#fff3df',
  borderRadius: 8,
  marginBottom: 15,
  lineHeight: 1.5,
};

const addressCardStyle: React.CSSProperties = {
  padding: 14,
  margin: '7px 0 14px',
  background: '#f2f6f0',
  border: '1px solid #cbd9cb',
  borderRadius: 9,
  lineHeight: 1.5,
};

const addressHelpStyle: React.CSSProperties = {
  margin: '10px 0 0',
  color: '#68756b',
  fontSize: 13,
};

const helpStyle: React.CSSProperties = {
  fontSize: 13,
  color: '#68756b',
  marginTop: 8,
  marginBottom: 12,
  lineHeight: 1.5,
};

const messageStyle: React.CSSProperties = {
  marginTop: 15,
  padding: 12,
  background: '#edf5ed',
  color: '#24543b',
  borderRadius: 8,
  overflowWrap: 'anywhere',
};

const discountCardStyle: React.CSSProperties = {
  marginTop: 16,
  padding: 15,
  background: '#ffffff',
  border: '1px solid #d9e5d9',
  borderRadius: 10,
};

const promoRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  flexWrap: 'wrap',
};

const successTextStyle: React.CSSProperties = {
  color: '#24543b',
  fontSize: 13,
  marginTop: 12,
};

const removeButtonStyle: React.CSSProperties = {
  marginLeft: 10,
  border: 0,
  background: 'transparent',
  color: '#a33',
  cursor: 'pointer',
  textDecoration: 'underline',
};

const checkboxLabelStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 9,
  fontSize: 14,
  marginTop: 12,
};

const billCardStyle: React.CSSProperties = {
  marginTop: 16,
  padding: 15,
  background: '#f2f6f0',
  border: '1px solid #cbd9cb',
  borderRadius: 10,
};

const billRowStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  gap: 12,
  margin: '10px 0',
  fontSize: 14,
};

const billTotalStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  gap: 12,
  borderTop: '1px solid #cbd9cb',
  paddingTop: 12,
  marginTop: 12,
  fontSize: 17,
  fontWeight: 700,
  color: '#24543b',
};
