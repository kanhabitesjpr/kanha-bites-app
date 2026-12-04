
import { useCallback, useEffect, useState } from "react";
import { supabase } from "./lib/supabaseclient";

type DeliveryOrder = {
  id: string;
  delivery_date: string;
  meal_slot: string | null;
  order_source?: string | null;
  status: string;
  household_id: string | null;
  child_id: string | null;
  recipient_id?: string | null;
  address_id: string | null;
  rider_id?: string | null;
  fulfillment_by?: string | null;
  picked_up?: boolean;
  household?: any;
  child?: any;
  recipient?: any;
  address?: any;
  profile?: any;
};

function openGoogleMaps(address: any) {
  const destination = [
    address?.address,
    address?.landmark,
    address?.city,
    address?.pincode,
    "India",
  ]
    .filter(Boolean)
    .join(", ");

  if (!destination.trim() || destination === "India") {
    window.alert("इस डिलीवरी का पूरा पता उपलब्ध नहीं है।");
    return;
  }

  const url =
    "https://www.google.com/maps/dir/?api=1&destination=" +
    encodeURIComponent(destination) +
    "&travelmode=driving";

  window.open(url, "_blank", "noopener,noreferrer");
}

export default function RiderDeliveryOrders() {
  const [orders, setOrders] = useState<DeliveryOrder[]>([]);
  const [riderId, setRiderId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const loadOrders = useCallback(async () => {
    if (!supabase) {
      setMessage("Supabase कनेक्शन उपलब्ध नहीं है।");
      setLoading(false);
      return;
    }

    setLoading(true);
    setMessage("");

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;

      const user = authData.user;

      if (!user) {
        setOrders([]);
        setRiderId(null);
        setMessage("Rider Login नहीं मिला। दोबारा Login करें।");
        return;
      }

      const { data: rider, error: riderError } = await supabase
        .from("rider_profiles")
        .select("id")
        .eq("user_id", user.id)
        .eq("active", true)
        .maybeSingle();

      if (riderError) throw riderError;

      if (!rider) {
        setOrders([]);
        setRiderId(null);
        setMessage("आपका Active Rider Profile नहीं मिला। Admin से संपर्क करें।");
        return;
      }

      setRiderId(rider.id);

      const { data: deliveryOrders, error: ordersError } = await supabase
        .from("delivery_orders")
        .select("*")
        .eq("rider_id", rider.id)
        .eq("fulfillment_by", "kanha")
        .in("status", ["ready", "out_for_delivery"])
        .order("delivery_date", { ascending: true });

      if (ordersError) throw ordersError;

      const rows = deliveryOrders || [];

      if (rows.length === 0) {
        setOrders([]);
        return;
      }

      const orderIds = rows.map((order: any) => order.id);

      // Pickup की स्थिति delivery_events से पढ़ें।
      const { data: pickupEvents, error: eventsError } = await supabase
        .from("delivery_events")
        .select("order_id")
        .in("order_id", orderIds)
        .eq("status", "picked_up");

      if (eventsError) throw eventsError;

      const pickedUpOrderIds = new Set(
        (pickupEvents || []).map((event: any) => event.order_id)
      );

      const householdIds = [
        ...new Set(rows.map((order: any) => order.household_id).filter(Boolean)),
      ];

      const childIds = [
        ...new Set(rows.map((order: any) => order.child_id).filter(Boolean)),
      ];

      const recipientIds = [
        ...new Set(rows.map((order: any) => order.recipient_id).filter(Boolean)),
      ];

      const addressIds = [
        ...new Set(rows.map((order: any) => order.address_id).filter(Boolean)),
      ];

      const [
        householdsResult,
        childrenResult,
        recipientsResult,
        addressesResult,
      ] = await Promise.all([
        householdIds.length
          ? supabase
              .from("households")
              .select("id, parent_user_id, household_name")
              .in("id", householdIds)
          : Promise.resolve({ data: [], error: null }),

        childIds.length
          ? supabase
              .from("children")
              .select(
                "id, household_id, child_name, school_name, class_name, section, roll_number"
              )
              .in("id", childIds)
          : Promise.resolve({ data: [], error: null }),

        recipientIds.length
          ? supabase
              .from("household_recipients")
              .select("id, household_id, full_name, relationship")
              .in("id", recipientIds)
          : Promise.resolve({ data: [], error: null }),

        addressIds.length
          ? supabase
              .from("delivery_addresses")
              .select("id, household_id, address, landmark, city, pincode")
              .in("id", addressIds)
          : Promise.resolve({ data: [], error: null }),
      ]);

      const lookupError =
        householdsResult.error ||
        childrenResult.error ||
        recipientsResult.error ||
        addressesResult.error;

      if (lookupError) throw lookupError;

      const households = householdsResult.data || [];
      const children = childrenResult.data || [];
      const recipients = recipientsResult.data || [];
      const addresses = addressesResult.data || [];

      const parentUserIds = [
        ...new Set(
          households.map((item: any) => item.parent_user_id).filter(Boolean)
        ),
      ];

      const profilesResult = parentUserIds.length
        ? await supabase
            .from("profiles")
            .select("id, full_name, phone")
            .in("id", parentUserIds)
        : { data: [], error: null };

      if (profilesResult.error) throw profilesResult.error;

      const profiles = profilesResult.data || [];

      const completeOrders: DeliveryOrder[] = rows.map((order: any) => {
        const household = households.find(
          (item: any) => item.id === order.household_id
        );

        const child = children.find(
          (item: any) => item.id === order.child_id
        );

        const recipient = recipients.find(
          (item: any) => item.id === order.recipient_id
        );

        const address = addresses.find(
          (item: any) => item.id === order.address_id
        );

        const profile = profiles.find(
          (item: any) => item.id === household?.parent_user_id
        );

        return {
          ...order,
          household,
          child,
          recipient,
          address,
          profile,
          picked_up: pickedUpOrderIds.has(order.id),
        };
      });

      setOrders(completeOrders);
    } catch (error) {
      const detail =
        error instanceof Error
          ? error.message
          : "डिलीवरी ऑर्डर लोड नहीं हुए।";

      setOrders([]);
      setMessage("समस्या: " + detail);
    } finally {
      setLoading(false);
    }
  }, []);

  async function markPickedUp(orderId: string) {
    if (!supabase || !riderId) {
      setMessage("Rider Profile उपलब्ध नहीं है।");
      return;
    }

    if (busyOrderId) return;

    setBusyOrderId(orderId);
    setMessage("");

    try {
      const { data, error } = await supabase.rpc(
        "rider_mark_picked_up",
        { p_order_id: orderId }
      );

      if (error) throw error;

      if (data !== true) {
        throw new Error("Pickup की पुष्टि नहीं हुई।");
      }

      await loadOrders();

      setMessage("पैकेट सफलतापूर्वक Pickup हो गया।");
    } catch (error) {
      const detail =
        error instanceof Error
          ? error.message
          : "Pickup अपडेट नहीं हुआ।";

      setMessage("समस्या: " + detail);
    } finally {
      setBusyOrderId(null);
    }
  }

  async function markOutForDelivery(orderId: string) {
    if (!supabase || !riderId) {
      setMessage("Rider Profile उपलब्ध नहीं है।");
      return;
    }

    if (busyOrderId) return;

    setBusyOrderId(orderId);
    setMessage("");

    try {
      const { data, error } = await supabase.rpc(
        "rider_mark_out_for_delivery",
        { p_order_id: orderId }
      );

      if (error) throw error;

      if (data !== true) {
        throw new Error("Out for Delivery की पुष्टि नहीं हुई।");
      }

      await loadOrders();

      setMessage(
        "आप Delivery के लिए निकल चुके हैं। अब OTP Verification सेक्शन में Refresh Orders करें।"
      );
    } catch (error) {
      const detail =
        error instanceof Error
          ? error.message
          : "Delivery Status अपडेट नहीं हुआ।";

      setMessage("समस्या: " + detail);
    } finally {
      setBusyOrderId(null);
    }
  }

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  return (
    <section style={panelStyle}>
      <div style={sectionHeaderStyle}>
        <div>
          <h2 style={{ margin: 0 }}>मेरी डिलीवरी</h2>
          <p style={{ margin: "5px 0 0", color: "#647067" }}>
            Assigned, Pickup और Out for Delivery पैकेट
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOrders()}
          style={secondaryButtonStyle}
          disabled={loading || busyOrderId !== null}
        >
          {loading ? "लोड हो रहा है..." : "Refresh"}
        </button>
      </div>

      {message && (
        <div role="status" style={messageStyle}>
          {message}
        </div>
      )}

      {loading ? (
        <p>डिलीवरी ऑर्डर लोड हो रहे हैं...</p>
      ) : orders.length === 0 ? (
        <p>अभी आपके नाम कोई Active Delivery Order नहीं है।</p>
      ) : (
        orders.map((order) => {
          const isBreakfast =
            order.meal_slot === "breakfast" ||
            order.order_source === "adult_subscription" ||
            Boolean(order.recipient_id);

          const isBusy = busyOrderId === order.id;

          return (
            <article key={order.id} style={orderCardStyle}>
              <div style={sectionHeaderStyle}>
                <h3 style={{ margin: 0 }}>
                  Order #{order.id.slice(0, 8)}
                </h3>

                <span style={statusStyle}>
                  {order.status === "ready"
                    ? order.picked_up
                      ? "Picked Up"
                      : "Ready / Assigned"
                    : "Out for Delivery"}
                </span>
              </div>

              <div style={serviceBadgeStyle}>
                {isBreakfast
                  ? "🍱 Morning Breakfast"
                  : "🎒 Kids Tiffin / Lunch"}
              </div>

              <p>
                <strong>ग्राहक:</strong>{" "}
                {order.profile?.full_name || "नाम उपलब्ध नहीं"}
              </p>

              <p>
                <strong>मोबाइल:</strong>{" "}
                {order.profile?.phone || "नंबर उपलब्ध नहीं"}
              </p>

              {isBreakfast ? (
                <>
                  <p>
                    <strong>Breakfast Recipient:</strong>{" "}
                    {order.recipient?.full_name || "नाम उपलब्ध नहीं"}
                  </p>

                  <p>
                    <strong>Relationship:</strong>{" "}
                    {order.recipient?.relationship || "-"}
                  </p>
                </>
              ) : (
                <>
                  <p>
                    <strong>बच्चा:</strong>{" "}
                    {order.child?.child_name || "उपलब्ध नहीं"}
                  </p>

                  {order.child?.school_name && (
                    <p>
                      <strong>स्कूल:</strong> {order.child.school_name}
                      {order.child?.class_name
                        ? " • Class " + order.child.class_name
                        : ""}
                      {order.child?.section
                        ? " - " + order.child.section
                        : ""}
                    </p>
                  )}

                  {order.child?.roll_number && (
                    <p>
                      <strong>Roll Number:</strong>{" "}
                      {order.child.roll_number}
                    </p>
                  )}
                </>
              )}

              <p>
                <strong>Household:</strong>{" "}
                {order.household?.household_name || "-"}
              </p>

              <p>
                <strong>पता:</strong>{" "}
                {order.address?.address || "पता उपलब्ध नहीं"}
              </p>

              <p>
                <strong>लैंडमार्क:</strong>{" "}
                {order.address?.landmark || "-"}
              </p>

              <p>
                <strong>शहर / पिनकोड:</strong>{" "}
                {order.address?.city || "-"} /{" "}
                {order.address?.pincode || "-"}
              </p>

              <p>
                <strong>डिलीवरी तारीख:</strong> {order.delivery_date}
              </p>

              <p>
                <strong>Meal Slot:</strong> {order.meal_slot || "-"}
              </p>

              <div style={actionRowStyle}>
                <button
                  type="button"
                  onClick={() => openGoogleMaps(order.address)}
                  style={secondaryButtonStyle}
                >
                  Google Maps में रास्ता देखें
                </button>

                {order.status === "ready" && !order.picked_up && (
                  <button
                    type="button"
                    disabled={isBusy || busyOrderId !== null}
                    onClick={() => void markPickedUp(order.id)}
                    style={primaryButtonStyle}
                  >
                    {isBusy ? "अपडेट हो रहा है..." : "पैकेट Pickup किया"}
                  </button>
                )}

                {order.status === "ready" && order.picked_up && (
                  <button
                    type="button"
                    disabled={isBusy || busyOrderId !== null}
                    onClick={() => void markOutForDelivery(order.id)}
                    style={primaryButtonStyle}
                  >
                    {isBusy
                      ? "अपडेट हो रहा है..."
                      : "ग्राहक के पास Delivery के लिए निकले"}
                  </button>
                )}
              </div>

              {order.status === "ready" && order.picked_up && (
                <p style={pickedUpMessageStyle}>
                  पैकेट Pickup हो चुका है। ग्राहक के पते पर निकलने के बाद
                  Delivery के लिए निकले बटन दबाएँ।
                </p>
              )}

              {order.status === "out_for_delivery" && (
                <p style={pickedUpMessageStyle}>
                  आप Delivery के लिए निकल चुके हैं। ग्राहक से OTP लेकर
                  Delivery OTP Verification सेक्शन में डिलीवरी पूरी करें।
                </p>
              )}
            </article>
          );
        })
      )}
    </section>
  );
}

const panelStyle: React.CSSProperties = {
  background: "#fff",
  color: "#243329",
  padding: 18,
  marginTop: 18,
  borderRadius: 16,
  border: "1px solid #e5e9e5",
};

const sectionHeaderStyle: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 12,
};

const orderCardStyle: React.CSSProperties = {
  border: "1px solid #e1e7e1",
  padding: 16,
  marginTop: 14,
  borderRadius: 12,
  background: "#fffefa",
};

const statusStyle: React.CSSProperties = {
  display: "inline-block",
  padding: "5px 10px",
  borderRadius: 20,
  background: "#edf5ee",
  color: "#21633c",
  fontSize: 12,
  fontWeight: 700,
};

const serviceBadgeStyle: React.CSSProperties = {
  display: "inline-block",
  marginTop: 12,
  padding: "6px 11px",
  borderRadius: 8,
  background: "#fff1dc",
  color: "#87551a",
  fontSize: 13,
  fontWeight: 700,
};

const actionRowStyle: React.CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  gap: 10,
  marginTop: 14,
};

const primaryButtonStyle: React.CSSProperties = {
  border: 0,
  borderRadius: 9,
  padding: "10px 14px",
  background: "#1e563f",
  color: "white",
  fontWeight: 700,
  cursor: "pointer",
};

const secondaryButtonStyle: React.CSSProperties = {
  border: "1px solid #cbd8cf",
  borderRadius: 9,
  padding: "10px 14px",
  background: "#f7faf7",
  color: "#1e563f",
  fontWeight: 700,
  cursor: "pointer",
};

const messageStyle: React.CSSProperties = {
  padding: 12,
  borderRadius: 9,
  marginTop: 14,
  background: "#fff4e5",
  color: "#8a4b10",
};

const pickedUpMessageStyle: React.CSSProperties = {
  color: "#21633c",
  fontWeight: 600,
  marginTop: 14,
};
