"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
type Account = { name: string; email: string };
type Label = {
  id: number;
  easypost_shipment_id: string | null;
  created_at: string;
  status: "pending" | "ready" | "failed";
  error_message: string | null;
};
const labelStatus = { pending: "Pending", ready: "Ready", failed: "Failed" };
const statusCheckWindow = 10_000;
const statusCheckInterval = 2_000;
type LabelPage = {
  data: Label[];
  current_page: number;
  current_page_url: string;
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

async function fetchHistory(pageUrl?: string, signal?: AbortSignal): Promise<LabelPage> {
  const query = pageUrl ? new URL(pageUrl).search : "";
  return (await request(`labels${query}`, { signal })).json();
}

async function post(path: string, body?: object) {
  const { token } = await (await request("csrf")).json();
  return request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRF-TOKEN": token },
    body: JSON.stringify(body ?? {}),
  });
}

const addresses = [
  ["name", "Full name", "name", true],
  ["street1", "Street address", "address-line1", true],
  ["street2", "Apartment or suite", "address-line2", false],
  ["city", "City", "address-level2", true],
  ["state", "State (2 letters)", "address-level1", true],
  ["zip", "ZIP code", "postal-code", true],
] as const;
const measurements = [
  ["weight", "Weight (oz)"],
  ["length", "Length (in)"],
  ["width", "Width (in)"],
  ["height", "Height (in)"],
] as const;

function AddressFields({ title, section }: { title: string; section: string }) {
  return (
    <fieldset>
      <legend>{title}</legend>
      <div className="address-fields">
        {addresses.map(([field, label, autocomplete, required]) => (
          <label key={field} className={["name", "street1", "street2"].includes(field) ? "full" : undefined}>
            {label}
            <input
              name={`${section}.${field}`}
              autoComplete={`section-${section} ${autocomplete}`}
              maxLength={field === "state" ? 2 : field === "zip" ? 10 : 100}
              minLength={field === "state" ? 2 : undefined}
              required={required}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function getAddress(data: FormData, section: string) {
  return {
    ...Object.fromEntries(addresses.map(([field]) => [field, String(data.get(`${section}.${field}`) ?? "").trim()])),
    country: "US",
  };
}

function dateTime(date: string) {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(date));
}

export default function Home() {
  const [account, setAccount] = useState<Account | null>(null);
  const [history, setHistory] = useState<LabelPage | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const previewSection = useRef<HTMLElement>(null);
  const statusCheck = useRef<AbortController | null>(null);
  const [checkingId, setCheckingId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;

    async function restore() {
      try {
        const signedIn = await (await request("session")).json();
        if (active) setAccount(signedIn);
        const page = await fetchHistory();
        if (active) setHistory(page);
      } catch (err) {
        if (active && !(err instanceof ApiError && err.status === 401)) {
          setError("Unable to load the workspace. Check that the backend is running.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void restore();
    return () => {
      active = false;
      statusCheck.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!preview) return;
    previewSection.current?.scrollIntoView({ block: "nearest" });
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

  function cancelStatusCheck() {
    statusCheck.current?.abort();
    statusCheck.current = null;
    setCheckingId(null);
  }

  function navigateHistory(pageUrl: string | null) {
    if (!pageUrl) return;
    cancelStatusCheck();
    void run(async () => setHistory(await fetchHistory(pageUrl)));
  }

  async function checkLabelStatus(labelId: number, pageUrl: string) {
    if (statusCheck.current) return;

    const controller = new AbortController();
    statusCheck.current = controller;
    setCheckingId(labelId);
    setError("");
    const deadline = window.setTimeout(() => controller.abort(), statusCheckWindow);

    try {
      while (!controller.signal.aborted) {
        const updated = await fetchHistory(pageUrl, controller.signal);
        if (controller.signal.aborted) break;

        setHistory(updated);
        if (updated.data.find((label) => label.id === labelId)?.status !== "pending") break;
        await new Promise<void>((resolve) => window.setTimeout(resolve, statusCheckInterval));
      }
    } catch {
      if (!controller.signal.aborted) setError("Could not check label status. Try again.");
    } finally {
      window.clearTimeout(deadline);
      if (statusCheck.current === controller) {
        statusCheck.current = null;
        setCheckingId(null);
      }
    }
  }

  function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void run(async () => {
      setAccount(await (await post("login", Object.fromEntries(data))).json());
      setHistory(await fetchHistory());
    });
  }

  function logout() {
    cancelStatusCheck();
    void run(async () => {
      await post("logout");
      setAccount(null);
      setPreview(null);
      setHistory(null);
    });
  }

  function createLabel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    cancelStatusCheck();
    void run(async () => {
      try {
        await post("labels", {
          from_address: getAddress(data, "from"),
          to_address: getAddress(data, "to"),
          parcel: Object.fromEntries(measurements.map(([field]) => [field, Number(data.get(field))])),
        });
      } catch (err) {
        if (err instanceof ApiError && err.status < 500) throw err;
        throw new Error("Couldn't confirm the request. Reload the page and check your history before submitting again.");
      }

      try {
        setHistory(await fetchHistory());
      } catch {
        throw new Error("The request was accepted. Reload the page to see it in your history.");
      }
    });
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <span className="brand">USPS Label Desk</span>
          {account && <div className="account"><span>{account.email}</span><button className="text-button" disabled={busy} onClick={logout}>Sign out</button></div>}
        </div>
      </header>
      <main className={account ? "workspace" : "login-layout"}>
        {error && <p className="error" role="alert">{error}</p>}
        {loading ? <p role="status">Loading workspace…</p> : account ? (
          <>
            <div className="intro"><h1>Shipping labels</h1><p>Create printable USPS test labels for shipments within the United States.</p></div>
            <section className="panel" aria-labelledby="create-heading">
              <h2 id="create-heading">Create a label</h2>
              <form onSubmit={createLabel}>
                <div className="addresses"><AddressFields title="From" section="from" /><AddressFields title="To" section="to" /></div>
                <fieldset className="parcel">
                  <legend>Package</legend>
                  <div className="measurements">
                    {measurements.map(([field, label]) => (
                      <label key={field}>{label}<input name={field} type="number" min="0.01" step="any" required /></label>
                    ))}
                  </div>
                </fieldset>
                <button className="primary" type="submit" disabled={busy}>{busy ? "Please wait…" : "Generate test label"}</button>
              </form>
            </section>
            {preview && (
              <section className="panel" ref={previewSection} aria-labelledby="preview-heading">
                <div className="section-header">
                  <h2 id="preview-heading">Label preview</h2>
                  <div className="actions">
                    <button className="primary" onClick={() => window.print()}>Print label</button>
                    <button className="text-button" onClick={() => setPreview(null)}>Close preview</button>
                  </div>
                </div>
                {/* A browser-generated object URL points to the authenticated file response. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="label-preview" src={preview.url} alt={`USPS shipping label ${preview.id}`} />
              </section>
            )}
            <section className="panel" aria-labelledby="history-heading">
              <h2 id="history-heading">Label history</h2>
              {history?.data.length === 0 && <p className="empty">Your generated labels will appear here.</p>}
              {!!history?.data.length && (
                <ul className="history">
                  {history.data.map((label) => (
                    <li key={label.id}>
                      <div>
                        <time dateTime={label.created_at}>{dateTime(label.created_at)}</time>
                        <span className="label-status" aria-live="polite">{labelStatus[label.status]}</span>
                        {label.easypost_shipment_id && <code>{label.easypost_shipment_id}</code>}
                        {label.error_message && <p className="label-error">{label.error_message}</p>}
                      </div>
                      {label.status === "pending" && (
                        <button className="text-button" disabled={busy || checkingId !== null} onClick={() => void checkLabelStatus(label.id, history.current_page_url)}>
                          {checkingId === label.id ? "Checking…" : "Check status"}
                        </button>
                      )}
                      {label.status === "ready" && (
                        <button className="text-button" disabled={busy} onClick={() => void run(() => openLabel(label.id))}>Open label</button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {history && (
                <nav className="actions history-pagination" aria-label="Label history pagination">
                  <button className="text-button" disabled={busy || history.prev_page_url === null} onClick={() => navigateHistory(history.prev_page_url)}>Previous</button>
                  <span aria-live="polite">Page {history.current_page}</span>
                  <button className="text-button" disabled={busy || history.next_page_url === null} onClick={() => navigateHistory(history.next_page_url)}>Next</button>
                </nav>
              )}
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
      {preview && (
        <div className="print-label">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview.url} alt="USPS shipping label" />
        </div>
      )}
    </>
  );
}
