
import { useCallback, useEffect, useState } from "react";
import { supabase } from "./lib/supabaseclient";

type DeliveryOTPOrder = {
  id: string;
  delivery_date: string;
  meal_slot: string | null;
  status: string;
};

type CompletedDelivery = {
  id: string;
  delivery_date: string;
  meal_slot: string | null;
};

function getStatusLabel(status: string) {
  switch (status) {
    case "assigned":
      return "राइडर को Assign हुआ";
    case "picked_up":
      return "पैकेट Pickup हो गया";
    case "out_for_delivery":
      return "डिलीवरी के लिए निकला";
    case "delivered":
      return "डिलीवरी सफलतापूर्वक पूरी";
    default:
      return status;
  }
}

export default function RiderDeliveryOTP() {
  const [orders, setOrders] = useState<DeliveryOTPOrder[]>([]);
  const [otpValues, setOtpValues] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState<CompletedDelivery | null>(null);
  const [loading, setLoading] = useState(false);
  const [verifyingOrderId, setVerifyingOrderId] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (!supabase) {
      setMessage("Supabase कनेक्शन उपलब्ध नहीं है।");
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
        setMessage("राइडर लॉगिन नहीं मिला। दोबारा Login करें।");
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
        setMessage("Active Rider Profile नहीं मिला। Admin से संपर्क करें।");
        return;
      }

      const { data, error } = await supabase
        .from("delivery_orders")
        .select("id, delivery_date, meal_slot, status")
        .eq("rider_id", rider.id)
        .eq("status", "out_for_delivery")
        .order("delivery_date", { ascending: true });

      if (error) throw error;

      setOrders(data || []);

      setOtpValues((previous) => {
        const next: Record<string, string> = {};

        (data || []).forEach((order) => {
          next[order.id] = previous[order.id] || "";
        });

        return next;
      });
    } catch (error) {
      const detail =
        error instanceof Error
          ? error.message
          : "OTP वाले ऑर्डर लोड नहीं हुए।";

      setOrders([]);
      setMessage("समस्या: " + detail);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  async function verifyOTP(orderId: string) {
    if (!supabase) {
      setMessage("Supabase कनेक्शन उपलब्ध नहीं है।");
      return;
    }

    if (verifyingOrderId) return;

    const order = orders.find((item) => item.id === orderId);

    if (!order || order.status !== "out_for_delivery") {
      setMessage("OTP केवल Out for Delivery स्थिति में Verify किया जा सकता है।");
      return;
    }

    const otp = otpValues[orderId] || "";

    if (!/^\d{6}$/.test(otp)) {
      setMessage("कृपया 6 अंकों का सही OTP डालें।");
      return;
    }

    setVerifyingOrderId(orderId);
    setMessage("");
    setSuccess(null);

    try {
      const { data, error } = await supabase.rpc(
        "rider_verify_delivery_otp",
        {
          p_order_id: orderId,
          p_otp: otp,
        }
      );

      if (error) throw error;

      if (data === true) {
        const completedOrder: CompletedDelivery = {
          id: order.id,
          delivery_date: order.delivery_date,
          meal_slot: order.meal_slot,
        };

        setOtpValues((previous) => ({
          ...previous,
          [orderId]: "",
        }));

        setOrders((previous) =>
          previous.filter((item) => item.id !== orderId)
        );

        // Refresh the remaining active OTP orders first.
        await loadOrders();

        // Keep success separate so loading cannot clear it.
        setSuccess(completedOrder);
        setMessage("");
      } else {
        setMessage(
          "गलत OTP है या OTP की वैधता समाप्त हो गई है। कृपया ग्राहक से सही OTP लें।"
        );
      }
    } catch (error) {
      const detail =
        error instanceof Error
          ? error.message
          : "OTP Verify नहीं हुआ।";

      setMessage("समस्या: " + detail);
    } finally {
      setVerifyingOrderId(null);
    }
  }

  return (
    <section style={containerStyle}>
      <div style={headerStyle}>
        <div>
          <h2 style={{ margin: 0 }}>🔐 Delivery OTP Verification</h2>
          <p style={subtitleStyle}>
            ग्राहक को पैकेट देने के बाद ग्राहक से OTP लेकर डिलीवरी पूरी करें।
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOrders()}
          disabled={loading || verifyingOrderId !== null}
          style={refreshButtonStyle}
        >
          {loading ? "लोड हो रहा है..." : "Refresh Orders"}
        </button>
      </div>

      {success && (
        <div role="status" aria-live="polite" style={successStyle}>
          <div style={{ fontSize: 36 }}>🎉</div>
          <h3 style={{ margin: "8px 0" }}>
            OTP सफलतापूर्वक Verify हो गया!
          </h3>
          <strong>डिलीवरी सफलतापूर्वक पूरी कर दी गई है।</strong>

          <p style={{ margin: "10px 0 4px" }}>
            Order #{success.id.slice(0, 8)}
          </p>
          <p style={{ margin: "4px 0" }}>
            Delivery Date: {success.delivery_date}
          </p>
          <p style={{ margin: "4px 0" }}>
            Meal Slot: {success.meal_slot || "-"}
          </p>
          <strong>Order Status: DELIVERED</strong>

          <p style={{ margin: "10px 0 0", fontSize: 13 }}>
            अब यह पैकेट Pending OTP Deliveries में नहीं दिखाई देगा।
          </p>
        </div>
      )}

      {message && (
        <div role="alert" style={messageStyle}>
          {message}
        </div>
      )}

      {loading ? (
        <p>डिलीवरी ऑर्डर लोड हो रहे हैं...</p>
      ) : orders.length === 0 ? (
        <div style={emptyStyle}>
          <div style={{ fontSize: 32 }}>📦</div>
          <strong>अभी कोई Pending Delivery नहीं है।</strong>
          <p style={subtitleStyle}>
            Rider को Assign किए गए Active Orders यहाँ दिखाई देंगे।
          </p>
        </div>
      ) : (
        orders.map((order) => {
          const isVerifying = verifyingOrderId === order.id;
          const canVerify = order.status === "out_for_delivery";

          return (
            <article key={order.id} style={cardStyle}>
              <div style={orderHeaderStyle}>
                <h3 style={{ margin: 0 }}>
                  Order #{order.id.slice(0, 8)}
                </h3>

                <span
                  style={{
                    ...statusBadgeStyle,
                    ...(canVerify ? readyBadgeStyle : {}),
                  }}
                >
                  {getStatusLabel(order.status)}
                </span>
              </div>

              <p>
                <strong>Delivery Date:</strong> {order.delivery_date}
              </p>

              <p>
                <strong>Meal Slot:</strong> {order.meal_slot || "-"}
              </p>

              <p>
                <strong>Order Status:</strong> {order.status}
              </p>

              {canVerify ? (
                <div style={otpBoxStyle}>
                  <strong>📍 डिलीवरी पूरी करने के लिए OTP जरूरी है</strong>

                  <label htmlFor={`otp-${order.id}`} style={labelStyle}>
                    ग्राहक से 6 अंकों का OTP लें
                  </label>

                  <input
                    id={`otp-${order.id}`}
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={otpValues[order.id] || ""}
                    disabled={isVerifying}
                    onChange={(event) =>
                      setOtpValues((previous) => ({
                        ...previous,
                        [order.id]: event.target.value
                          .replace(/\D/g, "")
                          .slice(0, 6),
                      }))
                    }
                    placeholder="6 Digit OTP"
                    style={inputStyle}
                  />

                  <button
                    type="button"
                    disabled={
                      isVerifying ||
                      verifyingOrderId !== null ||
                      (otpValues[order.id] || "").length !== 6
                    }
                    onClick={() => void verifyOTP(order.id)}
                    style={{
                      ...verifyButtonStyle,
                      opacity:
                        isVerifying ||
                        verifyingOrderId !== null ||
                        (otpValues[order.id] || "").length !== 6
                          ? 0.6
                          : 1,
                    }}
                  >
                    {isVerifying
                      ? "OTP Verify हो रहा है..."
                      : "Verify OTP & Complete Delivery"}
                  </button>
                </div>
              ) : (
                <div style={waitingBoxStyle}>
                  <strong>⏳ OTP Verification अभी उपलब्ध नहीं है।</strong>
                  <p style={{ margin: "7px 0 0", fontSize: 14 }}>
                    {order.status === "assigned"
                      ? "पहले पैकेट Pickup करें।"
                      : "पैकेट को Out for Delivery स्थिति में करें।"}
                  </p>
                </div>
              )}
            </article>
          );
        })
      )}
    </section>
  );
}

const containerStyle: React.CSSProperties = {
  maxWidth: 750,
  margin: "20px auto",
  padding: 20,
  background: "#fffefa",
  color: "#243329",
  borderRadius: 16,
  border: "1px solid #e5e9e5",
};

const headerStyle: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 12,
};

const subtitleStyle: React.CSSProperties = {
  margin: "6px 0 0",
  color: "#647067",
  fontSize: 14,
};

const cardStyle: React.CSSProperties = {
  background: "white",
  padding: 16,
  marginTop: 15,
  borderRadius: 12,
  border: "1px solid #e1e7e1",
};

const orderHeaderStyle: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 10,
};

const statusBadgeStyle: React.CSSProperties = {
  padding: "5px 10px",
  borderRadius: 20,
  background: "#fff1dc",
  color: "#96520c",
  fontSize: 12,
  fontWeight: 700,
};

const readyBadgeStyle: React.CSSProperties = {
  background: "#edf5ee",
  color: "#21633c",
};

const otpBoxStyle: React.CSSProperties = {
  marginTop: 16,
  padding: 14,
  background: "#f5faf5",
  borderRadius: 10,
  border: "1px solid #e1e9e1",
};

const waitingBoxStyle: React.CSSProperties = {
  marginTop: 16,
  padding: 14,
  background: "#fff8ed",
  borderRadius: 10,
  border: "1px solid #f1dfc3",
  color: "#80521e",
};

const successStyle: React.CSSProperties = {
  marginTop: 16,
  padding: 20,
  borderRadius: 12,
  background: "#eaf8ee",
  border: "1px solid #9bd5aa",
  color: "#14532d",
  textAlign: "center",
};

const labelStyle: React.CSSProperties = {
  display: "block",
  fontWeight: 700,
  marginTop: 12,
  marginBottom: 8,
};

const inputStyle: React.CSSProperties = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  padding: 12,
  margin: "10px 0",
  borderRadius: 8,
  border: "1px solid #cbd8cf",
  fontSize: 20,
  letterSpacing: 5,
  textAlign: "center",
};

const refreshButtonStyle: React.CSSProperties = {
  padding: "10px 14px",
  background: "#2563eb",
  color: "white",
  border: 0,
  borderRadius: 8,
  fontWeight: 700,
  cursor: "pointer",
};

const verifyButtonStyle: React.CSSProperties = {
  padding: 12,
  width: "100%",
  background: "#166534",
  color: "white",
  border: 0,
  borderRadius: 8,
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

const emptyStyle: React.CSSProperties = {
  textAlign: "center",
  padding: 30,
  marginTop: 16,
  background: "#f5faf5",
  borderRadius: 12,
  border: "1px dashed #cbd8cf",
};
