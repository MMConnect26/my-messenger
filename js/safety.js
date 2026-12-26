import { auth, db } from "./firebase-config.js";
import { collection, doc, getDoc, setDoc, deleteDoc, addDoc, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

let current = null;
let blocked = false;

const box = document.createElement("div");
box.style.cssText = "display:flex;gap:8px;margin-top:8px";
const blockButton = document.createElement("button");
const reportButton = document.createElement("button");
reportButton.textContent = "Пожаловаться";
box.append(blockButton, reportButton);
document.getElementById("messages").before(box);

const blockRef = uid => doc(db, "users", auth.currentUser.uid, "blocked", uid);
const label = () => blockButton.textContent = blocked ? "Разблокировать" : "Заблокировать";

export async function show(uid) {
  current = uid;
  blocked = false;
  label();
  try {
    const snap = await getDoc(blockRef(uid));
    if (current !== uid) return;
    blocked = snap.exists();
    label();
  } catch (e) { alert("Ошибка: " + e.code); }
}

blockButton.onclick = async () => {
  const uid = current;
  try {
    if (blocked) await deleteDoc(blockRef(uid));
    else await setDoc(blockRef(uid), { createdAt: serverTimestamp() });
    if (current !== uid) return;
    blocked = !blocked;
    label();
  } catch (e) { alert("Ошибка: " + e.code); }
};

reportButton.onclick = async () => {
  const about = current;
  const reason = prompt("Что случилось?");
  if (!reason) return;
  try {
    await addDoc(collection(db, "reports"), { from: auth.currentUser.uid, about, reason: reason.slice(0, 500), createdAt: serverTimestamp() });
    alert("Жалоба отправлена");
  } catch (e) { alert("Ошибка: " + e.code); }
};
