"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";

// Fixed coordinates for the Kaaba in Makkah
const KAABA_LAT = 21.4225;
const KAABA_LNG = 39.8262;

type Location = {
  lat: number;
  lng: number;
};

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

// Calculate initial bearing from point A (lat1, lng1) to B (lat2, lng2)
// Result is in degrees, 0–360, where 0 = North, 90 = East, etc.
function calculateBearing(from: Location, to: Location): number {
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);

  const brng = Math.atan2(y, x);
  const deg = (toDeg(brng) + 360) % 360;
  return deg;
}

function normalizeAngle(angle: number): number {
  let a = angle % 360;
  if (a < 0) a += 360;
  return a;
}

function QiblaCompass() {
  const [location, setLocation] = useState<Location | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [heading, setHeading] = useState<number | null>(null);
  const [headingSupported, setHeadingSupported] = useState(false);
  const [permissionState, setPermissionState] = useState<
    "unknown" | "granted" | "denied"
  >("unknown");
  const [debugInfo, setDebugInfo] = useState<string>("");
  const [useInvertedHeading, setUseInvertedHeading] = useState(false);

  const qiblaBearing =
    location != null
      ? calculateBearing(location, { lat: KAABA_LAT, lng: KAABA_LNG })
      : null;

  // Compass dial rotation: rotates with device so North on dial follows device North
  const compassDialRotation = heading != null ? normalizeAngle(-heading) : 0;
  
  // Qibla arrow rotation: always points to Qibla relative to the rotating dial's North
  // When dial rotates with device, arrow stays fixed pointing to actual Qibla direction
  const arrowRotation = qiblaBearing ?? 0;

  // Get user location
  useEffect(() => {
    if (!("geolocation" in navigator)) {
      // Use setTimeout to avoid synchronous setState in effect
      setTimeout(() => {
        setLocationError("Geolocation is not supported on this device.");
      }, 0);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      (err) => {
        setLocationError(err.message || "Unable to get your location.");
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      },
    );
  }, []);

  // Device orientation / compass heading
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleOrientation = (event: DeviceOrientationEvent) => {
      try {
        const alpha = event.alpha;
        if (alpha == null) {
          setDebugInfo("Alpha is null - device may not support compass");
          return;
        }

        // Different devices report alpha differently:
        // - iOS: 0-360, where 0 = North, increases clockwise
        // - Android: 0-360, where 0 = North, increases clockwise (usually)
        // - Some devices: 0-360, where 0 = North, increases counter-clockwise
        
        // Calculate heading based on device type
        let calculatedHeading: number;
        if (useInvertedHeading) {
          // Inverted calculation for devices that report counter-clockwise
          calculatedHeading = normalizeAngle(360 - alpha);
        } else {
          // Standard calculation (most common)
          calculatedHeading = normalizeAngle(alpha);
        }
        
        setHeading(calculatedHeading);
        setHeadingSupported(true);
        setDebugInfo(`Alpha: ${alpha.toFixed(1)}°, Heading: ${calculatedHeading.toFixed(1)}°`);
        
        console.log("Orientation event:", {
          alpha: event.alpha,
          beta: event.beta,
          gamma: event.gamma,
          absolute: event.absolute,
          calculatedHeading,
          useInvertedHeading
        });
      } catch (err) {
        console.warn("Error processing orientation:", err);
        setDebugInfo(`Error: ${err instanceof Error ? err.message : String(err)}`);
      }
    };

    const addListener = () => {
      try {
        if (typeof window !== "undefined" && "DeviceOrientationEvent" in window) {
          window.addEventListener("deviceorientation", handleOrientation as EventListener, true);
        } else {
          setHeadingSupported(false);
        }
      } catch (err) {
        console.warn("Failed to add deviceorientation listener:", err);
        setHeadingSupported(false);
      }
    };

    // iOS requires explicit permission
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const DeviceOrientationEventClass = (window as any).DeviceOrientationEvent;
      if (
        typeof DeviceOrientationEventClass !== "undefined" &&
        typeof DeviceOrientationEventClass.requestPermission === "function"
      ) {
        DeviceOrientationEventClass.requestPermission()
          .then((response: string) => {
            if (response === "granted") {
              setPermissionState("granted");
              addListener();
            } else {
              setPermissionState("denied");
            }
          })
          .catch((err: unknown) => {
            console.warn("Permission request failed:", err);
            setPermissionState("denied");
          });
      } else {
        // Android / desktop - use setTimeout to avoid synchronous setState
        setTimeout(() => {
          setPermissionState("granted");
        }, 0);
        addListener();
      }
    } catch (err) {
      console.warn("Error setting up device orientation:", err);
      setTimeout(() => {
        setHeadingSupported(false);
      }, 0);
    }

    return () => {
      try {
        if (typeof window !== "undefined") {
          window.removeEventListener("deviceorientation", handleOrientation as EventListener, true);
        }
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  const showManualHint = !headingSupported || permissionState === "denied";

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-slate-900 via-slate-950 to-black px-4 py-8 text-slate-50">
      <div className="mx-auto flex w-full max-w-md flex-col items-center gap-8 rounded-3xl border border-white/10 bg-white/5 p-6 shadow-xl shadow-black/40 backdrop-blur-xl sm:p-8">
        <header className="text-center space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Qibla Compass
          </h1>
          <p className="text-sm text-slate-300/80">
            Hold your phone flat and slowly rotate it.
          </p>
        </header>

        <motion.div 
          className="relative flex items-center justify-center"
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        >
          {/* Compass dial - rotates with device so North on dial follows device North */}
          <motion.div 
            className="relative flex h-64 w-64 items-center justify-center rounded-full border border-slate-400/40 bg-slate-900/60 shadow-[0_0_60px_rgba(15,23,42,0.9)]"
            animate={{
              rotate: compassDialRotation,
            }}
            transition={{
              type: "spring",
              stiffness: 100,
              damping: 15,
              mass: 0.5,
            }}
          >
            {/* Tick marks */}
            <div className="absolute inset-5 rounded-full border border-slate-500/40" />

            {Array.from({ length: 36 }).map((_, i) => {
              const isCardinal = i % 9 === 0;
              return (
                <div
                  key={i}
                  className="absolute inset-3"
                  style={{
                    transform: `rotate(${i * 10}deg)`,
                  }}
                >
                  <div
                    className={`mx-auto w-[1px] ${
                      isCardinal
                        ? "h-4 bg-slate-100/90"
                        : "h-2 bg-slate-400/60"
                    }`}
                  />
                </div>
              );
            })}

            {/* Cardinal labels */}
            <span className="absolute top-3 text-xs font-semibold text-red-400">
              N
            </span>
            <span className="absolute right-3 text-xs font-semibold text-slate-200">
              E
            </span>
            <span className="absolute bottom-3 text-xs font-semibold text-slate-200">
              S
            </span>
            <span className="absolute left-3 text-xs font-semibold text-slate-200">
              W
            </span>

            {/* Qibla arrow/icon - always points to Qibla direction (stays fixed while dial rotates) */}
            <motion.div
              className="absolute inset-6 flex items-center justify-center z-20"
              animate={{
                rotate: arrowRotation,
              }}
              transition={{
                type: "spring",
                stiffness: 120,
                damping: 20,
                mass: 0.4,
              }}
            >
              {/* Arrow pointing to Qibla */}
              <div className="flex h-[46%] w-1 items-end justify-center">
                <div className="h-full w-full origin-bottom rounded-full bg-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.8)]" />
              </div>
              {/* Qibla label/icon at the tip */}
              <motion.div 
                className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-2"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ 
                  scale: 1, 
                  opacity: 1,
                }}
                transition={{
                  delay: 0.3,
                  type: "spring",
                  stiffness: 200,
                  damping: 15,
                }}
              >
                <div className="relative">
                  {/* Kaaba icon - simple square representation with pulse animation */}
                  <motion.div 
                    className="w-6 h-6 bg-emerald-500 rounded-sm shadow-lg shadow-emerald-500/50 border-2 border-emerald-300 flex items-center justify-center"
                    animate={{
                      scale: [1, 1.1, 1],
                      boxShadow: [
                        "0 0 16px rgba(52, 211, 153, 0.5)",
                        "0 0 24px rgba(52, 211, 153, 0.8)",
                        "0 0 16px rgba(52, 211, 153, 0.5)",
                      ],
                    }}
                    transition={{
                      duration: 2,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                  >
                    <span className="text-[8px] font-bold text-white">ق</span>
                  </motion.div>
                  {/* Label */}
                  <motion.div 
                    className="absolute -bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap"
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.5 }}
                  >
                    <span className="text-[10px] font-semibold text-emerald-300 drop-shadow-[0_0_4px_rgba(0,0,0,0.8)]">
                      Qibla
                    </span>
                  </motion.div>
                </div>
              </motion.div>
            </motion.div>

            {/* Center dot */}
            <motion.div 
              className="relative z-10 h-3 w-3 rounded-full bg-slate-100 shadow-[0_0_16px_rgba(148,163,184,0.9)]"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
            />
          </motion.div>
        </motion.div>

        <section className="flex w-full flex-col gap-3 text-sm">
          {location ? (
            <p className="flex items-center justify-between rounded-2xl bg-black/30 px-4 py-3 text-xs text-slate-200/90">
              <span className="text-slate-300">Your location</span>
              <span className="font-mono text-[11px] text-slate-100">
                {location.lat.toFixed(4)}°, {location.lng.toFixed(4)}°
              </span>
            </p>
          ) : (
            <p className="rounded-2xl bg-black/30 px-4 py-3 text-xs text-slate-200/90">
              {locationError
                ? locationError
                : "Getting your location… please allow location access."}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-black/40 px-4 py-3">
            <div className="flex flex-col">
              <span className="text-xs text-slate-300/90">
                Qibla bearing from North
              </span>
              <span className="text-lg font-semibold text-emerald-300">
                {qiblaBearing != null ? `${qiblaBearing.toFixed(1)}°` : "--"}
              </span>
            </div>

            <div className="flex flex-col text-right">
              <span className="text-xs text-slate-300/90">Your heading</span>
              <span className="text-sm font-medium text-slate-100">
                {heading != null ? `${heading.toFixed(0)}°` : "Rotate device"}
              </span>
            </div>
          </div>

          {showManualHint && (
            <p className="text-xs leading-relaxed text-slate-300/90">
              Compass sensors are not available or permission was denied. Use
              the dial visually: rotate your phone so that the{" "}
              <span className="font-medium text-emerald-300">green arrow</span>{" "}
              points towards the Qibla direction shown, relative to North.
            </p>
          )}
          
          {debugInfo && (
            <div className="space-y-2">
              <p className="text-xs text-yellow-400/80 font-mono bg-black/40 px-3 py-2 rounded">
                Debug: {debugInfo}
              </p>
              {headingSupported && (
                <button
                  onClick={() => setUseInvertedHeading(!useInvertedHeading)}
                  className="w-full text-xs bg-blue-600/30 hover:bg-blue-600/50 px-3 py-2 rounded text-blue-300 border border-blue-500/30"
                >
                  {useInvertedHeading ? "Using inverted heading" : "Using standard heading"} - Tap to toggle
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default function Home() {
  return <QiblaCompass />;
}
