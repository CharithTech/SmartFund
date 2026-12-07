import { Link } from "react-router-dom";
import { navigationByRole } from "../utils/navigation";

const principles = [
  {
    number: "01",
    title: "Company context",
    description:
      "A clear picture of a startup's direction, stage, and funding needs.",
  },
  {
    number: "02",
    title: "Investor intent",
    description:
      "Investment preferences organized around sector, stage, and focus.",
  },
  {
    number: "03",
    title: "Relevant discovery",
    description:
      "A thoughtful path from shared context to meaningful conversations.",
  },
];

const roleDescriptions = {
  admin: "A measured view of platform spaces and participation.",
  startup: "A place to shape a clear, considered company profile.",
  investor: "A workspace for investment focus and discovery.",
};

function FoundationOverview({ role, workspace }) {
  return (
    <>
      <section className="foundation-hero">
        <div className="foundation-intro">
          <p className="eyebrow">{workspace.overview.eyebrow} / STAGE 01</p>
          <h2>{workspace.overview.headline}</h2>
          <p className="foundation-lead">{workspace.overview.description}</p>
          <div className="preview-notice">
            <span aria-hidden="true" className="preview-notice-dot" />
            <span>
              Foundation preview <span aria-hidden="true">·</span> no account or
              platform data is connected
            </span>
          </div>
        </div>

        <aside aria-label="SmartFund working principles" className="context-panel">
          <div className="context-panel-heading">
            <span className="context-panel-kicker">A SHARED POINT OF VIEW</span>
            <span className="context-panel-mark">SF / 01</span>
          </div>
          <h3>Better introductions begin with better context.</h3>
          <div className="context-steps">
            {principles.map((principle) => (
              <div className="context-step" key={principle.number}>
                <span className="context-step-number">{principle.number}</span>
                <span className="context-step-name">{principle.title}</span>
                <span aria-hidden="true" className="context-step-line" />
              </div>
            ))}
          </div>
          <div className="context-panel-footer">
            <span>SMARTFUND</span>
            <span>PROFILE → RELEVANCE</span>
          </div>
        </aside>
      </section>

      <section aria-labelledby="principles-heading" className="principles-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">BUILT AROUND SHARED CONTEXT</p>
            <h3 id="principles-heading">Three perspectives. One clearer view.</h3>
          </div>
          <span className="section-heading-note">
            {workspace.label} preview
          </span>
        </div>
        <div className="principle-grid">
          {principles.map((principle) => (
            <article className="principle-card" key={principle.number}>
              <span className="principle-number">{principle.number}</span>
              <h4>{principle.title}</h4>
              <p>{principle.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="workspaces-heading" className="workspaces-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">ROLE-BASED WORKSPACES</p>
            <h3 id="workspaces-heading">Explore the platform perspectives</h3>
          </div>
          <span className="section-heading-note">Preview only</span>
        </div>
        <div className="role-card-grid">
          {Object.entries(navigationByRole).map(([roleKey, roleWorkspace]) => (
            <Link
              aria-current={roleKey === role ? "page" : undefined}
              className={`role-card${roleKey === role ? " role-card--current" : ""}`}
              key={roleKey}
              to={roleWorkspace.items[0].path}
            >
              <span className="role-card-topline">
                <span>{roleWorkspace.label.toUpperCase()}</span>
                <span aria-hidden="true" className="role-card-arrow">
                  ↗
                </span>
              </span>
              <p>{roleDescriptions[roleKey]}</p>
              <span className="role-card-link">
                Open {roleWorkspace.label.toLowerCase()} preview
              </span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}

function SectionPlaceholder({ role, workspace, item }) {
  return (
    <section className="section-placeholder">
      <p className="eyebrow">
        {workspace.label.toUpperCase()} / FOUNDATION PLACEHOLDER
      </p>
      <div className="placeholder-body">
        <span aria-hidden="true" className="placeholder-index">
          SF
        </span>
        <div>
          <h2>{item.label}</h2>
          <p>{item.description}</p>
          <p className="placeholder-detail">
            This route establishes the shared workspace structure. It contains
            no account actions or live platform data.
          </p>
          <Link className="text-link" to={navigationByRole[role].items[0].path}>
            Return to {workspace.label.toLowerCase()} overview
            <span aria-hidden="true"> →</span>
          </Link>
        </div>
      </div>
      <div className="placeholder-footer">
        <span>STAGE 01</span>
        <span>FUNCTIONALITY WILL BE ADDED IN LATER STAGES</span>
      </div>
    </section>
  );
}

export default function WorkspacePage({ role, item }) {
  const workspace = navigationByRole[role];

  return (
    <div className="page-view">
      {item.path === `/${role}` ? (
        <FoundationOverview role={role} workspace={workspace} />
      ) : (
        <SectionPlaceholder item={item} role={role} workspace={workspace} />
      )}
    </div>
  );
}
