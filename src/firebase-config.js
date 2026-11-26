// Firebase project configuration for Laris (project "Laris", ID laris-42c58).
// This is the single source of config for the app.
//
// NOTE: a Firebase web apiKey is a public client identifier, not a secret —
// it is safe to commit. Never commit a service-account key, a real App Check
// debug token, or any .env file.
export const firebaseConfig = {
  apiKey: "AIzaSyB1eyc5xorsV5HaZnygA5b2PYoZUxCDh6s",
  authDomain: "laris-42c58.firebaseapp.com",
  projectId: "laris-42c58",
  storageBucket: "laris-42c58.firebasestorage.app",
  messagingSenderId: "475550966525",
  appId: "1:475550966525:web:894f46aa9f7a6aeae35494",
};

// True when every required field has a value.
export function isFirebaseConfigured() {
  return Object.values(firebaseConfig).every(
    (v) => typeof v === "string" && v.trim().length > 0
  );
}
