import { auth, db } from "./firebase-config.js";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, signOut, updateProfile }
  from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import { doc, getDoc, setDoc, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

const $ = id => document.getElementById(id);
let newName = "";

const errors = {
  "auth/email-already-in-use": "Этот email уже зарегистрирован",
  "auth/invalid-email": "Неверный email",
  "auth/weak-password": "Пароль: минимум 6 символов",
  "auth/invalid-credential": "Неверный email или пароль",
  "auth/operation-not-allowed": "Включите Email/Password в Firebase"
};
const showError = e => $("message").textContent = errors[e.code] || "Ошибка: " + (e.code || e.message);

$("form").addEventListener("submit", async event => {
  event.preventDefault();
  $("message").textContent = "";
  try {
    await signInWithEmailAndPassword(auth, $("email").value.trim(), $("password").value);
  } catch (e) { showError(e); }
});

$("register").addEventListener("click", async () => {
  newName = $("name").value.trim();
  if (!newName) return $("message").textContent = "Для регистрации напишите имя";
  try {
    await createUserWithEmailAndPassword(auth, $("email").value.trim(), $("password").value);
  } catch (e) { showError(e); }
});

$("logout").addEventListener("click", () => signOut(auth));

onAuthStateChanged(auth, async user => {
  $("login").hidden = !!user;
  $("home").hidden = !user;
  if (!user) return;
  try {
    const ref = doc(db, "users", user.uid);
    const snap = await getDoc(ref);
    let name = snap.data()?.name;
    if (!name) {
      name = (newName || user.displayName || "Пользователь").slice(0, 40);
      await updateProfile(user, { displayName: name });
      await setDoc(ref, { name, nameLower: name.toLowerCase(), createdAt: serverTimestamp() });
    }
    $("hello").textContent = "Привет, " + name + "!";
  } catch (e) { $("hello").textContent = "Ошибка базы: " + e.code; }
});
