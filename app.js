import { initializeApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged, updateProfile } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import { getFirestore, deleteDoc, addDoc, collection, doc, query, where, orderBy, startAt, endAt, limit, limitToLast, getDoc, getDocs, setDoc, updateDoc, writeBatch, onSnapshot, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

const app = initializeApp({ apiKey: "AIzaSyBJ1HzJY9MFNtpYRNprAbY9vSLSQrLCKzw", authDomain: "my-messenger-d8eb0.firebaseapp.com", projectId: "my-messenger-d8eb0", storageBucket: "my-messenger-d8eb0.firebasestorage.app", messagingSenderId: "505575839181", appId: "1:505575839181:web:e7073b65b30d29e5136084" });
const auth = getAuth(app), db = getFirestore(app);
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
  bubble.classList.add("photo");
  image.onclick = () => {
    const full = document.createElement("div");
    full.style.cssText = "position:fixed;inset:0;z-index:9;background:#000 center/contain no-repeat";
    full.style.backgroundImage = `url(${image.src})`;
    full.onclick = () => full.remove();
    document.body.append(full);
  };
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
let owner;
const style = document.createElement("style");
style.textContent = `.vip::after{content:"";display:inline-block;width:17px;height:17px;margin-left:6px;vertical-align:-2px;background:url("data:image/svg+xml,%3Csvg xmlns=\\'http://www.w3.org/2000/svg\\' viewBox=\\'0 0 20 20\\'%3E%3Ccircle cx=\\'10\\' cy=\\'10\\' r=\\'10\\' fill=\\'%232ea8ff\\'/%3E%3Cpath d=\\'M5.5 10.3l3 3 6-6.3\\' fill=\\'none\\' stroke=\\'white\\' stroke-width=\\'2.2\\' stroke-linecap=\\'round\\' stroke-linejoin=\\'round\\'/%3E%3C/svg%3E") center/contain no-repeat}`;
document.head.append(style);
async function badge(el, uid) {
  owner ??= getDoc(doc(db, "handles", "338892360")).then(s => s.data()?.uid).catch(() => { owner = null; });
  if (await owner !== uid || el.dataset.uid !== uid) return;
  if (el.id === "myAva") return $("hello").classList.add("vip");
  if (el.id !== "chatName") return el.querySelector("b")?.classList.add("vip");
  if (el.querySelector(".vip")) return;
  const mark = document.createElement("span");
  mark.className = "vip";
  el.firstChild.after(mark);
}
async function paint(el, uid, name) {
  el.dataset.a = [...name][0]?.toUpperCase() || "?";
  el.dataset.uid = uid;
  if (el.id === "myAva") $("hello").classList.remove("vip");
  badge(el, uid);
  el.classList.remove("pic");
  const url = await avatar(uid);
  if (el.dataset.uid === uid && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(url)) {
    el.style.setProperty("--img", `url(${url})`);
    el.classList.add("pic");
  }
}
function userButton(uid, name, extra, time) {
  const button = document.createElement("button");
  for (const [tag, text] of [["b", name], ["small", extra], ["i", time]]) {
    if (!text) continue;
    const el = document.createElement(tag);
    el.textContent = text;
    button.append(el);
  }
  button.onclick = () => openChat(uid, name);
  paint(button, uid, name);
  return button;
}
let myName = "";
const dayLabel = d => {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
  return days === 0 ? "Сегодня" : days === 1 ? "Вчера" : d.toLocaleDateString("ru", { day: "numeric", month: "long" });
};
async function loadHandles() {
  const me = auth.currentUser.uid;
  try {
    const snap = await getDocs(query(collection(db, "handles"), where("uid", "==", me)));
    let number = snap.docs.map(d => d.id).find(h => /^\d+$/.test(h));
    myName = snap.docs.map(d => d.id).find(h => !/^\d+$/.test(h)) || "";
    for (let n = 0; !number && n < 3; n++) {
      const id = String(Math.floor(1e8 + Math.random() * 9e8));
      try { await setDoc(doc(db, "handles", id), { uid: me }); number = id; } catch {}
    }
    $("handle").textContent = myName ? "@" + myName : "Придумать @имя";
    $("uidRow").textContent = number ? "ID " + number : "ID пока недоступен";
    $("uidRow").dataset.copy = number || "";
  } catch (e) { $("handle").textContent = "Ошибка: " + e.code; }
}
$("handle").onclick = async () => {
  const name = prompt("@имя: латинские буквы, цифры и _, от 4 до 20, первая буква")?.trim().replace(/^@/, "").toLowerCase();
  if (!name || name === myName) return;
  if (!/^[a-z][a-z0-9_]{3,19}$/.test(name)) return alert("Такое имя не подходит");
  const batch = writeBatch(db);
  batch.set(doc(db, "handles", name), { uid: auth.currentUser.uid });
  if (myName) batch.delete(doc(db, "handles", myName));
  try { await batch.commit(); } catch (e) { alert(e.code === "permission-denied" ? "Это имя занято" : "Ошибка: " + e.code); }
  loadHandles();
};
$("uidRow").onclick = () => navigator.clipboard.writeText($("uidRow").dataset.copy).then(() => alert("ID скопирован"));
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
      return userButton(other, await getName(other), (c.lastFrom === me ? "Вы: " : "") + c.lastText.slice(0, 30), c.updatedAt ? clock(c.updatedAt.toDate()) : "");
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
    if (/^(@[a-z0-9_]{4,20}|\d{9})$/.test(text)) {
      const found = await getDoc(doc(db, "handles", text.replace("@", "")));
      const id = found.data()?.uid;
      const button = id && userButton(id, await getName(id), text);
      if (number !== searchNumber) return;
      return $("users").replaceChildren(button || "Никого не найдено");
    }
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
    let day = "";
    $("messages").replaceChildren(...snap.docs.flatMap(m => {
      const bubble = document.createElement("div");
      bubble.textContent = m.data().text;
      bubble.className = m.data().from === auth.currentUser.uid ? "bubble mine" : "bubble";
      const time = document.createElement("small");
      time.textContent = m.data().createdAt ? clock(m.data().createdAt.toDate()) : "…";
      time.style.cssText = "display:block;text-align:right;font-size:11px;color:#cfc8f5";
      bubble.append(time);
      if (m.id.startsWith("p_")) showPhoto(bubble, chatId, m.id);
      const date = m.data().createdAt?.toDate() || new Date();
      if (day === date.toDateString()) return bubble;
      day = date.toDateString();
      const mark = document.createElement("div");
      mark.className = "day";
      mark.textContent = dayLabel(date);
      return [mark, bubble];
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
  if (user && name === "set") loadHandles();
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

// вход и регистрация
let newName = "";
const errors = { "auth/email-already-in-use": "Этот email уже зарегистрирован", "auth/invalid-email": "Неверный email", "auth/weak-password": "Пароль: минимум 6 символов", "auth/invalid-credential": "Неверный email или пароль", "auth/admin-restricted-operation": "Регистрация сейчас закрыта" };
const fail = e => $("message").textContent = errors[e.code] || "Ошибка: " + (e.code || e.message);
$("form").addEventListener("submit", async e => {
  e.preventDefault();
  try { await signInWithEmailAndPassword(auth, $("email").value.trim(), $("password").value); } catch (x) { fail(x); }
});
$("register").onclick = async () => {
  newName = $("name").value.trim();
  if (!newName) return $("message").textContent = "Напишите имя";
  try { await createUserWithEmailAndPassword(auth, $("email").value.trim(), $("password").value); } catch (x) { fail(x); }
};
$("logout").onclick = () => signOut(auth);
onAuthStateChanged(auth, async user => {
  $("login").hidden = !!user;
  $("home").hidden = !user;
  if (!user) return;
  try {
    const ref = doc(db, "users", user.uid);
    let name = (await getDoc(ref)).data()?.name;
    if (!name) {
      name = (newName || user.displayName || "Пользователь").slice(0, 40);
      await setDoc(ref, { name, nameLower: name.toLowerCase(), createdAt: serverTimestamp() });
    }
    if (user.displayName !== name) await updateProfile(user, { displayName: name });
    $("hello").textContent = "Привет, " + name + "!";
  } catch (x) { $("hello").textContent = "Ошибка базы: " + x.code; }
});

// блокировка и жалобы
let peer = null, blocked = false;
const box = document.createElement("div");
box.style.cssText = "display:flex;gap:8px;margin-top:8px";
const blockButton = document.createElement("button"), reportButton = document.createElement("button");
reportButton.textContent = "Пожаловаться";
box.append(blockButton, reportButton);
$("messages").before(box);
const blockRef = uid => doc(db, "users", auth.currentUser.uid, "blocked", uid);
const label = () => blockButton.textContent = blocked ? "Разблокировать" : "Заблокировать";
async function show(uid) {
  peer = uid; blocked = false; label();
  try { const snap = await getDoc(blockRef(uid)); if (peer === uid) { blocked = snap.exists(); label(); } } catch {}
}
blockButton.onclick = async () => {
  try {
    if (blocked) await deleteDoc(blockRef(peer));
    else await setDoc(blockRef(peer), { createdAt: serverTimestamp() });
    blocked = !blocked; label();
  } catch (e) { alert("Ошибка: " + e.code); }
};
reportButton.onclick = async () => {
  const reason = prompt("Что случилось?");
  if (!reason) return;
  try { await addDoc(collection(db, "reports"), { from: auth.currentUser.uid, about: peer, reason: reason.slice(0, 500), createdAt: serverTimestamp() }); alert("Жалоба отправлена"); }
  catch (e) { alert("Ошибка: " + e.code); }// профиль человека
$("chatName").style.cursor = "pointer";
$("chatName").onclick = () => openProfile(peer);
async function openProfile(uid) {
  const page = document.createElement("div");
  page.style.cssText = "position:fixed;inset:0;z-index:8;max-width:480px;margin:0 auto;overflow-y:auto;background:#070514;text-align:center;padding:calc(env(safe-area-inset-top) + 16px) 24px 24px";
  const add = (tag, text, css) => {
    const el = document.createElement(tag);
    el.textContent = text;
    el.style.cssText = css;
    page.append(el);
    return el;
  };
  const back = add("button", "‹ Назад", "background:none;width:auto;display:block;color:#a99cff");
  back.onclick = () => page.remove();
  const photo = add("div", "", "width:140px;height:140px;margin:24px auto 16px;border-radius:50%;display:grid;place-items:center;font-size:56px;background:linear-gradient(135deg,#2ea8ff,#9b35ff) center/cover");
  const title = add("p", "", "font-size:24px;font-weight:700");
  const name = document.createElement("b");
  title.append(name);
  const handle = add("p", "", "color:#7aa8ff;margin-top:8px");
  const status = add("p", "", "color:#8f85bd;margin-top:8px");
  document.body.append(page);
  try {
    name.textContent = await getName(uid);
    photo.textContent = [...name.textContent][0].toUpperCase();
    title.dataset.uid = uid;
    badge(title, uid);
    const url = await avatar(uid);
    if (JPEG.test(url)) { photo.style.backgroundImage = `url(${url})`; photo.textContent = ""; }
    const seen = (await getDoc(doc(db, "presence", uid))).data()?.seen?.toDate();
    if (seen) status.textContent = Date.now() - seen < 150000 ? "в сети" : "был(а) " + seen.toLocaleDateString("ru") + " в " + clock(seen);
    const found = await getDocs(query(collection(db, "handles"), where("uid", "==", uid)));
    const nick = found.docs.map(d => d.id).find(h => !/^\d+$/.test(h));
    if (nick) handle.textContent = "@" + nick;
  } catch (e) { status.textContent = "Часть данных не загрузилась: " + e.code; }
}
};
