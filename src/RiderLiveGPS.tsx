
import { useEffect, useState } from "react";
import { supabase } from "./lib/supabaseclient";

const ACTIVE_STATUSES = ["assigned", "picked_up", "out_for_delivery"];

function getLocalDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function RiderLiveGPS() {
  const [message, setMessage] = useState("GPS स्थिति जाँची जा रही है...");
  const [isTracking, setIsTracking] = useState(false);
  const [trackingMode, setTrackingMode] = useState("");

  useEffect(() => {
    const client = supabase;

    if (!client) {
      setMessage("Supabase Connection उपलब्ध नहीं है।");
      return;
    }

    let cancelled = false;
    let watchId: number | null = null;
    let refreshTimer: ReturnType<typeof setInterval> | null = null;
    let lastSentAt = 0;

    let productionEnabled = false;
    let testEnabled = false;

    const stopGPS = () => {
      productionEnabled = false;
      testEnabled = false;

      if (watchId !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }

      if (!cancelled) {
        setIsTracking(false);
        setTrackingMode("");
      }
    };

    const startGPS = () => {
      if (cancelled || watchId !== null) return;

      if (!navigator.geolocation) {
        setMessage("इस Browser में GPS उपलब्ध नहीं है।");
        return;
      }

      watchId = navigator.geolocation.watchPosition(
        async (position) => {
          if (cancelled) return;

          const now = Date.now();

          if (now - lastSentAt < 10000) return;
          lastSentAt = now;

          const { latitude, longitude, accuracy } = position.coords;

          const sendProduction = productionEnabled;
          const sendTest = testEnabled;

          if (!sendProduction && !sendTest) return;

          let productionError = "";
          let testError = "";

          if (sendProduction) {
            const { error } = await client.rpc(
              "rider_update_live_location",
              {
                p_latitude: latitude,
                p_longitude: longitude,
                p_accuracy: accuracy,
              }
            );

            if (error) {
              productionError = error.message;
            }
          }

          if (sendTest) {
            const { error } = await client.rpc(
              "rider_update_gps_test_location",
              {
                p_latitude: latitude,
                p_longitude: longitude,
                p_accuracy: accuracy,
              }
            );

            if (error) {
              testError = error.message;
            }
          }

          if (cancelled) return;

          if (testError) {
            setMessage("GPS Test Location सेव नहीं हुई: " + testError);
            return;
          }

          if (productionError) {
            setMessage(
              "Production GPS Location सेव नहीं हुई: " + productionError
            );
            return;
          }

          setIsTracking(true);

          if (sendProduction && sendTest) {
            setTrackingMode("PRODUCTION + ADMIN TEST");
            setMessage(
              "Production और Admin Test दोनों की GPS Location अपडेट हो रही है।"
            );
          } else if (sendTest) {
            setTrackingMode("ADMIN TEST MODE");
            setMessage(
              "Admin GPS Test चालू है। Test Location सुरक्षित रूप से अपडेट हो रही है।"
            );
          } else {
            setTrackingMode("PRODUCTION DELIVERY");
            setMessage(
              "Active Delivery के लिए GPS Location अपडेट हो रही है।"
            );
          }
        },
        (error) => {
          if (cancelled) return;

          stopGPS();

          if (error.code === 1) {
            setMessage(
              "GPS Permission बंद है। Browser Settings में Location Allow करें।"
            );
          } else if (error.code === 2) {
            setMessage("GPS Location उपलब्ध नहीं है।");
          } else {
            setMessage("GPS का Response नहीं मिला।");
          }
        },
        {
          enableHighAccuracy: true,
          maximumAge: 5000,
          timeout: 15000,
        }
      );

      setIsTracking(true);
      setMessage("GPS चालू हो रहा है...");
    };

    const checkDutyAndDelivery = async () => {
      try {
        const { data: authData, error: authError } =
          await client.auth.getUser();

        if (authError || !authData.user) {
          stopGPS();

          if (!cancelled) {
            setMessage("Rider Login उपलब्ध नहीं है।");
          }

          return;
        }

        const { data: rider, error: riderError } = await client
          .from("rider_profiles")
          .select("id, active, on_duty")
          .eq("user_id", authData.user.id)
          .maybeSingle();

        if (
          riderError ||
          !rider ||
          !rider.active ||
          !rider.on_duty
        ) {
          stopGPS();

          if (!cancelled) {
            setMessage("Duty OFF है। GPS बंद है।");
          }

          return;
        }

        const [orderResult, testResult] = await Promise.all([
          client
            .from("delivery_orders")
            .select("id")
            .eq("rider_id", rider.id)
            .eq("delivery_date", getLocalDate())
            .in("status", ACTIVE_STATUSES)
            .limit(1),

          client
            .from("rider_gps_test_sessions")
            .select("rider_id, expires_at, is_active")
            .eq("rider_id", rider.id)
            .eq("is_active", true)
            .gt("expires_at", new Date().toISOString())
            .maybeSingle(),
        ]);

        if (cancelled) return;

        if (orderResult.error) {
          stopGPS();
          setMessage(
            "Active Delivery जाँचने में समस्या: " +
              orderResult.error.message
          );
          return;
        }

        if (testResult.error) {
          stopGPS();
          setMessage(
            "Admin GPS Test Session जाँचने में समस्या: " +
              testResult.error.message
          );
          return;
        }

        productionEnabled =
          Boolean(orderResult.data && orderResult.data.length > 0);

        testEnabled = Boolean(
          testResult.data &&
            testResult.data.is_active &&
            new Date(testResult.data.expires_at).getTime() > Date.now()
        );

        if (!productionEnabled && !testEnabled) {
          stopGPS();

          if (!cancelled) {
            setMessage("कोई Active Delivery या GPS Test नहीं है। GPS बंद है।");
          }

          return;
        }

        if (watchId === null) {
          startGPS();
        } else {
          setIsTracking(true);

          if (productionEnabled && testEnabled) {
            setTrackingMode("PRODUCTION + ADMIN TEST");
            setMessage("Production और Admin GPS Test चालू हैं।");
          } else if (testEnabled) {
            setTrackingMode("ADMIN TEST MODE");
            setMessage("Admin GPS Test चालू है।");
          } else {
            setTrackingMode("PRODUCTION DELIVERY");
            setMessage("Active Delivery के लिए GPS चालू है।");
          }
        }
      } catch (error: any) {
        stopGPS();

        if (!cancelled) {
          setMessage(
            "GPS स्थिति जाँचने में समस्या हुई: " +
              (error?.message || "Unknown Error")
          );
        }
      }
    };

    void checkDutyAndDelivery();

    refreshTimer = setInterval(() => {
      void checkDutyAndDelivery();
    }, 10000);

    return () => {
      cancelled = true;

      if (refreshTimer !== null) {
        clearInterval(refreshTimer);
      }

      if (watchId !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
    };
  }, []);

  return (
    <section
      style={{
        margin: "12px 0",
        padding: "12px 16px",
        borderRadius: 12,
        background: "#f4f7f2",
        border: "1px solid #dce8dc",
      }}
    >
      <div style={{ fontWeight: 700, color: "#244d35" }}>
        📍 Rider Live GPS
      </div>

      <div style={{ marginTop: 5, fontSize: 13, color: "#52645a" }}>
        {message}
      </div>

      {trackingMode && (
        <div
          style={{
            marginTop: 7,
            fontSize: 11,
            fontWeight: 800,
            color: "#1e6847",
          }}
        >
          MODE: {trackingMode}
        </div>
      )}

      <div
        style={{
          marginTop: 5,
          fontSize: 12,
          fontWeight: 700,
          color: isTracking ? "#16803c" : "#777",
        }}
      >
        {isTracking ? "GPS TRACKING ACTIVE" : "GPS TRACKING INACTIVE"}
      </div>
    </section>
  );
}
