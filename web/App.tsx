import { useEffect, useState, type FormEvent } from "react";

type Message = { id: number; message: string; reply: string };

async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, body === undefined ? undefined : {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const { error } = await res.json().catch(() => ({ error: null }));
    throw new Error(error ?? `Request failed (${res.status})`);
  }
  return res.json();
}

export function App() {
  const [mode, setMode] = useState("connecting");
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ mode: string }>("/health").then((h) => setMode(h.mode), () => setMode("API offline"));
    api<Message[]>("/api/messages").then(setMessages, (e: Error) => setError(e.message));
  }, []);

  async function send(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const saved = await api<Message>("/api/messages", { message: draft });
      setMessages((all) => [saved, ...all]);
      setDraft("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      <header>
        <h1>DevHawk</h1>
        <span className="mode">{mode}</span>
      </header>
      <form onSubmit={send}>
        <input
          aria-label="Message"
          placeholder="Ask something"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button disabled={busy || !draft.trim()}>{busy ? "Thinking…" : "Send"}</button>
      </form>
      {error && <p role="alert">{error}</p>}
      <ul>
        {messages.map((m) => (
          <li key={m.id}>
            <strong>{m.message}</strong>
            <p>{m.reply}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
