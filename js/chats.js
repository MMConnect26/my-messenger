import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import { collection, query, orderBy, startAt, endAt, limit, limitToLast, getDocs, addDoc, onSnapshot, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

const $ = id => document.getElementById(id);
let chatId = null;
let stop = null;
let searchNumber = 0;

async function findUsers() {
  const number = ++searchNumber;
  const text = $("search").value.trim().toLowerCase();
  try {
    const snap = await getDocs(query(collection(db, "users"),
      orderBy("nameLower"), startAt(text), endAt(text + "\uf8ff"), limit(20)));
    if (number !== searchNumber) return;
    $("users").replaceChildren();
    snap.forEach(user => {
      if (user.id === auth.currentUser?.uid) return;
      const button = document.createElement("button");
      button.textContent = user.data().name;
      button.onclick = () => openChat(user.id, user.data().name);
      $("users").append(button);
    });
    if (!$("users").children.length) $("users").textContent = "Никого не найдено";
  } catch (e) { $("users").textContent = "Ошибка: " + e.code; }
}

function openChat(uid, name) {
  closeChat();
  chatId = [auth.currentUser.uid, uid].sort().join("_");
  $("people").hidden = true;
  $("chat").hidden = false;
  document.body.classList.add("chatting");
  $("chatName").textContent = name;
  const messages = query(collection(db, "chats", chatId, "messages"),
    orderBy("createdAt"), limitToLast(100));
  stop = onSnapshot(messages, snap => {
    $("messages").replaceChildren();
    snap.forEach(message => {
      const bubble = document.createElement("div");
      bubble.textContent = message.data().text;
      bubble.className = message.data().from === auth.currentUser.uid ? "bubble mine" : "bubble";
      $("messages").append(bubble);
    });
    $("messages").scrollTop = $("messages").scrollHeight;
  }, e => $("messages").textContent = "Ошибка: " + e.code);
}

function closeChat() {
  if (stop) stop();
  stop = null;
  chatId = null;
  $("messages").replaceChildren();
  $("text").value = "";
  $("chat").hidden = true;
  $("people").hidden = false;
  document.body.classList.remove("chatting");
}

$("search").addEventListener("input", findUsers);
$("back").addEventListener("click", () => { closeChat(); findUsers(); });

$("send").addEventListener("submit", async event => {
  event.preventDefault();
  const text = $("text").value.trim();
  if (!text || !chatId) return;
  $("text").value = "";
  try {
    await addDoc(collection(db, "chats", chatId, "messages"),
      { from: auth.currentUser.uid, text, createdAt: serverTimestamp() });
  } catch (e) { alert("Не отправлено: " + e.code); }
});

onAuthStateChanged(auth, user => {
  closeChat();
  $("users").replaceChildren();
  $("search").value = "";
  if (user) findUsers();
});
