
import RiderDeliveryOTP from "./RiderDeliveryOTP";
import RiderDeliveryOrders from "./RiderDeliveryOrders";
import RiderLiveGPS from "./RiderLiveGPS";

import CustomerNotifications from './CustomerNotifications';
type Props = {
  user: any;
  onLogout: () => void;
};

export default function RiderDashboard({ user, onLogout }: Props) {
  return (
    <main style={pageStyle}>
      <CustomerNotifications />
      <header style={headerStyle}>
        <div>
          <h1 style={{ margin: 0 }}>🍱 KANHA BITES</h1>
          <p style={{ margin: "5px 0 0", color: "#647067" }}>
            Rider Delivery Panel
          </p>
          <p style={{ margin: "5px 0 0", fontWeight: 600 }}>
            नमस्ते,{" "}
            {user?.user_metadata?.full_name || user?.email || "Rider"}
          </p>
        </div>

        <button type="button" onClick={onLogout} style={logoutButtonStyle}>
          Logout
        </button>
      </header>

      <RiderLiveGPS />

      <RiderDeliveryOrders />
      <RiderDeliveryOTP />
    </main>
  );
}

const pageStyle: React.CSSProperties = {
  minHeight: "100vh",
  background: "#f7f5ed",
  padding: 16,
  maxWidth: 1000,
  margin: "0 auto",
  boxSizing: "border-box",
};

const headerStyle: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 12,
  padding: 18,
  background: "#fff",
  borderRadius: 14,
  border: "1px solid #e7e2d5",
  marginBottom: 14,
};

const logoutButtonStyle: React.CSSProperties = {
  background: "#244d35",
  color: "#fff",
  border: "none",
  borderRadius: 8,
  padding: "10px 16px",
  fontWeight: 700,
  cursor: "pointer",
};
