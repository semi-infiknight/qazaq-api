import { useEffect, useMemo, useState } from "react";
import { Link, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { fetchApi, fetchCategory, fetchCompanyHub, fetchSearch } from "../lib/api.js";
import { useFarcaster } from "./farcasterContext.js";

function authLabel(auth) {
  if (!auth || auth === "none") return "Open";
  if (auth === "apiKey") return "API key";
  if (auth === "oauth") return "OAuth";
  return auth;
}

function useHaptics(sdk, enabled) {
  return useMemo(() => {
    const fire = (run) => {
      if (!enabled || !sdk) return;
      Promise.resolve(run()).catch(() => {});
    };
    return {
      selection: () => fire(() => sdk.haptics.selectionChanged()),
      impact: () => fire(() => sdk.haptics.impactOccurred("light")),
      success: () => fire(() => sdk.haptics.notificationOccurred("success")),
      error: () => fire(() => sdk.haptics.notificationOccurred("error")),
    };
  }, [sdk, enabled]);
}

function useReady(sdk) {
  useEffect(() => {
    if (!sdk) return undefined;
    let cancel = false;
    sdk.actions
      .ready()
      .then(() => {
        if (cancel) return;
        window.__QAZAQ_MINI_READY__ = { called: true, ok: true, at: Date.now() };
      })
      .catch((err) => {
        window.__QAZAQ_MINI_READY__ = {
          called: true,
          ok: false,
          error: String(err?.message || err),
          at: Date.now(),
        };
      });
    return () => {
      cancel = true;
    };
  }, [sdk]);
}

function insetsStyle(context) {
  const insets = context?.client?.safeAreaInsets || {};
  const edge = (value, envName) => `max(${Number(value) || 0}px, env(${envName}, 0px))`;
  return {
    paddingTop: edge(insets.top, "safe-area-inset-top"),
    paddingRight: edge(insets.right, "safe-area-inset-right"),
    paddingBottom: edge(insets.bottom, "safe-area-inset-bottom"),
    paddingLeft: edge(insets.left, "safe-area-inset-left"),
  };
}

function Avatar({ user }) {
  const [failed, setFailed] = useState(false);
  const label = (user?.displayName || user?.username || "You").slice(0, 1).toUpperCase();
  if (!user?.pfpUrl || failed) {
    return <span className="fc-mini-avatar-fallback">{label}</span>;
  }
  return <img src={user.pfpUrl} alt="" onError={() => setFailed(true)} />;
}

function Shell({ children }) {
  const { sdk, context } = useFarcaster();
  const haptics = useHaptics(sdk, context?.features?.haptics);
  const [verified, setVerified] = useState(null);
  const [authNote, setAuthNote] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [added, setAdded] = useState(context?.client?.added === true);
  const shown = verified || context?.user || null;
  const location = context?.location;

  const banner = useMemo(() => {
    if (location?.type === "notification") return location.notification?.title || "Opened from a notification";
    if (location?.type === "cast_embed" || location?.type === "cast_share") {
      const name = location.cast?.author?.username;
      return name ? `Opened from @${name}` : "Opened from a cast";
    }
    return "";
  }, [location]);

  async function verify() {
    setAuthBusy(true);
    setAuthNote("");
    haptics.impact();
    try {
      const res = await sdk.quickAuth.fetch("/api/mini/me");
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Sign-in failed");
      setVerified(body);
      haptics.success();
    } catch (err) {
      const rejected = err?.name === "RejectedByUser" || /reject/i.test(err?.message || "");
      setAuthNote(rejected ? "Sign-in cancelled" : "Could not verify with Farcaster");
      haptics.error();
    } finally {
      setAuthBusy(false);
    }
  }

  async function addApp() {
    haptics.impact();
    try {
      await sdk.actions.addMiniApp();
      setAdded(true);
      haptics.success();
    } catch (err) {
      const rejected = err?.name === "RejectedByUser" || /reject/i.test(err?.message || "");
      setAuthNote(rejected ? "Add cancelled" : "Could not add the mini app");
      haptics.error();
    }
  }

  function openProfile() {
    if (!shown?.fid) return;
    haptics.selection();
    sdk.actions.viewProfile({ fid: Number(shown.fid) }).catch(() => {});
  }

  return (
    <div className="fc-mini-app" style={insetsStyle(context)}>
      <div className="fc-mini-scroll">
        <header className="fc-mini-top">
          <div className="fc-mini-brand">
            <span className="fc-mini-sun" aria-hidden="true" />
            <div>
              <h1>Qazaq</h1>
              <p>{shown?.displayName ? `Hi, ${shown.displayName}` : "Kazakhstan APIs"}</p>
            </div>
          </div>
          <button type="button" className="fc-mini-user" onClick={openProfile}>
            <Avatar user={shown} />
            <span>
              <strong>{shown?.username ? `@${shown.username}` : "Guest"}</strong>
              <span>{verified ? `FID ${verified.fid} · verified` : shown?.fid ? `FID ${shown.fid}` : "Not signed in"}</span>
            </span>
          </button>
        </header>
        {banner ? <p className="fc-mini-banner">{banner}</p> : null}
        <div className="fc-mini-actions" style={{ marginTop: 0, marginBottom: 12 }}>
          <button type="button" className="fc-mini-btn-ghost" onClick={verify} disabled={authBusy}>
            {verified ? "Verified" : shown ? "Verify" : "Sign in"}
          </button>
          {added ? null : (
            <button type="button" className="fc-mini-btn-ghost" onClick={addApp}>
              Add app
            </button>
          )}
        </div>
        {authNote ? <p className="fc-mini-status">{authNote}</p> : null}
        {children}
      </div>
    </div>
  );
}

function ResultList({ apis }) {
  if (!apis.length) return <p className="fc-mini-status">No APIs matched.</p>;
  return (
    <ul className="fc-mini-list">
      {apis.map((api) => (
        <li key={api.id}>
          <Link className="fc-mini-card" to={`/apis/${api.slug || api.id}`}>
            <h2>{api.title}</h2>
            <div className="fc-mini-meta">
              <span className="fc-mini-pill">{api.category || "API"}</span>
              <span className="fc-mini-pill">{api.provider || "Provider"}</span>
              <span className="fc-mini-pill">{authLabel(api.auth)}</span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function MiniHome() {
  const { sdk, context } = useFarcaster();
  const haptics = useHaptics(sdk, context?.features?.haptics);
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [category, setCategory] = useState("");
  const [categories, setCategories] = useState([]);
  const [apis, setApis] = useState([]);
  const [total, setTotal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancel = false;
    fetch("/api/categories")
      .then((res) => res.json())
      .then((body) => {
        if (!cancel) setCategories((body.categories || []).slice(0, 12));
      })
      .catch(() => {});
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    setError("");
    const params = { limit: 20 };
    if (submitted) params.q = submitted;
    if (category) params.category = category;
    fetchSearch(params)
      .then((body) => {
        if (cancel) return;
        setApis(body.apis || []);
        setTotal(body.total ?? null);
        setLoading(false);
      })
      .catch(() => {
        if (cancel) return;
        setError("The catalogue did not load.");
        setLoading(false);
        haptics.error();
      });
    return () => {
      cancel = true;
    };
  }, [submitted, category, haptics]);

  return (
    <>
      <form
        className="fc-mini-search"
        onSubmit={(event) => {
          event.preventDefault();
          haptics.impact();
          setSubmitted(query.trim());
        }}
      >
        <input
          type="search"
          value={query}
          placeholder="Search Kazakhstan APIs"
          aria-label="Search Kazakhstan APIs"
          enterKeyHint="search"
          onChange={(event) => setQuery(event.target.value)}
        />
        <button className="fc-mini-btn" type="submit">
          Search
        </button>
      </form>
      <div className="fc-mini-chips">
        <button
          type="button"
          className={`fc-mini-chip${category ? "" : " is-on"}`}
          onClick={() => {
            haptics.selection();
            setCategory("");
          }}
        >
          All
        </button>
        {categories.map((item) => (
          <button
            key={item.category}
            type="button"
            className={`fc-mini-chip${category === item.category ? " is-on" : ""}`}
            onClick={() => {
              haptics.selection();
              setCategory(item.category);
            }}
          >
            {item.category}
          </button>
        ))}
      </div>
      <p className="fc-mini-status">{loading ? "Loading the catalogue…" : `${total ?? apis.length} APIs`}</p>
      {error ? <p className="fc-mini-status">{error}</p> : <ResultList apis={apis} />}
    </>
  );
}

function MiniDetail() {
  const { id, apiId } = useParams();
  const apiKey = apiId || id;
  const { sdk, context } = useFarcaster();
  const haptics = useHaptics(sdk, context?.features?.haptics);
  const [api, setApi] = useState(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    let cancel = false;
    setApi(null);
    setError("");
    fetchApi(apiKey)
      .then((body) => {
        if (!cancel) setApi(body);
      })
      .catch(() => {
        if (!cancel) setError("That API is not in the catalogue.");
      });
    return () => {
      cancel = true;
    };
  }, [apiKey]);

  async function share() {
    if (!api) return;
    haptics.impact();
    const url = `${window.location.origin}/apis/${api.slug || api.id}`;
    try {
      await sdk.actions.composeCast({
        text: `${api.title} — from the Qazaq Stack catalogue.`,
        embeds: [url],
      });
      haptics.success();
    } catch (err) {
      const rejected = err?.name === "RejectedByUser" || /reject/i.test(err?.message || "");
      setNote(rejected ? "Share cancelled" : "Could not open the cast composer");
      haptics.error();
    }
  }

  async function openDocs() {
    const url = api?.docs || api?.sourceUrl;
    if (!url || !String(url).startsWith("https://")) return;
    haptics.selection();
    try {
      await sdk.actions.openUrl(url);
    } catch {
      setNote("Could not open that link");
    }
  }

  if (error) {
    return (
      <>
        <Link className="fc-mini-back" to="/">
          Back
        </Link>
        <p className="fc-mini-status">{error}</p>
      </>
    );
  }
  if (!api) return <p className="fc-mini-status">Loading…</p>;

  return (
    <>
      <Link className="fc-mini-back" to="/">
        Back
      </Link>
      <article className="fc-mini-detail">
        <h2>{api.title}</h2>
        <div className="fc-mini-meta">
          <span className="fc-mini-pill">{api.category}</span>
          <span className="fc-mini-pill">{api.provider}</span>
          <span className="fc-mini-pill">{authLabel(api.auth)}</span>
        </div>
        {api.note ? <p className="fc-mini-note">{api.note}</p> : null}
        {api.endpoint ? <p className="fc-mini-endpoint">{api.endpoint}</p> : null}
        <div className="fc-mini-actions">
          <button type="button" className="fc-mini-btn" onClick={share}>
            Share
          </button>
          {api.docs || api.sourceUrl ? (
            <button type="button" className="fc-mini-btn-ghost" onClick={openDocs}>
              Docs
            </button>
          ) : null}
        </div>
        {note ? <p className="fc-mini-status">{note}</p> : null}
      </article>
    </>
  );
}

function MiniBrowse() {
  const { categorySlug } = useParams();
  const [category, setCategory] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancel = false;
    fetchCategory(categorySlug)
      .then((body) => {
        if (!cancel) setCategory(body);
      })
      .catch(() => {
        if (!cancel) setError("That category is not in the catalogue.");
      });
    return () => {
      cancel = true;
    };
  }, [categorySlug]);

  return (
    <>
      <Link className="fc-mini-back" to="/">
        Back
      </Link>
      {error ? <p className="fc-mini-status">{error}</p> : null}
      {!category && !error ? <p className="fc-mini-status">Loading…</p> : null}
      {category ? (
        <>
          <h2 className="fc-mini-card" style={{ marginBottom: 10 }}>
            {category.name}
          </h2>
          <ul className="fc-mini-list">
            {(category.companies || []).map((company) => (
              <li key={company.slug}>
                <Link className="fc-mini-card" to={`/browse/${category.slug}/${company.slug}`}>
                  <h2>{company.name}</h2>
                  <div className="fc-mini-meta">
                    <span className="fc-mini-pill">{company.count} endpoints</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </>
  );
}

function MiniCompany() {
  const { categorySlug, companySlug } = useParams();
  const [hub, setHub] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancel = false;
    fetchCompanyHub(categorySlug, companySlug)
      .then((body) => {
        if (!cancel) setHub(body);
      })
      .catch(() => {
        if (!cancel) setError("That company is not in the catalogue.");
      });
    return () => {
      cancel = true;
    };
  }, [categorySlug, companySlug]);

  const endpoints = (hub?.groups || []).flatMap((group) => group.endpoints || []);

  return (
    <>
      <Link className="fc-mini-back" to={hub ? `/browse/${hub.category.slug}` : "/"}>
        Back
      </Link>
      {error ? <p className="fc-mini-status">{error}</p> : null}
      {!hub && !error ? <p className="fc-mini-status">Loading…</p> : null}
      {hub ? (
        <>
          <article className="fc-mini-detail" style={{ marginBottom: 12 }}>
            <h2>{hub.company.name}</h2>
            <p className="fc-mini-note">{hub.category.name}</p>
          </article>
          <ul className="fc-mini-list">
            {endpoints.map((endpoint) => (
              <li key={endpoint.id}>
                <Link className="fc-mini-card" to={`/apis/${endpoint.slug || endpoint.id}`}>
                  <h2>{endpoint.title}</h2>
                  <div className="fc-mini-meta">
                    <span className="fc-mini-pill">{authLabel(endpoint.auth)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </>
  );
}

function MiniElsewhere() {
  const { sdk } = useFarcaster();
  const navigate = useNavigate();
  const href = typeof window !== "undefined" ? window.location.href : "";

  return (
    <>
      <button type="button" className="fc-mini-back" onClick={() => navigate("/")}>
        Back to catalogue
      </button>
      <article className="fc-mini-detail">
        <h2>Open this page in the browser</h2>
        <p className="fc-mini-note">
          Keys, setup, and the long-form docs stay on the full Qazaq Stack site. The mini app keeps search, results, and sharing.
        </p>
        <div className="fc-mini-actions">
          <button
            type="button"
            className="fc-mini-btn"
            onClick={() => {
              if (href.startsWith("https://")) sdk.actions.openUrl(href).catch(() => {});
            }}
          >
            Open link
          </button>
        </div>
      </article>
    </>
  );
}

export default function MiniApp() {
  const { sdk } = useFarcaster();
  useReady(sdk);

  return (
    <Shell>
      <Routes>
        <Route path="/" element={<MiniHome />} />
        <Route path="/apis/:id" element={<MiniDetail />} />
        <Route path="/browse/:categorySlug" element={<MiniBrowse />} />
        <Route path="/browse/:categorySlug/:companySlug" element={<MiniCompany />} />
        <Route path="/browse/:categorySlug/:companySlug/:apiId" element={<MiniDetail />} />
        <Route path="*" element={<MiniElsewhere />} />
      </Routes>
    </Shell>
  );
}
