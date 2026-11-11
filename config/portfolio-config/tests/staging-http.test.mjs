import assert from "node:assert/strict";
import test from "node:test";

const baseUrl = "http://127.0.0.1:3000";

test("staged app reports readiness over HTTP", async () => {
  const response = await fetch(`${baseUrl}/api/health`);

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /application\/json/);
  assert.deepEqual(await response.json(), { status: "ok" });
});

test("staged homepage preserves Levi's identity in a usable portfolio", async () => {
  const response = await fetch(`${baseUrl}/`);

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /text\/html/);

  const html = await response.text();
  assert.match(html, /<html lang="en">/);
  assert.match(
    html,
    /<title>Levi McLean(?:'|&apos;|&#x27;)s World — Projects &amp; Experiments<\/title>/,
  );
  assert.match(
    html,
    /<meta name="description" content="Levi McLean(?:'|&apos;|&#x27;)s little corner of the internet: projects, tinkering, and notes\."\s*\/?>/,
  );
  assert.match(html, /<main(?:\s|>)/);
  assert.match(
    html,
    /<h1[^>]*>Curious by nature\. Building things to find out\.<\/h1>/,
  );
  assert.match(html, /<img[^>]+alt="McLean V1 logo"/);
  assert.match(html, /<nav[^>]+aria-label="Main navigation"/);
  assert.match(html, /href="#about"/);
  assert.match(html, /href="#toolbox"/);
  assert.match(html, /href="#workbench"/);
  assert.match(html, /id="about"/);
  assert.match(html, /id="toolbox"/);
  assert.match(html, /id="workbench"/);
  assert.match(html, /Fanshawe/);
  assert.match(html, /Python/);
  assert.match(html, /Docker/);
  assert.match(html, /href="mailto:levi@levimclean\.tech"/);
  assert.match(html, /href="https:\/\/github\.com\/LeviM-0323"/);
  assert.match(html, /href="\/contact"/);
  assert.match(html, /href="\/resume"/);
  assert.match(html, /href="\/login"/);
});

test("the public resume download is served over HTTP", async () => {
  const response = await fetch(
    `${baseUrl}/resume/Levi_McLean_Resume.pdf`,
    { method: "HEAD" },
  );

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /application\/pdf/);
});

test("the established contact page is available over HTTP", async () => {
  const response = await fetch(`${baseUrl}/contact`);

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /text\/html/);

  const html = await response.text();
  assert.match(html, /<title>Contact Levi McLean<\/title>/);
  assert.match(html, /<h1[^>]*>Contact Information<\/h1>/);
  assert.match(html, /<nav[^>]+aria-label="Page navigation"/);
  assert.match(html, /href="tel:\+15195351398"/);
  assert.match(html, /href="mailto:levi@levimclean\.world"/);
  assert.match(html, /href="https:\/\/github\.com\/LeviM-0323"/);
});

test("the established resume page is available over HTTP", async () => {
  const response = await fetch(`${baseUrl}/resume`);

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /text\/html/);

  const html = await response.text();
  assert.match(html, /<title>Resume — Levi McLean<\/title>/);
  assert.match(html, /<h1[^>]*>Resume<\/h1>/);
  assert.match(html, /Software Developer \/ Internet Applications Developer/);
  assert.match(html, /Why hire me\?/);
  assert.match(html, /References available upon request\./);
  assert.match(html, /href="\/resume\/Levi_McLean_Resume\.pdf"/);
  assert.match(html, /href="\/contact"/);
});
