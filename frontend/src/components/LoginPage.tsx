import React, { useState } from "react";
import { AlertCircle, Eye, EyeOff, Lock, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export const LoginPage: React.FC = () => {
  const { setupRequired, canBootstrap, authNotice, clearAuthNotice, login, setupOwner } = useAuth();

  const [identifier, setIdentifier] = useState("");
  const [username, setUsername] = useState("Aman");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isBootstrapMode = setupRequired && canBootstrap;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    clearAuthNotice();

    if (!identifier.trim() || !password) {
      setErrorMsg("Enter your email or username and password.");
      return;
    }

    if (isBootstrapMode) {
      if (password.length < 8) {
        setErrorMsg("Password must be at least 8 characters long.");
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg("Passwords do not match.");
        return;
      }
    }

    setSubmitting(true);
    try {
      if (isBootstrapMode) {
        await setupOwner(identifier.trim(), username.trim() || "Aman", password);
      } else {
        await login(identifier.trim(), password);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-app)] px-4 py-10 text-[var(--text-primary)]">
      <div className="w-full max-w-sm space-y-6">
        {/* Branding */}
        <div className="text-center space-y-2.5">
          <img
            src="/logo.png"
            alt="Tracker Logo"
            className="mx-auto h-14 w-auto rounded-xl bg-white/95 p-1.5 object-contain shadow-sm"
          />
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
              Tracker
            </h1>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Personal Study Tracker · Private Access
            </p>
          </div>
        </div>

        {/* Auth Card */}
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
              <Lock className="h-3.5 w-3.5 text-indigo-500" />
              {isBootstrapMode ? "One-Time Owner Setup" : "Owner Sign In"}
            </div>
            <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
              <ShieldCheck className="h-3 w-3 text-emerald-500" />
              Single Owner
            </span>
          </div>

          {authNotice && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-500">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{authNotice}</span>
            </div>
          )}

          {setupRequired && !canBootstrap && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-500 space-y-1">
              <div className="font-semibold">Owner credentials not configured</div>
              <p className="text-[11px] opacity-90">
                Set <code>OWNER_EMAIL</code> and <code>OWNER_PASSWORD_HASH</code> in your backend environment or run <code>python -m app.setup_owner</code>.
              </p>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-500">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {isBootstrapMode && (
            <div className="rounded-lg border border-indigo-500/20 bg-indigo-500/5 px-3 py-2 text-[11px] text-[var(--text-secondary)]">
              Claim the sole owner account for this Tracker instance. Public registration stays permanently disabled afterward.
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="tracker-identifier"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              {isBootstrapMode ? "Owner Email" : "Username or Email"}
            </label>
            <input
              id="tracker-identifier"
              type={isBootstrapMode ? "email" : "text"}
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder={isBootstrapMode ? "you@example.com" : "Email or username"}
              disabled={submitting}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {isBootstrapMode && (
            <div className="space-y-1.5">
              <label
                htmlFor="tracker-username"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Display Name / Username
              </label>
              <input
                id="tracker-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={submitting}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="tracker-password"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="tracker-password"
                type={showPassword ? "text" : "password"}
                autoComplete={isBootstrapMode ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                disabled={submitting}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] py-2 pl-3 pr-9 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {isBootstrapMode && (
            <div className="space-y-1.5">
              <label
                htmlFor="tracker-confirm-password"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Confirm Password
              </label>
              <input
                id="tracker-confirm-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                disabled={submitting}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || (setupRequired && !canBootstrap)}
            className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50"
          >
            {submitting
              ? isBootstrapMode
                ? "Creating Owner Account..."
                : "Signing In..."
              : isBootstrapMode
                ? "Claim Private Account & Sign In"
                : "Sign In"}
          </button>
        </form>

        <p className="text-center text-[11px] text-[var(--text-muted)]">
          Private single-user workspace · Public registration is disabled
        </p>
      </div>
    </div>
  );
};
