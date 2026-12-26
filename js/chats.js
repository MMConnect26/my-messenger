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
