export default function PrivacyPolicy() {
  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "2rem 1.5rem", lineHeight: 1.6 }}>
      <h1>Privacy Policy</h1>
      <p>Last updated: December 15, 2026</p>

      <p>
        Tithe in Pi is a directory of churches that accept Pi. This page says what we store.
      </p>

      <h2>Pi sign-in</h2>
      <p>
        When you sign in with Pi, we receive your Pi username and user ID so the app can open.
        We do not ask for your phone number.
      </p>

      <h2>Church email and PIN</h2>
      <p>
        If you register a church, we store the contact email you enter and send the verification
        link only to that address. After you open the link, we email an onboarding PIN. We store
        that PIN as a hash, not the PIN itself, and it expires after 7 days. The public directory
        does not show the email or the PIN.
      </p>

      <h2>Payments</h2>
      <p>
        A gift to a church goes from your Pi wallet to that church&apos;s Pi wallet. This app never
        holds those funds.
      </p>
      <p>
        You can optionally send 1 Pi to support Tithe in Pi. That payment uses the memo
        &quot;Support Tithe in Pi&quot; and is separate from a gift to a church.
      </p>

      <h2>What the directory shows</h2>
      <p>
        A public listing shows the church name, location, description, leader, and Pi wallet
        address. A church website opens only after you choose to leave Pi Browser.
      </p>

      <h2>Sharing</h2>
      <p>
        We do not sell your information. Pi Network receives what it needs to sign you in and
        to complete a Pi payment. Email us if you want a listing removed.
      </p>

      <h2>Children</h2>
      <p>Tithe in Pi is not directed at children under 13.</p>

      <h2>Contact</h2>
      <p>Questions about this policy: hello.titheinpi@gmail.com.</p>
    </main>
  );
}
