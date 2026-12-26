import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import { collection, doc, query, where, orderBy, startAt, endAt, limit, limitToLast, getDoc, getDocs, writeBatch, onSnapshot, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

const $ = id => document.getElementById(id);
let chatId = null;
let stop = null;
let stopList = null;
let searchNumber = 0;
let listNumber = 0;
const names = {};

const list = document.createElement("div");
list.style.cssText = "display:grid;gap:8px;margin-bottom:16px";
$("people").prepend(list);

function userButton(uid, name, extra) {
  const button = document.createElement("button");
  button.textContent = extra ? name + "\n" + extra : name;
  button.style.whiteSpace = "pre-line";
  button.onclick = () => openChat(uid, name);
  return button;
}

async function getName(uid) {
  if (!names[uid]) names[uid] = (await getDoc(doc(db, "users", uid))).data()?.name || "Пользователь";
  return names[uid];
}

function watchChats(me) {
  const mine = query(collection(db, "chats"), where("members", "array-contains", me));
  stopList = onSnapshot(mine, async snap => {
    const number = ++listNumber;
    const time = chat => chat.updatedAt?.toMillis() ?? Date.now();
    const chats = snap.docs.map(d => d.data()).sort((a, b) => time(b) - time(a));
    const buttons = await Promise.all(chats.map(async chat => {
      const other = chat.members.find(id => id !== me);
      const text = (chat.lastFrom === me ? "Вы: " : "") + chat.lastText.slice(0, 30);
      return userButton(other, await getName(other), text);
    }));
    if (number === listNumber) list.replaceChildren(...buttons);
  }, e => list.textContent = "Ошибка: " + e.code);
}

async function findUsers() {
  const number = ++searchNumber;
  const text = $("search").value.trim().toLowerCase();
  if (!text) return $("users").replaceChildren();
  try {
    const snap = await getDocs(query(collection(db, "users"),
      orderBy("nameLower"), startAt(text), endAt(text + "\uf8ff"), limit(20)));
    if (number !== searchNumber) return;
    $("users").replaceChildren();
    snap.forEach(user => {
      if (user.id !== auth.currentUser?.uid)
        $("users").append(userButton(user.id, user.data().name));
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
$("back").addEventListener("click", closeChat);

$("send").addEventListener("submit", async event => {
  event.preventDefault();
  const text = $("text").value.trim();
  if (!text || !chatId) return;
  $("text").value = "";
  const me = auth.currentUser.uid;
  const batch = writeBatch(db);
  batch.set(doc(collection(db, "chats", chatId, "messages")),
    { from: me, text, createdAt: serverTimestamp() });
  batch.set(doc(db, "chats", chatId),
    { members: chatId.split("_"), lastText: text, lastFrom: me, updatedAt: serverTimestamp() });
  try { await batch.commit(); }
  catch (e) { alert("Не отправлено: " + e.code); }
});

onAuthStateChanged(auth, user => {
  closeChat();
  if (stopList) stopList();
  stopList = null;
  listNumber++;
  list.replaceChildren();
  $("users").replaceChildren();
  $("search").value = "";
  if (user) watchChats(user.uid);
});
import { show } from "./safety.js";
const openWithoutSafety = openChat;
openChat = (uid, name) => { openWithoutSafety(uid, name); show(uid); };
