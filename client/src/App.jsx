import { useEffect, useRef, useState } from "react";
import { socket } from "./socket";
import ThemeToggle from "./ThemeToggle";
import WelcomeScreen from "./WelcomeScreen";

function App() {
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [name, setName] = useState("");
  const [joined, setJoined] = useState(false);
  const [typingUsers, setTypingUsers] = useState({});
  const [presence, setPresence] = useState([]);
  const [receipts, setReceipts] = useState({});
  const [visible, setVisible] = useState(!document.hidden);
  const messageList = useRef(null);
  const followMessages = useRef(true);
  const stopTimer = useRef(null);
  const expiryTimers = useRef(new Map());
  useEffect(() => {
    if (!joined) return;
    function removeExpiredMessages() {
      const cutoff = Date.now() - 60 * 60 * 1000;
      setMessages((previous) => {
        const remaining = previous.filter((item) => new Date(item.createdAt).getTime() >= cutoff);
        return remaining.length === previous.length ? previous : remaining;
      });
    }
    removeExpiredMessages();
    const timer = setInterval(removeExpiredMessages, 60_000);
    return () => clearInterval(timer);
  }, [joined]);

  useEffect(() => {
    if (!joined) return;
    const timers = expiryTimers.current;

    function receiveMessage(message) {
      setMessages((previous) => previous.some((item) => item.id === message.id)
        ? previous : [...previous, message]);
    }

    function receiveTyping({ id, name, typing }) {
      clearTimeout(timers.get(id));
      timers.delete(id);
      if (!typing) {
        setTypingUsers((previous) => {
          const next = { ...previous };
          delete next[id];
          return next;
        });
        return;
      }
      setTypingUsers((previous) => ({ ...previous, [id]: name }));
      timers.set(id, setTimeout(() => {
        setTypingUsers((previous) => {
          const next = { ...previous };
          delete next[id];
          return next;
        });
        timers.delete(id);
      }, 2500));
    }

    function receiveReceipt({ id, readers }) {
      setReceipts((previous) => ({ ...previous, [id]: readers }));
    }

    socket.on("read-receipt", receiveReceipt);
    socket.on("presence-list", setPresence);
    socket.on("receive-message", receiveMessage);
    socket.on("user-typing", receiveTyping);
    socket.connect();

    return () => {
      socket.off("read-receipt", receiveReceipt);
      socket.off("presence-list", setPresence);
      socket.off("receive-message", receiveMessage);
      socket.off("user-typing", receiveTyping);
      clearTimeout(stopTimer.current);
      timers.forEach(clearTimeout);
      timers.clear();
      socket.disconnect();
    };
  }, [joined]);

  useEffect(() => {
    if (!joined) return;
    function announceName() {
      socket.emit("set-presence-name", name.trim());
    }
    const timer = setTimeout(() => {
      if (socket.connected) announceName();
    }, 400);
    socket.on("connect", announceName);
    return () => {
      clearTimeout(timer);
      socket.off("connect", announceName);
    };
  }, [name, joined]);

  useEffect(() => {
    function updateVisibility() {
      setVisible(!document.hidden);
    }
    document.addEventListener("visibilitychange", updateVisibility);
    return () => document.removeEventListener("visibilitychange", updateVisibility);
  }, []);

  useEffect(() => {
    function markRead() {
      if (!joined || !visible || !name.trim() || !socket.connected) return;
      const ids = messages.filter((item) => item.name !== name.trim()).slice(-100).map((item) => item.id);
      if (ids.length) socket.emit("read-messages", { name: name.trim(), ids });
    }
    markRead();
    socket.on("connect", markRead);
    return () => socket.off("connect", markRead);
  }, [messages, name, visible, joined]);

  function stopTyping() {
    clearTimeout(stopTimer.current);
    if (socket.connected) socket.emit("typing", { name, typing: false });
  }

  function changeMessage(event) {
    const value = event.target.value;
    setMessage(value);
    clearTimeout(stopTimer.current);
    if (!socket.connected || !name.trim()) return;
    if (!value.trim()) {
      stopTyping();
      return;
    }
    socket.emit("typing", { name: name.trim(), typing: true });
    stopTimer.current = setTimeout(stopTyping, 900);
  }

  function sendMessage(event) {
    event.preventDefault();
    if (!name.trim() || !message.trim() || !socket.connected) return;
    stopTyping();
    socket.emit("send-message", { name: name.trim(), text: message.trim() });
    setMessage("");
  }

  useEffect(() => {
    const list = messageList.current;
    if (list && followMessages.current) list.scrollTop = list.scrollHeight;
  }, [messages, joined]);

  function enterChat(event) {
    event.preventDefault();
    if (!name.trim()) return;
    setName(name.trim());
    setJoined(true);
  }

  const typingNames = Object.values(typingUsers);

  if (!joined) {
    return <WelcomeScreen name={name} setName={setName} onEnter={enterChat} />;
  }

  return (
    <main className="chat-page">
      <ThemeToggle />
      <header className="chat-header">
        <div className="chat-logo" aria-hidden="true">···</div>
        <div><p className="chat-kicker">REAL-TIME MESSAGING</p><h1>HI CHAT</h1></div>
      </header>
      <div className="chat-layout">
        <aside className="chat-sidebar" aria-label="Chat participants">
          <div className="sidebar-heading"><h2>Participants</h2><span>{presence.filter((user) => user.online).length} online</span></div>
          <p className="signed-in">You are <strong>{name}</strong></p>
          {presence.length === 0 && <p className="sidebar-empty">Waiting for participants…</p>}
          <ul className="participant-list">
            {presence.filter((user) => user.online).map((user) => (
              <li key={user.name}>
                <span className={`presence-dot ${user.online ? "online" : "offline"}`} aria-hidden="true" />
                <span className="participant-name">{user.name}</span>
                <small>{user.online ? "Online" : "Offline"}</small>
              </li>
            ))}
          </ul>
        </aside>
        <section className="chat-panel" aria-label="Shared chat">
          <div className="panel-heading"><h2>Conversation</h2><span>Shared room</span></div>
          <div className="message-list" ref={messageList} onScroll={(event) => {
            const el = event.currentTarget;
            followMessages.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          }}>
            {messages.length === 0 && <p className="chat-empty">No messages yet. Say hello!</p>}
            {messages.map((item) => {
              const mine = item.name === name;
              return (
                <article key={item.id} className={`message-row ${mine ? "mine" : "theirs"}`}>
                  <div className="message-bubble">
                    <div className="message-meta"><strong>{mine ? "You" : item.name}</strong>
                      <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>
                    </div>
                    <p>{item.text}</p>
                  </div>
                  {mine && receipts[item.id]?.some((reader) => reader !== item.name) && (
                    <small className="seen-label">Seen by {receipts[item.id].filter((reader) => reader !== item.name).join(", ")}</small>
                  )}
                </article>
              );
            })}
          </div>
          <p className="typing-line" role="status" aria-live="polite">
            {typingNames.length > 0 && `${typingNames.join(", ")} ${typingNames.length === 1 ? "is" : "are"} typing…`}
          </p>
          <form className="composer" onSubmit={sendMessage}>
            <input aria-label="Message" value={message} onChange={changeMessage} onBlur={stopTyping}
              placeholder="Type a message..." maxLength={2000} />
            <button type="submit" disabled={!message.trim()}>Send <span aria-hidden="true">→</span></button>
          </form>
        </section>
      </div>
    </main>
  );
}

export default App;

