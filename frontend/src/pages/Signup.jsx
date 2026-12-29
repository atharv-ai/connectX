import { useState } from "react";
import API from "../services/api";

function Signup({ setPage }) {
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [message, setMessage] = useState("");

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleSignup(e) {
    e.preventDefault();
    setMessage("");

    try {
      await API.post("/auth/signup", form);
      setPage("login");
    } catch (error) {
      const msg =
        error.response?.data?.message ||
        (error.code === "ERR_NETWORK"
          ? "Cannot reach server. Is the backend running?"
          : "Signup failed. Please try again.");
      setMessage(msg);
    }
  }

  return (
    <main
      className="min-h-screen flex items-center justify-center p-6 bg-white text-black"
      aria-labelledby="auth-signup-title"
    >
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2.5 mb-8">
          <div className="w-9 h-9 rounded-lg bg-[#0044FF] text-white flex items-center justify-center font-black text-lg">
            X
          </div>
          <span className="text-xl font-bold tracking-tight">ConnectX</span>
        </div>

        <h1 id="auth-signup-title" className="text-3xl font-black tracking-tight mb-1.5">
          Create account
        </h1>
        <p className="text-sm font-medium text-neutral-600 mb-7">
          Fill in your details to get started.
        </p>

        <form className="space-y-4" onSubmit={handleSignup} noValidate>
          <div>
            <label htmlFor="signup-name" className="block text-sm font-semibold mb-1.5">
              Name
            </label>
            <input
              id="signup-name"
              type="text"
              name="name"
              className="w-full rounded-lg border border-neutral-300 bg-white text-black px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0044FF] focus:border-[#0044FF]"
              placeholder="Your name"
              autoComplete="name"
              value={form.name}
              onChange={handleChange}
            />
          </div>

          <div>
            <label htmlFor="signup-email" className="block text-sm font-semibold mb-1.5">
              Email
            </label>
            <input
              id="signup-email"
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
            <label htmlFor="signup-password" className="block text-sm font-semibold mb-1.5">
              Password
            </label>
            <input
              id="signup-password"
              type="password"
              name="password"
              className="w-full rounded-lg border border-neutral-300 bg-white text-black px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0044FF] focus:border-[#0044FF]"
              placeholder="Choose a password"
              autoComplete="new-password"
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
            Create account
          </button>
        </form>

        <p className="mt-7 text-sm font-medium text-center text-neutral-600">
          Already have an account?{" "}
          <button
            type="button"
            className="font-bold text-[#0044FF] hover:underline cursor-pointer"
            onClick={() => setPage("login")}
          >
            Sign in
          </button>
        </p>
      </div>
    </main>
  );
}

export default Signup;
