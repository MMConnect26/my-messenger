import { auth, db } from "./js/firebase-config.js";
import { show } from "./js/safety.js";
import { onAuthStateChanged, updateProfile } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import { collection, doc, query, where, orderBy, startAt, endAt, limit, limitToLast, getDoc, getDocs, setDoc, updateDoc, writeBatch, onSnapshot, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

const $ = id => document.getElementById(id);
const body = document.body;
let chatId = null, stop = null, stopList = null, searchNumber = 0, listNumber = 0;
const names = {}, avatars = {};
let stopSeen = null, timer = null;
const clock = d => d.toLocaleTimeString("ru", { hour: "2-digit", minute: "2-digit" });
function beat() {
  const user = auth.currentUser;
  if (user && document.visibilityState === "visible")
    setDoc(doc(db, "presence", user.uid), { seen: serverTimestamp() }).catch(() => {});
}
setInterval(beat, 60000);
document.addEventListener("visibilitychange", beat);
function watchSeen(uid) {
  const label = document.createElement("small");
  label.style.cssText = "margin-left:8px;font-weight:400;color:#8f85bd";
  $("chatName").append(label);
  let seen = null;
  const draw = () => {
    if (!seen) return label.textContent = "";
    if (Date.now() - seen < 150000) return label.textContent = "в сети";
    const today = seen.toDateString() === new Date().toDateString();
    label.textContent = "был(а) " + (today ? "в " + clock(seen) : seen.toLocaleDateString("ru"));
  };
  stopSeen = onSnapshot(doc(db, "presence", uid), s => { seen = s.data()?.seen?.toDate() || null; draw(); }, () => {});
  timer = setInterval(draw, 30000);
}
const photos = {};
const JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
function showPhoto(bubble, chat, id) {
  const image = document.createElement("img");
  image.alt = "Фото";
  image.style.cssText = "display:block;width:220px;max-width:100%;border-radius:12px";
  image.onload = () => $("messages").scrollTop = $("messages").scrollHeight;
  photos[id] ??= getDoc(doc(db, "chats", chat, "photos", id)).then(s => s.data().data);
  photos[id].then(data => {
    if (JPEG.test(data)) { image.src = data; bubble.firstChild.replaceWith(image); }
  }).catch(() => delete photos[id]);
}
const clip = document.createElement("button");
clip.type = "button";
clip.textContent = "📎";
clip.setAttribute("aria-label", "Отправить фото");
const picker = document.createElement("input");
picker.type = "file";
picker.accept = "image/*";
picker.hidden = true;
$("text").before(clip, picker);
clip.onclick = () => picker.click();
picker.onchange = async () => {
  const file = picker.files[0], chat = chatId;
  picker.value = "";
  if (!file || !chat) return;
  clip.disabled = true;
  try {
    const source = new Image();
    source.src = URL.createObjectURL(file);
    await source.decode();
    const canvas = document.createElement("canvas");
    let size = 1280, data;
    do {
      const k = Math.min(1, size / Math.max(source.width, source.height));
      canvas.width = Math.round(source.width * k);
      canvas.height = Math.round(source.height * k);
      canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
      data = canvas.toDataURL("image/jpeg", 0.7);
      size *= 0.75;
    } while (data.length > 600000);
    URL.revokeObjectURL(source.src);
    const me = auth.currentUser.uid;
    const id = "p_" + doc(collection(db, "chats", chat, "messages")).id;
    photos[id] = Promise.resolve(data);
    const batch = writeBatch(db);
    batch.set(doc(db, "chats", chat, "photos", id), { data });
    batch.set(doc(db, "chats", chat, "messages", id), { from: me, text: "📷 Фото", createdAt: serverTimestamp() });
    batch.set(doc(db, "chats", chat), { members: chat.split("_"), lastText: "📷 Фото", lastFrom: me, updatedAt: serverTimestamp() });
    await batch.commit();
  } catch (e) { alert("Фото не отправлено: " + (e.code || e.message)); }
  clip.disabled = false;
};
const list = document.createElement("div");
$("people").prepend(list);

function avatar(uid) {
  return avatars[uid] ??= getDoc(doc(db, "avatars", uid)).then(s => s.data()?.data || "").catch(() => "");
}
async function paint(el, uid, name) {
  el.dataset.a = [...name][0]?.toUpperCase() || "?";
  el.dataset.uid = uid;
  el.classList.remove("pic");
  const url = await avatar(uid);
  if (el.dataset.uid === uid && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(url)) {
    el.style.setProperty("--img", `url(${url})`);
    el.classList.add("pic");
  }
}
function userButton(uid, name, extra) {
  const button = document.createElement("button");
  button.textContent = extra ? name + "\n" + extra : name;
  button.style.whiteSpace = "pre-line";
  button.onclick = () => openChat(uid, name);
  paint(button, uid, name);
  return button;
}
async function getName(uid) {
  return names[uid] ||= (await getDoc(doc(db, "users", uid))).data()?.name || "Пользователь";
}
function watchChats(me) {
  const mine = query(collection(db, "chats"), where("members", "array-contains", me));
  stopList = onSnapshot(mine, async snap => {
    const number = ++listNumber;
    const time = c => c.updatedAt?.toMillis() ?? Date.now();
    const chats = snap.docs.map(d => d.data()).sort((a, b) => time(b) - time(a));
    const buttons = await Promise.all(chats.map(async c => {
      const other = c.members.find(id => id !== me);
      return userButton(other, await getName(other), (c.lastFrom === me ? "Вы: " : "") + c.lastText.slice(0, 30));
    }));
    if (number !== listNumber) return;
    list.replaceChildren(...buttons);
    if (!buttons.length) list.textContent = "Пока нет чатов. Откройте «Контакты».";
  }, e => list.textContent = "Ошибка: " + e.code);
}
async function findUsers() {
  const number = ++searchNumber;
  const text = $("search").value.trim().toLowerCase();
  try {
    const snap = await getDocs(query(collection(db, "users"), orderBy("nameLower"), startAt(text), endAt(text + "\uf8ff"), limit(50)));
    if (number !== searchNumber) return;
    const buttons = snap.docs.filter(u => u.id !== auth.currentUser?.uid).map(u => userButton(u.id, u.data().name));
    $("users").replaceChildren(...buttons);
    if (!buttons.length) $("users").textContent = "Никого не найдено";
  } catch (e) { $("users").textContent = "Ошибка: " + e.code; }
}
function openChat(uid, name) {
  closeChat();
  chatId = [auth.currentUser.uid, uid].sort().join("_");
  $("people").hidden = true;
  $("chat").hidden = false;
  body.classList.add("chatting");
  $("chatName").textContent = name;
  paint($("chatName"), uid, name);
  const messages = query(collection(db, "chats", chatId, "messages"), orderBy("createdAt"), limitToLast(100));
  stop = onSnapshot(messages, snap => {
    $("messages").replaceChildren(...snap.docs.map(m => {
      const bubble = document.createElement("div");
      bubble.textContent = m.data().text;
      bubble.className = m.data().from === auth.currentUser.uid ? "bubble mine" : "bubble";
      const time = document.createElement("small");
      time.textContent = m.data().createdAt ? clock(m.data().createdAt.toDate()) : "…";
      time.style.cssText = "display:block;text-align:right;font-size:11px;color:#cfc8f5";
      bubble.append(time);
      if (m.id.startsWith("p_")) showPhoto(bubble, chatId, m.id);
      return bubble;
    }));
    $("messages").scrollTop = $("messages").scrollHeight;
  }, e => $("messages").textContent = "Ошибка: " + e.code);
  show(uid);
  watchSeen(uid);
}
function closeChat() {
  stop?.();
  stopSeen?.();
  stopSeen = null;
  clearInterval(timer);
  stop = chatId = null;
  $("messages").replaceChildren();
  $("text").value = "";
  $("chat").hidden = true;
  $("chat").classList.remove("menu");
  $("people").hidden = false;
  body.classList.remove("chatting");
}
function tab(name) {
  body.classList.remove("tab-chats", "tab-find", "tab-set");
  body.classList.add("tab-" + name);
  $("title").textContent = { chats: "Чаты", find: "Контакты", set: "Настройки" }[name];
  const user = auth.currentUser;
  if (user && name === "find") findUsers();
  if (user && name === "set") paint($("myAva"), user.uid, user.displayName || "?");
}
document.querySelectorAll("nav button").forEach(b => b.onclick = () => tab(b.dataset.tab));
function mode(reg) {
  $("login").classList.toggle("reg", reg);
  $("tabIn").classList.toggle("on", !reg);
  $("tabUp").classList.toggle("on", reg);
  $("message").textContent = "";
}
$("tabIn").onclick = () => mode(false);
$("tabUp").onclick = () => mode(true);
$("form").addEventListener("keydown", e => {
  if (e.key === "Enter" && $("login").classList.contains("reg")) { e.preventDefault(); $("register").click(); }
});
$("search").addEventListener("input", findUsers);
$("back").onclick = closeChat;
$("more").onclick = () => $("chat").classList.toggle("menu");
$("send").addEventListener("submit", async event => {
  event.preventDefault();
  const text = $("text").value.trim();
  if (!text || !chatId) return;
  $("text").value = "";
  const me = auth.currentUser.uid;
  const batch = writeBatch(db);
  batch.set(doc(collection(db, "chats", chatId, "messages")), { from: me, text, createdAt: serverTimestamp() });
  batch.set(doc(db, "chats", chatId), { members: chatId.split("_"), lastText: text, lastFrom: me, updatedAt: serverTimestamp() });
  try { await batch.commit(); } catch (e) { alert("Не отправлено: " + e.code); }
});
$("photo").onclick = () => $("file").click();
$("file").onchange = async () => {
  const file = $("file").files[0];
  if (!file) return;
  try {
    const image = new Image();
    image.src = URL.createObjectURL(file);
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 192;
    const side = Math.min(image.width, image.height);
    canvas.getContext("2d").drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 192, 192);
    const data = canvas.toDataURL("image/jpeg", 0.8);
    const me = auth.currentUser.uid;
    await setDoc(doc(db, "avatars", me), { data });
    avatars[me] = Promise.resolve(data);
    paint($("myAva"), me, auth.currentUser.displayName || "?");
  } catch (e) { alert("Фото не сохранено: " + (e.code || e.message)); }
  $("file").value = "";
};
$("rename").onclick = async () => {
  const name = prompt("Новое имя")?.trim().slice(0, 40);
  if (!name) return;
  try {
    await updateDoc(doc(db, "users", auth.currentUser.uid), { name, nameLower: name.toLowerCase() });
    await updateProfile(auth.currentUser, { displayName: name });
    $("hello").textContent = "Привет, " + name + "!";
  } catch (e) { alert("Не получилось: " + e.code); }
};
onAuthStateChanged(auth, user => {
  body.classList.remove("wait");
  closeChat();
  stopList?.();
  stopList = null;
  listNumber++;
  list.replaceChildren();
  $("users").replaceChildren();
  $("search").value = "";
  tab("chats");
  if (user) { watchChats(user.uid); beat(); }
});
