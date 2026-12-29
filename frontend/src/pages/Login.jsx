import { useState } from "react";
import API from "../services/api";

function Login({ setPage }) {
  const [form, setForm] = useState({ email: "", password: "" });
  const [message, setMessage] = useState("");

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleLogin(e) {
    e.preventDefault();
    setMessage("");

    try {
      const res = await API.post("/auth/signin", form);
      const { token, user } = res.data ?? {};

      if (!token || !user || typeof user !== "object" || !user._id) {
        setMessage("Invalid response from server. Please try again.");
        return;
      }

      localStorage.setItem("token", token);
      localStorage.setItem("user", JSON.stringify(user));
      setPage("chat");
    } catch (error) {
      const msg =
        error.response?.data?.message ||
        (error.code === "ERR_NETWORK"
          ? "Cannot reach server. Is the backend running?"
          : "Login failed. Please check your details.");
      setMessage(msg);
    }
  }

  return (
    <main
      className="min-h-screen flex items-center justify-center p-6 bg-white text-black"
      aria-labelledby="auth-login-title"
    >
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2.5 mb-8">
          <div className="w-9 h-9 rounded-lg bg-[#0044FF] text-white flex items-center justify-center font-black text-lg">
            X
          </div>
          <span className="text-xl font-bold tracking-tight">ConnectX</span>
        </div>

        <h1 id="auth-login-title" className="text-3xl font-black tracking-tight mb-1.5">
          Sign in
        </h1>
        <p className="text-sm font-medium text-neutral-600 mb-7">
          Welcome back. Enter your email and password.
        </p>

        <form className="space-y-4" onSubmit={handleLogin} noValidate>
          <div>
            <label htmlFor="login-email" className="block text-sm font-semibold mb-1.5">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              name="email"
              className="w-full rounded-lg border border-neutral-300 bg-white text-black px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0044FF] focus:border-[#0044FF]"
              placeholder="you@example.com"
              autoComplete="email"
              value={form.email}
              onChange={handleChange}
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-sm font-semibold mb-1.5">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              name="password"
              className="w-full rounded-lg border border-neutral-300 bg-white text-black px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0044FF] focus:border-[#0044FF]"
              placeholder="Enter your password"
              autoComplete="current-password"
              value={form.password}
              onChange={handleChange}
            />
          </div>

          {message ? (
            <p
              className="rounded-lg bg-[#E11D48] text-white px-4 py-2.5 text-sm font-semibold"
              role="alert"
            >
              {message}
            </p>
          ) : null}

          <button
            type="submit"
            className="w-full rounded-lg bg-[#0044FF] text-white py-2.5 text-sm font-bold hover:bg-black transition-colors cursor-pointer"
          >
            Sign in
          </button>
        </form>

        <p className="mt-7 text-sm font-medium text-center text-neutral-600">
          Don&apos;t have an account?{" "}
          <button
            type="button"
            className="font-bold text-[#0044FF] hover:underline cursor-pointer"
            onClick={() => setPage("signup")}
          >
            Create account
          </button>
        </p>
      </div>
    </main>
  );
}

export default Login;
