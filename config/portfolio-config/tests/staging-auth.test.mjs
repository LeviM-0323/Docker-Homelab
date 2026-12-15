import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import mysql from "mysql2/promise";
import test from "node:test";

const baseUrl = "http://127.0.0.1:3000";
const password = "staging-password";
const targetPassword = "target-password";

async function login(identifier, submittedPassword = password) {
  return fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ identifier, password: submittedPassword }),
  });
}

function cookieFrom(response) {
  const cookie = response.headers.get("set-cookie");
  assert.match(cookie ?? "", /^(?:__Host-)?levi_session=/);
  assert.match(cookie ?? "", /HttpOnly/i);
  assert.match(cookie ?? "", /SameSite=Lax/i);
  return cookie.split(";", 1)[0];
}

test("a user can sign in and reach the protected account page", async () => {
  const database = await mysql.createConnection(process.env.DATABASE_URL);
  const hash = await bcrypt.hash(password, 10);
  const targetHash = await bcrypt.hash(targetPassword, 10);

  try {
    await database.execute(
      `CREATE TABLE IF NOT EXISTS users (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(191) NOT NULL UNIQUE,
        email VARCHAR(320) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL
      )`,
    );
    await database.execute(
      `INSERT INTO users (id, username, email, password)
       VALUES (9001, 'staging-user', 'staging@example.test', ?)
       ON DUPLICATE KEY UPDATE password = VALUES(password)`,
      [targetHash],
    );
    await database.execute(
      `INSERT INTO users (id, username, email, password)
       VALUES (9002, 'admin', 'staging-admin@example.test', ?)
       ON DUPLICATE KEY UPDATE password = VALUES(password)`,
      [hash],
    );

    const response = await login("staging@example.test", targetPassword);
    assert.equal(response.status, 200);
    const cookie = cookieFrom(response);

    const account = await fetch(`${baseUrl}/api/account`, { headers: { cookie } });
    assert.equal(account.status, 200);
    assert.deepEqual(await account.json(), {
      id: 9001,
      username: "staging-user",
      email: "staging@example.test",
    });

    const page = await fetch(`${baseUrl}/account`, { headers: { cookie } });
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Welcome in/);

    const ordinaryAdminPage = await fetch(`${baseUrl}/admin`, {
      headers: { cookie },
      redirect: "manual",
    });
    assert.equal(ordinaryAdminPage.status, 307);
    assert.match(ordinaryAdminPage.headers.get("location") ?? "", /\/account$/);

    const adminLogin = await login("admin");
    const adminCookie = cookieFrom(adminLogin);
    const adminAccountPage = await fetch(`${baseUrl}/account`, { headers: { cookie: adminCookie } });
    assert.equal(adminAccountPage.status, 200);
    assert.match(await adminAccountPage.text(), /href="\/admin">Open admin page/);
    const adminPage = await fetch(`${baseUrl}/admin`, { headers: { cookie: adminCookie } });
    assert.equal(adminPage.status, 200);
    const adminHtml = await adminPage.text();
    assert.match(adminHtml, /The controls/);
    assert.match(adminHtml, /Account management|Accounts/);

    const ordinaryUpdate = await fetch(`${baseUrl}/api/admin/accounts/9002`, {
      method: "PUT",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ email: "changed@example.test" }),
    });
    assert.equal(ordinaryUpdate.status, 403);

    const update = await fetch(`${baseUrl}/api/admin/accounts/9001`, {
      method: "PUT",
      headers: { cookie: adminCookie, "content-type": "application/json" },
      body: JSON.stringify({ email: "changed@example.test" }),
    });
    assert.equal(update.status, 200);
    assert.deepEqual(await update.json(), {
      id: 9001,
      username: "staging-user",
      email: "changed@example.test",
    });

    const wrongPasswordDelete = await fetch(`${baseUrl}/api/admin/accounts/9001`, {
      method: "DELETE",
      headers: { cookie: adminCookie, "content-type": "application/json" },
      body: JSON.stringify({ password: "wrong-password" }),
    });
    assert.equal(wrongPasswordDelete.status, 401);

    const deleteAccount = await fetch(`${baseUrl}/api/admin/accounts/9001`, {
      method: "DELETE",
      headers: { cookie: adminCookie, "content-type": "application/json" },
      body: JSON.stringify({ password }),
    });
    assert.equal(deleteAccount.status, 204);
    const deletedLogin = await login("changed@example.test", targetPassword);
    assert.equal(deletedLogin.status, 401);

    const logout = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { cookie: adminCookie },
    });
    assert.equal(logout.status, 204);
    const afterLogout = await fetch(`${baseUrl}/api/account`, { headers: { cookie: adminCookie } });
    assert.equal(afterLogout.status, 401);
  } finally {
    await database.execute("DELETE FROM portfolio_sessions WHERE user_id IN (9001, 9002)");
    await database.execute("DELETE FROM users WHERE id IN (9001, 9002)");
    await database.end();
  }
});

test("bad credentials and guest access stay out", async () => {
  const badPassword = await login("staging-user", "not-the-password");
  const unknownUser = await login("nobody@example.test");
  assert.equal(badPassword.status, 401);
  assert.equal(unknownUser.status, 401);
  assert.deepEqual(await badPassword.json(), await unknownUser.json());

  const guest = await fetch(`${baseUrl}/api/account`);
  assert.equal(guest.status, 401);
  const protectedPage = await fetch(`${baseUrl}/account`, { redirect: "manual" });
  assert.equal(protectedPage.status, 307);
  assert.match(protectedPage.headers.get("location") ?? "", /\/login$/);
  const protectedAdminPage = await fetch(`${baseUrl}/admin`, { redirect: "manual" });
  assert.equal(protectedAdminPage.status, 307);
  assert.match(protectedAdminPage.headers.get("location") ?? "", /\/login$/);
});

test("registration requires a delivered, one-use email verification link", async () => {
  const database = await mysql.createConnection(process.env.DATABASE_URL);

  try {
    await database.execute(
      `CREATE TABLE IF NOT EXISTS users (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(191) NOT NULL UNIQUE,
        email VARCHAR(320) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL
      )`,
    );

    const registration = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        username: "verify-me",
        email: "verify-me@example.test",
        password: "verification-password",
      }),
    });
    assert.equal(registration.status, 201);

    const beforeVerification = await login("verify-me@example.test", "verification-password");
    assert.equal(beforeVerification.status, 403);

    const inbox = await fetch("http://portfolio-mailpit:8025/api/v1/messages");
    assert.equal(inbox.status, 200);
    const inboxBody = await inbox.json();
    const message = inboxBody.messages?.find((item) =>
      item.To?.some((recipient) => recipient.Address === "verify-me@example.test"),
    );
    assert.ok(message);

    const detail = await fetch(`http://portfolio-mailpit:8025/api/v1/message/${message.ID}`);
    assert.equal(detail.status, 200);
    const detailBody = await detail.json();
    const text = [
      detailBody.Text,
      ...(detailBody.TextBody ? [detailBody.TextBody] : []),
      ...(detailBody.HTML ? [detailBody.HTML] : []),
    ].filter(Boolean).join("\n");
    const link = text.match(/https?:\/\/[^ \r\n]+\/verify\?token=[A-Za-z0-9_-]+/)?.[0];
    assert.ok(link);
    const verificationToken = new URL(link).searchParams.get("token");
    assert.ok(verificationToken);

    const verification = await fetch(
      `${baseUrl}/api/auth/verify?token=${encodeURIComponent(verificationToken)}`,
    );
    assert.equal(verification.status, 200);

    const replay = await fetch(
      `${baseUrl}/api/auth/verify?token=${encodeURIComponent(verificationToken)}`,
    );
    assert.equal(replay.status, 400);

    const afterVerification = await login("verify-me@example.test", "verification-password");
    assert.equal(afterVerification.status, 200);

    const reserved = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        username: "admin",
        email: "new-admin@example.test",
        password: "registration-password",
      }),
    });
    assert.equal(reserved.status, 409);
  } finally {
    await database.execute(
      "DELETE FROM portfolio_sessions WHERE user_id IN (SELECT id FROM users WHERE username = 'verify-me')",
    );
    await database.execute(
      "DELETE FROM portfolio_email_verifications WHERE user_id IN (SELECT id FROM users WHERE username = 'verify-me')",
    );
    await database.execute("DELETE FROM users WHERE username = 'verify-me'");
    await database.end();
  }
});
