import { useEffect, useRef, useState, useMemo } from "react";
import API from "../services/api";

function websocketUrl() {
  const raw = import.meta.env.VITE_WS_URL;
  if (typeof raw === "string" && raw.trim()) {
    return raw.trim().replace(/\/+$/, "");
  }
  if (import.meta.env.DEV) {
    return "ws://localhost:3000";
  }
  return "";
}

function readStoredUser() {
  try {
    const token = localStorage.getItem("token");
    if (!token) return null;
    const raw = localStorage.getItem("user");
    if (!raw) return null;
    const user = JSON.parse(raw);
    if (!user || typeof user !== "object" || !user._id) return null;
    return user;
  } catch {
    return null;
  }
}

function senderKey(sender) {
  if (sender == null) return "";
  if (typeof sender === "object") {
    const id = sender._id ?? sender.id;
    if (id != null) return String(id);
  }
  return String(sender);
}

function isSentByMe(msgSender, currentUserId) {
  return senderKey(msgSender) === senderKey(currentUserId);
}

function normalizeWsMessage(data, peerUserId) {
  const doc = data.data;
  if (doc != null && typeof doc === "object") {
    return {
      _id: doc._id,
      sender: doc.sender,
      receiver: doc.receiver,
      message: doc.message ?? data.message,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    };
  }
  return {
    sender: data.senderId,
    receiver: peerUserId,
    message: data.message,
  };
}

function getMessageDisplayTime(msg) {
  const raw = msg.createdAt ?? msg.updatedAt ?? msg._localSentAt;
  if (raw == null) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function Chat({ setPage }) {
  const socketRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const selectedUserRef = useRef(null);

  const [currentUser] = useState(readStoredUser);
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [typingUser, setTypingUser] = useState(null);

  useEffect(() => {
    selectedUserRef.current = selectedUser;
  }, [selectedUser]);

  const myId = senderKey(currentUser?._id);

  const isOnline = (userId) => onlineUsers.some((id) => senderKey(id) === senderKey(userId));

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        String(u.name ?? "").toLowerCase().includes(q) ||
        String(u.email ?? "").toLowerCase().includes(q)
    );
  }, [users, searchQuery]);

  useEffect(() => {
    if (!currentUser?._id) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      setPage("login");
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await API.get("/users");
        if (!cancelled) setUsers(res.data.users ?? []);
      } catch (error) {
        console.log(error.response?.data?.message || "Failed to load users");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentUser?._id, setPage]);

  useEffect(() => {
    if (!selectedUser?._id) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await API.get(`/chat/messages/${selectedUser._id}`);
        if (!cancelled) setMessages(res.data.messages ?? []);
      } catch (error) {
        console.log(error.response?.data?.message || "Failed to load messages");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedUser?._id]);

  useEffect(() => {
    if (!currentUser?._id) return;

    const wsUrl = websocketUrl();
    if (!wsUrl) {
      console.error(
        "[ConnectX] VITE_WS_URL is not set. Configure it in Vercel (or .env) for production."
      );
      return;
    }

    const ws = new WebSocket(wsUrl);
    socketRef.current = ws;

    ws.onopen = () => {
      const token = localStorage.getItem("token");
      if (!token) {
        ws.close();
        return;
      }
      ws.send(
        JSON.stringify({
          type: "join",
          token,
          userId: String(currentUser._id),
        })
      );
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);

      if (data.type === "receive_message") {
        const sel = selectedUserRef.current;
        if (!sel || senderKey(data.senderId) !== senderKey(sel._id)) return;
        const incoming = normalizeWsMessage(data, String(sel._id));
        setMessages((prev) => {
          const incomingId = incoming._id;
          if (
            incomingId != null &&
            prev.some((m) => m._id != null && senderKey(m._id) === senderKey(incomingId))
          ) {
            return prev;
          }
          return [...prev, incoming];
        });
      }

      if (data.type === "online_users") {
        setOnlineUsers(data.users);
      }

      if (data.type === "user_typing") {
        const sel = selectedUserRef.current;
        if (sel && senderKey(data.senderId) === senderKey(sel._id)) {
          setTypingUser(data.senderId);
        }
      }

      if (data.type === "user_stop_typing") {
        const sel = selectedUserRef.current;
        if (sel && senderKey(data.senderId) === senderKey(sel._id)) {
          setTypingUser(null);
        }
      }

      if (data.type === "auth_error") {
        console.warn(data.message || "WebSocket auth failed");
        try {
          socketRef.current?.close();
        } catch {
          /* ignore */
        }
        socketRef.current = null;
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        setPage("login");
      }
    };

    ws.onclose = () => {
      console.log("WebSocket disconnected");
    };

    return () => {
      ws.close();
    };
  }, [currentUser?._id, setPage]);

  function selectContact(u) {
    if (selectedUser && senderKey(selectedUser._id) === senderKey(u._id)) return;
    setSelectedUser(u);
    setMessages([]);
    setTypingUser(null);
  }

  function sendMessage() {
    if (!message.trim() || !selectedUser?._id) return;
    const ws = socketRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    const receiverId = String(selectedUser._id);
    const text = message.trim();

    ws.send(
      JSON.stringify({
        type: "send_message",
        receiverId,
        message: text,
      })
    );

    const stamp = new Date().toISOString();
    setMessages((prev) => [
      ...prev,
      {
        _clientKey: `c_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
        sender: myId,
        receiver: receiverId,
        message: text,
        createdAt: stamp,
        _localSentAt: stamp,
      },
    ]);

    setMessage("");
  }

  function handleTyping(e) {
    setMessage(e.target.value);
    if (!selectedUser?._id) return;

    const ws = socketRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    const receiverId = String(selectedUser._id);
    ws.send(JSON.stringify({ type: "typing", receiverId }));

    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      if (!socketRef.current || socketRef.current.readyState !== WebSocket.OPEN) return;
      socketRef.current.send(JSON.stringify({ type: "stop_typing", receiverId }));
    }, 1000);
  }

  function logout() {
    clearTimeout(typingTimeoutRef.current);
    try {
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
    } catch {
      /* ignore */
    }
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setPage("login");
  }

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-white text-black flex items-center justify-center p-4">
        <p className="rounded-lg bg-[#E11D48] text-white px-5 py-3 text-sm font-semibold" role="status">
          Invalid or missing session. Returning to login…
        </p>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col md:flex-row bg-white text-black overflow-hidden">
      <aside
        className="w-full md:w-80 md:shrink-0 bg-white border-b md:border-b-0 md:border-r border-neutral-200 flex flex-col max-h-[42vh] md:max-h-none"
        aria-label="Contacts and search"
      >
        <header className="px-4 h-[64px] flex items-center gap-2.5 border-b border-neutral-200 flex-none">
          <div className="w-8 h-8 rounded-lg bg-[#0044FF] text-white flex items-center justify-center font-black text-sm">
            X
          </div>
          <h1 className="text-lg font-bold tracking-tight">ConnectX</h1>
        </header>

        <div className="p-3 shrink-0">
          <input
            type="search"
            className="w-full rounded-lg bg-neutral-100 text-black placeholder:text-neutral-500 px-3.5 py-2 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0044FF]"
            placeholder="Search contacts..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoComplete="off"
          />
        </div>

        <div className="px-4 pb-2 text-[11px] font-bold uppercase tracking-wider text-neutral-500 shrink-0">
          People ({filteredUsers.length})
        </div>

        <ul className="flex-1 overflow-y-auto px-2 pb-2 space-y-1">
          {filteredUsers.length === 0 ? (
            <li className="px-3 py-6 text-center text-xs font-medium text-neutral-500">
              No contacts found
            </li>
          ) : (
            filteredUsers.map((u) => {
              const idKey = senderKey(u._id);
              const selected = selectedUser && senderKey(selectedUser._id) === idKey;
              const online = isOnline(u._id);
              return (
                <li key={idKey}>
                  <button
                    type="button"
                    className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center gap-3 transition-colors cursor-pointer ${
                      selected
                        ? "bg-[#0044FF] text-white"
                        : "bg-white text-black hover:bg-neutral-100"
                    }`}
                    onClick={() => selectContact(u)}
                  >
                    <div className="relative shrink-0">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm ${
                          selected
                            ? "bg-white text-[#0044FF]"
                            : "bg-[#0A0A0A] text-white"
                        }`}
                      >
                        {String(u.name ?? "?").charAt(0).toUpperCase()}
                      </div>
                      {online ? (
                        <span
                          className={`w-3 h-3 rounded-full bg-[#16A34A] border-2 absolute bottom-0 right-0 ${
                            selected ? "border-[#0044FF]" : "border-white"
                          }`}
                          title="Online"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold truncate">{u.name}</span>
                        {online ? (
                          <span
                            className={`text-[10px] font-bold uppercase shrink-0 ${
                              selected ? "text-white" : "text-[#16A34A]"
                            }`}
                          >
                            Online
                          </span>
                        ) : null}
                      </div>
                      <div
                        className={`text-xs truncate ${
                          selected ? "text-white" : "text-neutral-500"
                        }`}
                      >
                        {u.email}
                      </div>
                    </div>
                  </button>
                </li>
              );
            })
          )}
        </ul>

        <footer className="px-4 h-[68px] border-t border-neutral-200 flex items-center justify-between gap-3 flex-none bg-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#0044FF] text-white flex items-center justify-center text-xs font-black shrink-0">
              {String(currentUser.name ?? "?").charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate leading-tight">
                {currentUser.name}
              </div>
              <div className="text-[11px] font-medium text-neutral-500 truncate leading-tight">
                {currentUser.email}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="rounded-lg border border-[#E11D48] text-[#E11D48] px-2.5 py-1.5 text-xs font-bold hover:bg-[#E11D48] hover:text-white transition-colors shrink-0 cursor-pointer"
            onClick={logout}
          >
            Log out
          </button>
        </footer>
      </aside>

      <section className="flex-1 flex flex-col min-w-0 min-h-0 bg-white" aria-label="Conversation">
        <header className="h-[64px] border-b border-neutral-200 px-6 flex items-center justify-between gap-4 bg-white flex-none">
          {selectedUser ? (
            <>
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full shrink-0 bg-[#0A0A0A] text-white flex items-center justify-center font-bold text-sm">
                  {String(selectedUser.name ?? "?").charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold truncate leading-tight">{selectedUser.name}</h2>
                  <p className="flex items-center gap-1.5 text-xs font-semibold leading-tight mt-0.5">
                    <span
                      className={`w-2 h-2 rounded-full inline-block ${
                        isOnline(selectedUser._id) ? "bg-[#16A34A]" : "bg-neutral-400"
                      }`}
                    />
                    <span
                      className={
                        isOnline(selectedUser._id) ? "text-[#16A34A]" : "text-neutral-500"
                      }
                    >
                      {isOnline(selectedUser._id) ? "Online" : "Offline"}
                    </span>
                  </p>
                </div>
              </div>
              {typingUser ? (
                <span
                  className="rounded-full bg-[#0044FF] text-white px-3 py-1 text-xs font-semibold shrink-0"
                  role="status"
                >
                  Typing...
                </span>
              ) : null}
            </>
          ) : (
            <div className="min-w-0">
              <h2 className="text-base font-bold">Messages</h2>
              <p className="text-xs font-medium text-neutral-500">
                Select a contact to start chatting
              </p>
            </div>
          )}
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-4 bg-white">
          {!selectedUser ? (
            <div className="h-full flex items-center justify-center">
              <div className="text-center max-w-xs space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-[#0044FF] text-white font-black text-xl flex items-center justify-center mx-auto">
                  X
                </div>
                <p className="text-lg font-bold">No conversation selected</p>
                <p className="text-sm font-medium text-neutral-500">
                  Pick a contact on the left to start chatting.
                </p>
              </div>
            </div>
          ) : (
            messages.map((msg, index) => {
              const mine = isSentByMe(msg.sender, currentUser?._id);
              const displayTime = getMessageDisplayTime(msg);
              const dateTimeAttr =
                msg.createdAt ?? msg.updatedAt ?? msg._localSentAt ?? undefined;
              const rowKey =
                msg._id != null
                  ? senderKey(msg._id)
                  : msg._clientKey != null
                    ? msg._clientKey
                    : `row-${index}`;
              return (
                <div
                  key={rowKey}
                  className={`flex flex-col ${mine ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[72%] px-4 py-2.5 text-sm font-medium rounded-2xl ${
                      mine
                        ? "bg-[#0044FF] text-white rounded-br-sm"
                        : "bg-[#0A0A0A] text-white rounded-bl-sm"
                    }`}
                  >
                    <p className="whitespace-pre-wrap break-words">{msg.message}</p>
                  </div>
                  {displayTime ? (
                    <time
                      className="text-[11px] font-medium text-neutral-500 mt-1 px-1"
                      {...(dateTimeAttr ? { dateTime: String(dateTimeAttr) } : {})}
                    >
                      {displayTime}
                    </time>
                  ) : null}
                </div>
              );
            })
          )}
        </div>

        <footer className="h-[68px] border-t border-neutral-200 px-5 flex items-center bg-white flex-none">
          <div className="flex gap-3 w-full">
            <input
              type="text"
              className="flex-1 rounded-xl bg-neutral-100 text-black placeholder:text-neutral-500 px-4 py-2.5 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0044FF] disabled:cursor-not-allowed"
              placeholder={selectedUser ? "Write a message..." : "Select a contact to message"}
              disabled={!selectedUser}
              value={message}
              onChange={handleTyping}
              onKeyDown={(e) => {
                if (e.key === "Enter") sendMessage();
              }}
            />
            <button
              type="button"
              className="rounded-xl bg-[#0044FF] text-white px-6 py-2.5 text-sm font-bold hover:bg-black transition-colors disabled:bg-neutral-300 disabled:text-neutral-500 cursor-pointer disabled:cursor-not-allowed"
              onClick={sendMessage}
              disabled={!selectedUser}
              aria-label="Send message"
            >
              Send
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}

export default Chat;
