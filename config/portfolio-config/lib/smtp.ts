import nodemailer from "nodemailer";

export function createSmtpTransport() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT ?? "587");
  if (!host) {
    throw new Error("SMTP_HOST is required to send email.");
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP_PORT must be a valid TCP port.");
  }

  const username = process.env.SMTP_USERNAME;
  const password = process.env.SMTP_PASSWORD;
  if (Boolean(username) !== Boolean(password)) {
    throw new Error("SMTP_USERNAME and SMTP_PASSWORD must be configured together.");
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: process.env.SMTP_SECURE === "true",
    ...(username && password ? { auth: { user: username, pass: password } } : {}),
  });
}

export function smtpFromAddress() {
  return process.env.SMTP_FROM ?? "noreply@levimclean.world";
}
