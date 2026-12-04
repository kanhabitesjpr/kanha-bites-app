
import { useState } from "react";
import { supabase } from "./lib/supabaseclient";

function getIndiaDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function getNextDeliveryDate() {
  const date = new Date(`${getIndiaDate()}T12:00:00`);
  if (date.getDay() === 0) {
    date.setDate(date.getDate() + 1);
  }
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export default function AdminGenerateOrders() {
  const [deliveryDate, setDeliveryDate] = useState(getNextDeliveryDate);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [errorDetails, setErrorDetails] = useState("");

  async function generateOrders() {
    if (!supabase) {
      setMessage("Supabase कनेक्शन नहीं मिला।");
      return;
    }

    if (!deliveryDate) {
      setMessage("कृपया Delivery Date चुनें।");
      return;
    }

    const selectedDate = new Date(`${deliveryDate}T12:00:00`);

    if (selectedDate.getDay() === 0) {
      setMessage("रविवार को KANHA BITES की Delivery उपलब्ध नहीं है। कृपया दूसरी तारीख चुनें।");
      return;
    }

    if (deliveryDate < getIndiaDate()) {
      setMessage("पुरानी तारीख के Orders Generate नहीं किए जा सकते।");
      return;
    }

    const confirmed = window.confirm(
      `${deliveryDate} के Active Subscriptions के लिए Delivery Orders बनाने हैं?`
    );

    if (!confirmed) return;

    setLoading(true);
    setMessage("");
    setErrorDetails("");

    try {
      const { data, error } = await supabase.rpc(
        "admin_generate_daily_orders",
        {
          p_delivery_date: deliveryDate,
        }
      );

      if (error) {
        console.error("Daily Orders RPC Error:", error);

        setMessage("Daily Orders नहीं बन पाए।");
        setErrorDetails(
          [
            `Message: ${error.message}`,
            `Code: ${error.code || "-"}`,
            `Details: ${error.details || "-"}`,
            `Hint: ${error.hint || "-"}`,
          ].join("\n")
        );
        return;
      }

      const count = Number(data ?? 0);

      if (count > 0) {
        setMessage(
          `सफलता! ${deliveryDate} के ${count} नए Delivery Orders बन गए।`
        );
      } else {
        setMessage(
          `${deliveryDate} के लिए कोई नया Order नहीं बना। संभव है Orders पहले से मौजूद हों या कोई Subscription पात्र न हो।`
        );
      }
    } catch (error) {
      console.error("Daily Orders Error:", error);
      setMessage("Daily Orders बनाने में समस्या आई।");
      setErrorDetails(
        error instanceof Error ? error.message : String(error)
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      style={{
        padding: 16,
        border: "1px solid #e3e9e3",
        borderRadius: 12,
        background: "#fffdf8",
        margin: "12px 0",
      }}
    >
      <h3 style={{ marginTop: 0 }}>Daily Delivery Orders</h3>

      <p style={{ color: "#66766e" }}>
        Active Subscriptions के आधार पर चुनी हुई तारीख के Delivery Orders बनाएँ।
      </p>

      <label
        htmlFor="delivery-date"
        style={{
          display: "block",
          fontWeight: 700,
          marginBottom: 8,
        }}
      >
        Delivery Date चुनें
      </label>

      <input
        id="delivery-date"
        type="date"
        value={deliveryDate}
        min={getIndiaDate()}
        onChange={(event) => {
          setDeliveryDate(event.target.value);
          setMessage("");
          setErrorDetails("");
        }}
        disabled={loading}
        style={{
          display: "block",
          width: "100%",
          maxWidth: 320,
          boxSizing: "border-box",
          padding: 11,
          border: "1px solid #cbd8cf",
          borderRadius: 8,
          fontSize: 16,
          marginBottom: 14,
        }}
      />

      <button
        type="button"
        onClick={() => void generateOrders()}
        disabled={loading || !deliveryDate}
        style={{
          padding: "11px 16px",
          border: 0,
          borderRadius: 9,
          background: "#1e563f",
          color: "white",
          fontWeight: 700,
          cursor: loading ? "wait" : "pointer",
        }}
      >
        {loading ? "ऑर्डर बन रहे हैं..." : "चुनी हुई तारीख के ऑर्डर बनाएँ"}
      </button>

      {message && (
        <p
          role="status"
          style={{
            marginBottom: 0,
            whiteSpace: "pre-wrap",
            fontWeight: 600,
          }}
        >
          {message}
        </p>
      )}

      {errorDetails && (
        <pre
          style={{
            marginTop: 12,
            padding: 12,
            borderRadius: 8,
            background: "#fff1f0",
            color: "#9b2525",
            whiteSpace: "pre-wrap",
            overflowWrap: "anywhere",
            fontSize: 12,
          }}
        >
          {errorDetails}
        </pre>
      )}
    </section>
  );
}
