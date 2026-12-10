import { createSmtpTransport, smtpFromAddress } from "./smtp";

export async function sendContactEmail(details: {
  name: string;
  email: string;
  message: string;
}) {
  await createSmtpTransport().sendMail({
    from: `Levi McLean's World <${smtpFromAddress()}>`,
    to: process.env.CONTACT_EMAIL ?? "levi@levimclean.world",
    replyTo: details.email,
    subject: "Website contact form",
    text:
      `From: ${details.name}\n` +
      `Email: ${details.email}\n\n` +
      details.message,
  });
}
