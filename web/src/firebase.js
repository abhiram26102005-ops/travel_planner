import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBN6x2BIvhvvvZxiZyMv7NGbgODBMMUmwI",
  authDomain: "travel-7e29a.firebaseapp.com",
  projectId: "travel-7e29a",
  storageBucket: "travel-7e29a.firebasestorage.app",
  messagingSenderId: "971612076913",
  appId: "1:971612076913:web:173e78200e3feb8606d4d0",
  measurementId: "G-6Q7S4KKFLC",
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
