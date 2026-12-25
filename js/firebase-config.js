import { initializeApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

const app = initializeApp({
  apiKey: "AIzaSyBJ1HzJY9MFNtpYRNprAbY9vSLSQrLCKzw",
  authDomain: "my-messenger-d8eb0.firebaseapp.com",
  projectId: "my-messenger-d8eb0",
  storageBucket: "my-messenger-d8eb0.firebasestorage.app",
  messagingSenderId: "505575839181",
  appId: "1:505575839181:web:e7073b65b30d29e5136084"
});

export const auth = getAuth(app);
export const db = getFirestore(app);
