// ─────────────────────────────────────────────────────────────
//  STEP 3 of the setup guide: paste your Firebase settings here.
//  Firebase console → Project settings → General → Your apps → Web app → "Config".
//  These values are not secret; your security rules protect the data.
// ─────────────────────────────────────────────────────────────
// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyBGKL0afZC1YCU9P9sQbrqn9y4KPg1zbos",
  authDomain: "kinhold-25779.firebaseapp.com",
  projectId: "kinhold-25779",
  storageBucket: "kinhold-25779.firebasestorage.app",
  messagingSenderId: "1060020665592",
  appId: "1:1060020665592:web:ee18cf25af66ea953a0f0d",
  measurementId: "G-CW5SCGT4LT"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);

// STEP 6: Project settings → Cloud Messaging → Web Push certificates → "Key pair".
self.VAPID_KEY = "BMcWYAOTB5_TtxR3AG8cESWq38UDzX99YtnN0SZLQPDTAI3kyT4BuClJ_2lb3OY2nYdZAB69Rn9kjHF3PyliafY";
