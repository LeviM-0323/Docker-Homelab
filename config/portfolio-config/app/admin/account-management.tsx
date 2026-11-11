"use client";

import { useState } from "react";
import type { Account } from "../../lib/auth";

export function AccountManagement({ accounts }: { accounts: Account[] }) {
  const [message, setMessage] = useState("");

  async function update(event: React.FormEvent<HTMLFormElement>, id: number) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const response = await fetch(`/api/admin/accounts/${id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: form.get("email"),
      }),
    });
    setMessage(response.ok ? "Account updated." : "Account update failed.");
  }

  async function remove(id: number) {
    const password = window.prompt("Enter your admin password to delete this account.");
    if (!password) return;
    const response = await fetch(`/api/admin/accounts/${id}`, {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password }),
    });
    setMessage(response.ok ? "Account deleted. Refresh to see the change." : "Account deletion failed.");
  }

  return (
    <section className="account-management" aria-labelledby="account-management-title">
      <h2 id="account-management-title">Accounts</h2>
      {accounts.map((account) => (
        <form className="account-management-form" key={account.id} onSubmit={(event) => update(event, account.id)}>
          <p><strong>{account.username}</strong></p>
          <label>
            Email
            <input name="email" type="email" defaultValue={account.email} required />
          </label>
          <button className="button-link" type="submit">Save</button>
          <button className="quiet-link" type="button" onClick={() => remove(account.id)}>Delete</button>
        </form>
      ))}
      {message ? <p role="status">{message}</p> : null}
    </section>
  );
}
