"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { LabelCreation, type LabelInput } from "./label-creation";
import { LabelPreview } from "./label-preview";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
type Account = { name: string; email: string };
type Label = { id: number; easypost_shipment_id: string; created_at: string };
type LabelPage = {
  data: Label[];
  current_page: number;
  prev_page_url: string | null;
  next_page_url: string | null;
};
type Preview = { id: number; url: string };

class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function request(path: string, options: RequestInit = {}) {
  const response = await fetch(`${apiUrl}/api/${path}`, {
    ...options,
    credentials: "include",
    cache: "no-store",
    headers: { Accept: "application/json", ...options.headers },
  });

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new ApiError(data?.message ?? "The request failed. Please try again.", response.status);
  }
  return response;
}

async function fetchHistory(pageUrl?: string): Promise<LabelPage> {
  const query = pageUrl ? new URL(pageUrl).search : "";
  return (await request(`labels${query}`)).json();
}

async function post(path: string, body?: object) {
  const { token } = await (await request("csrf")).json();
  return request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRF-TOKEN": token },
    body: JSON.stringify(body ?? {}),
  });
}

function dateTime(date: string) {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(date));
}

export default function Home() {
  const [account, setAccount] = useState<Account | null>(null);
  const [history, setHistory] = useState<LabelPage | null>(null);
  const [historyError, setHistoryError] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const previewTrigger = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    let active = true;

    async function restore() {
      try {
        const signedIn = await (await request("session")).json();
        if (active) setAccount(signedIn);
        try {
          const page = await fetchHistory();
          if (active) setHistory(page);
        } catch {
          if (active) setHistoryError(true);
        }
      } catch (err) {
        if (active && !(err instanceof ApiError && err.status === 401)) {
          setError("Unable to load the workspace. Check that the backend is running.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void restore();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview.url);
  }, [preview]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The request failed.");
    } finally {
      setBusy(false);
    }
  }

  async function openLabel(id: number) {
    const file = await (await request(`labels/${id}`)).blob();
    setPreview({ id, url: URL.createObjectURL(file) });
  }

  async function loadHistory(pageUrl?: string) {
    setHistoryError(false);
    setHistoryLoading(true);
    try {
      setHistory(await fetchHistory(pageUrl));
    } catch {
      setHistoryError(true);
    } finally {
      setHistoryLoading(false);
    }
  }

  function navigateHistory(pageUrl: string | null) {
    if (pageUrl) void run(() => loadHistory(pageUrl));
  }

  function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void run(async () => {
      setAccount(await (await post("login", Object.fromEntries(data))).json());
      await loadHistory();
    });
  }

  function logout() {
    void run(async () => {
      await post("logout");
      setAccount(null);
      setPreview(null);
      setHistory(null);
      setHistoryError(false);
    });
  }

  async function createLabel(input: LabelInput) {
    setError("");
    const label: Label = await (await post("labels", input)).json();
    return label.id;
  }

  function refreshAfterCreation(id: number, trigger: HTMLButtonElement | null) {
    previewTrigger.current = trigger;
    void run(async () => {
      try {
        await openLabel(id);
      } finally {
        await loadHistory();
      }
    });
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="brand-icon"><Icon name="package" /></span>
            <span>USPS Label Desk</span>
            <span className="test-mode">Test mode</span>
          </div>
          {account && (
            <nav className="account" aria-label="Account">
              <span>{account.email}</span>
              <button className="text-button" disabled={busy} onClick={logout}><Icon name="logout" />Sign out</button>
            </nav>
          )}
        </div>
      </header>
      <main className={account ? "workspace" : "login-layout"}>
        {error && <p className="error" role="alert">{error}</p>}
        {loading ? <p role="status">Loading workspace…</p> : account ? (
          <>
            <div className="intro">
              <div>
                <h1>Shipping labels</h1>
                <p>Create, manage, and print your USPS shipping labels.</p>
              </div>
              <LabelCreation disabled={busy} onCreate={createLabel} onCreated={refreshAfterCreation} />
            </div>
            <section className="panel history-panel" aria-labelledby="history-heading">
              <header className="history-header">
                <div>
                  <h2 id="history-heading">Label history</h2>
                  <p>Previously generated domestic USPS test labels.</p>
                </div>
                <span id="filters-status">Filters coming soon</span>
              </header>
              <fieldset className="history-filters" aria-label="Filters" aria-describedby="filters-status" disabled>
                <label>
                  Tracking number
                  <span className="search-field"><Icon name="search" /><input type="search" placeholder="Search by tracking number" /></span>
                </label>
                <label>Created from<input type="date" /></label>
                <label>Created to<input type="date" /></label>
              </fieldset>
              {historyError ? (
                <div className="history-message">
                  <span className="history-message-icon failure"><Icon name="alert" /></span>
                  <p className="history-message-title" role="alert">Unable to load label history</p>
                  <p>The server returned an error while fetching your labels. Please try again.</p>
                  <button className="text-button" disabled={busy} onClick={() => void run(() => loadHistory())}>Retry</button>
                </div>
              ) : historyLoading || !history ? (
                <div className="history-message" role="status">Loading label history…</div>
              ) : history.data.length === 0 ? (
                <div className="history-message">
                  <span className="history-message-icon"><Icon name="package" /></span>
                  <p>Your generated labels will appear here.</p>
                </div>
              ) : (
                <div className="history-table-scroll">
                  <table className="history-table">
                    <thead>
                      <tr><th scope="col">EasyPost shipment ID</th><th scope="col">Created at</th><th scope="col">Actions</th></tr>
                    </thead>
                    <tbody>
                      {history.data.map((label) => (
                        <tr key={label.id}>
                          <td><code>{label.easypost_shipment_id}</code></td>
                          <td><time dateTime={label.created_at}>{dateTime(label.created_at)}</time></td>
                          <td>
                            <button className="text-button" disabled={busy} onClick={(event) => {
                              previewTrigger.current = event.currentTarget;
                              void run(() => openLabel(label.id));
                            }}>Open label</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <nav className="history-pagination" aria-label="Label history pagination">
                <button className="text-button" disabled={busy || historyError || !history?.prev_page_url} onClick={() => navigateHistory(history?.prev_page_url ?? null)}>
                  <Icon name="previous" />Previous
                </button>
                <span aria-live="polite">Page {history?.current_page ?? 1}</span>
                <button className="text-button" disabled={busy || historyError || !history?.next_page_url} onClick={() => navigateHistory(history?.next_page_url ?? null)}>
                  Next<Icon name="next" />
                </button>
              </nav>
            </section>
          </>
        ) : (
          <section className="panel">
            <h1>Sign in</h1>
            <form className="login-form" onSubmit={login}>
              <label>Email<input name="email" type="email" autoComplete="username" required /></label>
              <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
              <button className="primary" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
            </form>
          </section>
        )}
      </main>
      {preview && <LabelPreview id={preview.id} url={preview.url} onClose={() => {
        setPreview(null);
        requestAnimationFrame(() => previewTrigger.current?.focus());
      }} />}
    </>
  );
}
