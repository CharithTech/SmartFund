import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../../services/apiClient";
import "./connections.css";

const TABS = [
  { key: "incoming", label: "Incoming" },
  { key: "outgoing", label: "Outgoing" },
  { key: "accepted", label: "Connected" },
];

export default function ConnectionsPage({ role }) {
  const [tab, setTab] = useState("incoming");
  const [state, setState] = useState({ status: "loading" });
  const generation = useRef(0);

  async function load(nextTab = tab) {
    const current = generation.current + 1;
    generation.current = current;
    setState({ status: "loading" });
    try {
      const payload = await apiRequest(
        `/api/connections/${nextTab}?limit=100&offset=0`,
        { authenticated: true },
      );
      if (generation.current === current) {
        setState({ status: "success", payload });
      }
    } catch (error) {
      if (generation.current === current) {
        setState({
          status: "error",
          message: error?.message || "Unable to load connections.",
        });
      }
    }
  }

  useEffect(() => {
    load(tab);
    return () => {
      generation.current += 1;
    };
  }, [tab]);

  async function transition(connectionId, action) {
    const current = generation.current;
    setState((existing) =>
      existing.status === "success"
        ? { ...existing, busyId: connectionId }
        : existing,
    );
    try {
      await apiRequest(`/api/connections/${connectionId}/${action}`, {
        method: "PATCH",
        authenticated: true,
      });
      if (generation.current === current) {
        await load(tab);
      }
    } catch (error) {
      if (generation.current === current) {
        setState((existing) => ({
          ...(existing.status === "success" ? existing : { status: "success", payload: null }),
          busyId: null,
          actionError: error?.message || "The connection update could not be completed.",
        }));
      }
    }
  }

  const connections =
    state.status === "success" && state.payload
      ? state.payload.connections
      : [];

  return (
    <div className="page-view connections-page">
      <section className="connections-header">
        <div>
          <p className="eyebrow">{role.toUpperCase()} WORKSPACE / RELATIONSHIPS</p>
          <h2>Connections</h2>
          <p>Manage professional requests and established startup-investor relationships.</p>
        </div>
        <button
          className="connections-refresh"
          disabled={state.status === "loading"}
          onClick={() => load(tab)}
          type="button"
        >
          {state.status === "loading" ? "Loading…" : "Refresh"}
        </button>
      </section>

      <div className="connections-tabs" role="tablist" aria-label="Connection sections">
        {TABS.map((item) => (
          <button
            aria-selected={tab === item.key}
            className={tab === item.key ? "connections-tab connections-tab--active" : "connections-tab"}
            key={item.key}
            onClick={() => setTab(item.key)}
            role="tab"
            type="button"
          >
            {item.label}
          </button>
        ))}
      </div>

      {state.status === "loading" && (
        <div className="connections-status" role="status">Loading connections…</div>
      )}
      {state.status === "error" && (
        <div className="connections-status connections-status--error" role="alert">
          <p>{state.message}</p>
          <button onClick={() => load(tab)} type="button">Try again</button>
        </div>
      )}
      {state.status === "success" && state.actionError && (
        <p className="connections-action-error" role="alert">{state.actionError}</p>
      )}
      {state.status === "success" && connections.length === 0 && (
        <section className="connections-empty" role="status">
          <span aria-hidden="true">SF</span>
          <h3>No {tab} connections</h3>
          <p>
            {tab === "incoming"
              ? "New connection requests from the other workspace role will appear here."
              : tab === "outgoing"
                ? "Requests you send will appear here until they are accepted or withdrawn."
                : "Accepted startup-investor relationships will appear here."}
          </p>
        </section>
      )}
      {state.status === "success" && connections.length > 0 && (
        <div className="connections-list">
          {connections.map((connection) => (
            <article className="connection-card" key={connection.id}>
              <div className="connection-card-heading">
                <div>
                  <p className="eyebrow">{connection.counterpart.role}</p>
                  <h3>{connection.counterpart.name}</h3>
                </div>
                <span className={`connection-status connection-status--${connection.status}`}>
                  {connection.status.charAt(0).toUpperCase() + connection.status.slice(1)}
                </span>
              </div>
              <p className="connection-description">{connection.counterpart.description}</p>
              {connection.request_message && (
                <blockquote>“{connection.request_message}”</blockquote>
              )}
              <dl className="connection-details">
                <div><dt>Requested</dt><dd>{new Date(connection.created_at).toLocaleString()}</dd></div>
                {connection.responded_at && (
                  <div><dt>Responded</dt><dd>{new Date(connection.responded_at).toLocaleString()}</dd></div>
                )}
              </dl>
              <div className="connection-actions">
                {tab === "incoming" && (
                  <>
                    <button disabled={state.busyId === connection.id} onClick={() => transition(connection.id, "accept")} type="button">Accept</button>
                    <button disabled={state.busyId === connection.id} onClick={() => transition(connection.id, "decline")} type="button">Decline</button>
                  </>
                )}
                {tab === "outgoing" && (
                  <button disabled={state.busyId === connection.id} onClick={() => transition(connection.id, "withdraw")} type="button">Withdraw</button>
                )}
                {tab === "accepted" && (
                  <button disabled={state.busyId === connection.id} onClick={() => transition(connection.id, "disconnect")} type="button">Disconnect</button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
