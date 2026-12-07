import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { apiRequest } from "../../services/apiClient";

const roleLabels = {
  admin: "Admin",
  startup: "Startup",
  investor: "Investor",
};

function parseUser(user) {
  if (
    typeof user !== "object" ||
    user === null ||
    Array.isArray(user) ||
    !Number.isSafeInteger(user.id) ||
    typeof user.full_name !== "string" ||
    typeof user.email !== "string" ||
    !Object.hasOwn(roleLabels, user.role) ||
    typeof user.is_active !== "boolean"
  ) {
    throw new Error("The server returned an invalid user record.");
  }

  return user;
}

function parseUsers(payload) {
  if (!Array.isArray(payload)) {
    throw new Error("The server returned an invalid user list.");
  }

  return payload.map(parseUser);
}

function getErrorMessage(
  error,
  fallback = "Unable to load users. Please try again.",
) {
  return error instanceof Error && error.message
    ? error.message
    : fallback;
}

function LoadingUsers() {
  return (
    <div className="admin-users-feedback" role="status">
      <span aria-hidden="true" className="admin-users-loading-mark" />
      <p>Loading user accounts…</p>
    </div>
  );
}

function EmptyUsers({ filtered }) {
  return (
    <div className="admin-users-empty">
      <span aria-hidden="true" className="admin-users-empty-mark">
        SF
      </span>
      <h3>{filtered ? "No matching accounts" : "No users yet"}</h3>
      <p>
        {filtered
          ? "Try a different search or adjust the filters to see more accounts."
          : "Registered SmartFund accounts will appear here."}
      </p>
    </div>
  );
}

function UserTable({
  users,
  currentUserId,
  isActionProcessing,
  onRequestAction,
}) {
  return (
    <div className="admin-users-table-scroll">
      <table className="admin-users-table">
        <caption>Registered SmartFund user accounts</caption>
        <thead>
          <tr>
            <th scope="col">User ID</th>
            <th scope="col">Full name</th>
            <th scope="col">Email</th>
            <th scope="col">Role</th>
            <th scope="col">Account status</th>
            <th scope="col">Action</th>
          </tr>
        </thead>
        <tbody>
          {users.map((user) => (
            <tr key={user.id}>
              <td className="admin-users-id">#{user.id}</td>
              <td className="admin-users-name">{user.full_name}</td>
              <td className="admin-users-email">{user.email}</td>
              <td>
                <span
                  className={`admin-users-role admin-users-role--${user.role}`}
                >
                  {roleLabels[user.role]}
                </span>
              </td>
              <td>
                <span
                  className={`admin-users-status ${
                    user.is_active
                      ? "admin-users-status--active"
                      : "admin-users-status--inactive"
                  }`}
                >
                  <span aria-hidden="true" />
                  {user.is_active ? "Active" : "Inactive"}
                </span>
              </td>
              <td className="admin-users-action-cell">
                {user.role === "admin" && user.id === currentUserId ? (
                  <span className="admin-users-current-account">
                    Current account
                  </span>
                ) : (
                  <button
                    className={`admin-users-action admin-users-action--${
                      user.is_active ? "deactivate" : "activate"
                    }`}
                    disabled={isActionProcessing}
                    onClick={() =>
                      onRequestAction(
                        user,
                        user.is_active ? "deactivate" : "activate",
                      )
                    }
                    type="button"
                  >
                    {user.is_active ? "Deactivate" : "Activate"}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AdminUsers() {
  const { user: currentUser } = useAuth();
  const [requestAttempt, setRequestAttempt] = useState(0);
  const [usersState, setUsersState] = useState({ status: "loading" });
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [pendingAction, setPendingAction] = useState(null);
  const [isActionProcessing, setIsActionProcessing] = useState(false);
  const [actionNotice, setActionNotice] = useState(null);
  const actionInProgressRef = useRef(false);
  const confirmationDialogRef = useRef(null);

  useEffect(() => {
    const dialog = confirmationDialogRef.current;
    if (pendingAction && dialog && !dialog.open) {
      dialog.showModal();
    }
  }, [pendingAction]);

  useEffect(() => {
    let isCurrentRequest = true;

    async function loadUsers() {
      setUsersState({ status: "loading" });
      try {
        const response = await apiRequest("/api/admin/users", {
          authenticated: true,
        });
        const users = parseUsers(response);
        if (isCurrentRequest) {
          setUsersState({ status: "success", users });
        }
      } catch (error) {
        if (isCurrentRequest) {
          setUsersState({
            status: "error",
            message: getErrorMessage(error),
          });
        }
      }
    }

    loadUsers();
    return () => {
      isCurrentRequest = false;
    };
  }, [requestAttempt]);

  const filteredUsers = useMemo(() => {
    if (usersState.status !== "success") {
      return [];
    }

    const query = search.trim().toLocaleLowerCase();
    return usersState.users.filter((user) => {
      const matchesSearch =
        query.length === 0 ||
        user.full_name.toLocaleLowerCase().includes(query) ||
        user.email.toLocaleLowerCase().includes(query);
      const matchesRole = roleFilter === "all" || user.role === roleFilter;
      const matchesStatus =
        statusFilter === "all" ||
        user.is_active === (statusFilter === "active");

      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [usersState, search, roleFilter, statusFilter]);

  function handleRetry() {
    setUsersState({ status: "loading" });
    setRequestAttempt((attempt) => attempt + 1);
  }

  function handleRequestAction(targetUser, action) {
    if (action === "deactivate" && targetUser.id === currentUser?.id) {
      setActionNotice({
        type: "error",
        message: "You cannot deactivate your own administrator account.",
      });
      return;
    }

    setActionNotice(null);
    setPendingAction({ user: targetUser, action, error: "" });
  }

  async function handleConfirmAction() {
    if (!pendingAction || actionInProgressRef.current) {
      return;
    }

    const { user: targetUser, action } = pendingAction;
    if (action === "deactivate" && targetUser.id === currentUser?.id) {
      setPendingAction(null);
      setActionNotice({
        type: "error",
        message: "You cannot deactivate your own administrator account.",
      });
      return;
    }

    actionInProgressRef.current = true;
    setIsActionProcessing(true);
    setActionNotice(null);

    try {
      const shouldBeActive = action === "activate";
      const response = await apiRequest(
        `/api/admin/users/${targetUser.id}/${action}`,
        { method: "PATCH", authenticated: true },
      );
      const updatedUser = parseUser(response);

      if (
        updatedUser.id !== targetUser.id ||
        updatedUser.is_active !== shouldBeActive
      ) {
        throw new Error("The server returned an unexpected account update.");
      }

      setUsersState((currentState) =>
        currentState.status === "success"
          ? {
              ...currentState,
              users: currentState.users.map((user) =>
                user.id === updatedUser.id ? updatedUser : user,
              ),
            }
          : currentState,
      );
      setPendingAction(null);
      setActionNotice({
        type: "success",
        message: `${updatedUser.full_name}'s account is now ${
          shouldBeActive ? "active" : "inactive"
        }.`,
      });
    } catch (error) {
      setPendingAction((currentAction) =>
        currentAction
          ? {
              ...currentAction,
              error: getErrorMessage(
                error,
                "Unable to update this account. Please try again.",
              ),
            }
          : currentAction,
      );
    } finally {
      actionInProgressRef.current = false;
      setIsActionProcessing(false);
    }
  }

  function handleDialogCancel(event) {
    event.preventDefault();
    if (!isActionProcessing) {
      setPendingAction(null);
    }
  }

  return (
    <div className="page-view admin-users">
      <section
        aria-labelledby="admin-users-title"
        className="admin-dashboard-intro"
      >
        <div>
          <p className="eyebrow">PLATFORM ADMINISTRATION / ACCOUNTS</p>
          <h2 id="admin-users-title">User management</h2>
          <p>
            Review SmartFund accounts, roles, and current account status.
          </p>
        </div>
        <span className="admin-dashboard-mark">USER DIRECTORY</span>
      </section>

      <section
        aria-busy={usersState.status === "loading"}
        aria-labelledby="admin-users-list-title"
        className="admin-users-section"
      >
        <div className="section-heading">
          <div>
            <p className="eyebrow">REGISTERED ACCOUNTS</p>
            <h3 id="admin-users-list-title">SmartFund users</h3>
          </div>
          {usersState.status === "success" && (
            <span className="section-heading-note">
              Showing {filteredUsers.length} of {usersState.users.length}{" "}
              {usersState.users.length === 1 ? "account" : "accounts"}
            </span>
          )}
        </div>

        {usersState.status === "success" && (
          <>
            {actionNotice && (
              <p
                className={`admin-users-notice admin-users-notice--${actionNotice.type}`}
                role={actionNotice.type === "error" ? "alert" : "status"}
              >
                {actionNotice.message}
              </p>
            )}
            <div className="admin-users-controls">
              <label className="admin-users-search">
                <span>Search users</span>
                <input
                  autoComplete="off"
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search by name or email"
                  type="search"
                  value={search}
                />
              </label>
              <label className="admin-users-filter">
                <span>Role</span>
                <select
                  onChange={(event) => setRoleFilter(event.target.value)}
                  value={roleFilter}
                >
                  <option value="all">All roles</option>
                  <option value="admin">Admin</option>
                  <option value="startup">Startup</option>
                  <option value="investor">Investor</option>
                </select>
              </label>
              <label className="admin-users-filter">
                <span>Status</span>
                <select
                  onChange={(event) => setStatusFilter(event.target.value)}
                  value={statusFilter}
                >
                  <option value="all">All statuses</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </label>
            </div>

            {usersState.users.length === 0 ? (
              <EmptyUsers filtered={false} />
            ) : filteredUsers.length === 0 ? (
              <EmptyUsers filtered />
            ) : (
              <div className="admin-users-table-card">
                <UserTable
                  currentUserId={currentUser?.id}
                  isActionProcessing={isActionProcessing}
                  onRequestAction={handleRequestAction}
                  users={filteredUsers}
                />
              </div>
            )}
          </>
        )}

        {usersState.status === "loading" && <LoadingUsers />}
        {usersState.status === "error" && (
          <div className="admin-statistics-error" role="alert">
            <p>{usersState.message}</p>
            <button onClick={handleRetry} type="button">
              Retry
            </button>
          </div>
        )}
      </section>

      {pendingAction && (
        <dialog
          aria-describedby="admin-user-confirmation-description"
          aria-labelledby="admin-user-confirmation-title"
          className="admin-users-dialog"
          onCancel={handleDialogCancel}
          ref={confirmationDialogRef}
        >
          <div className="admin-users-dialog-content">
            <p className="eyebrow">ACCOUNT ACCESS</p>
            <h3 id="admin-user-confirmation-title">
              {pendingAction.action === "deactivate"
                ? "Deactivate this account?"
                : "Activate this account?"}
            </h3>
            <p id="admin-user-confirmation-description">
              {pendingAction.action === "deactivate"
                ? "This user will lose access to their SmartFund account."
                : "This user will regain access to their SmartFund account."}
            </p>
            <div className="admin-users-dialog-target">
              <strong>{pendingAction.user.full_name}</strong>
              <span>{pendingAction.user.email}</span>
            </div>
            {pendingAction.error && (
              <p className="admin-users-dialog-error" role="alert">
                {pendingAction.error}
              </p>
            )}
            <div className="admin-users-dialog-actions">
              <button
                className="admin-users-dialog-cancel"
                disabled={isActionProcessing}
                onClick={() => setPendingAction(null)}
                type="button"
              >
                Cancel
              </button>
              <button
                className={`admin-users-dialog-confirm admin-users-dialog-confirm--${pendingAction.action}`}
                disabled={isActionProcessing}
                onClick={handleConfirmAction}
                type="button"
              >
                {isActionProcessing
                  ? "Updating…"
                  : pendingAction.action === "deactivate"
                    ? "Confirm deactivation"
                    : "Confirm activation"}
              </button>
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
