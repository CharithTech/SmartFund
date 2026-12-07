import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { ApiError } from "../services/apiClient";
import {
  clearStoredAccessToken,
  getCurrentUser,
  getStoredAccessToken,
  signIn as authenticate,
} from "../services/authService";

const AuthContext = createContext(null);

function getErrorMessage(error) {
  return error instanceof Error && error.message
    ? error.message
    : "Unable to verify your SmartFund account. Please try again.";
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("checking");
  const [sessionNotice, setSessionNotice] = useState("");

  useEffect(() => {
    let isMounted = true;

    async function restoreSession() {
      try {
        const token = getStoredAccessToken();
        if (!token) {
          if (isMounted) {
            setStatus("unauthenticated");
          }
          return;
        }

        const currentUser = await getCurrentUser();
        if (isMounted) {
          setUser(currentUser);
          setStatus("authenticated");
        }
      } catch (error) {
        let notice = getErrorMessage(error);
        if (!(error instanceof ApiError && error.status === 0)) {
          try {
            clearStoredAccessToken();
          } catch (storageError) {
            notice = getErrorMessage(storageError);
          }
        }

        if (isMounted) {
          setUser(null);
          setStatus("unauthenticated");
          setSessionNotice(notice);
        }
      }
    }

    restoreSession();
    return () => {
      isMounted = false;
    };
  }, []);

  const signIn = useCallback(async (email, password) => {
    setStatus("authenticating");
    setSessionNotice("");
    try {
      const currentUser = await authenticate(email, password);
      setUser(currentUser);
      setStatus("authenticated");
      return currentUser;
    } catch (error) {
      setUser(null);
      setStatus("unauthenticated");
      setSessionNotice(getErrorMessage(error));
      throw error;
    }
  }, []);

  const signOut = useCallback(() => {
    let notice = "";
    try {
      clearStoredAccessToken();
    } catch (error) {
      notice = getErrorMessage(error);
    }

    setUser(null);
    setStatus("unauthenticated");
    setSessionNotice(notice);
  }, []);

  const value = useMemo(
    () => ({ user, status, sessionNotice, signIn, signOut }),
    [user, status, sessionNotice, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === null) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }
  return context;
}
