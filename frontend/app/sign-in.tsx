import { type FormEventHandler, useState } from "react";
import { Icon } from "./icons";
import styles from "./sign-in.module.css";

const capabilities = [
  { icon: "tag", text: "Generate USPS test labels." },
  { icon: "lock", text: "Secure, private label history." },
  { icon: "printer", text: "Preview and print on demand." },
] as const;

export function SignIn({
  busy,
  error,
  onSubmit,
}: {
  busy: boolean;
  error: string;
  onSubmit: FormEventHandler<HTMLFormElement>;
}) {
  const [passwordVisible, setPasswordVisible] = useState(false);

  return (
    <main className={styles.layout}>
      <section className={styles.overview} aria-label="Project overview">
        <div className={styles.registrationMarks} aria-hidden="true" />
        <div className={styles.brand}>
          <span className={styles.brandIcon}><Icon name="package" /></span>
          USPS Label Desk
        </div>
        <div className={styles.presentation}>
          <p className={styles.eyebrow}>Turno · Engineering Take-Home</p>
          <h1>Shipping labels, simplified.</h1>
          <p>A full-stack prototype for generating, managing, and printing USPS shipping labels.</p>
          <ul className={styles.capabilities}>
            {capabilities.map(({ icon, text }) => (
              <li key={icon}><span><Icon name={icon} /></span>{text}</li>
            ))}
          </ul>
        </div>
        <p className={styles.credit}>Built with Laravel, Next.js and EasyPost.</p>
      </section>

      <section className={styles.authentication} aria-labelledby="sign-in-heading">
        <div className={styles.content}>
          <header>
            <span className={styles.badge}>Test mode</span>
            <h2 id="sign-in-heading">Welcome back</h2>
            <p>Sign in to explore the shipping workspace.</p>
          </header>
          {error && <p className={`error ${styles.error}`} role="alert"><Icon name="alert" />{error}</p>}
          <form className={styles.form} onSubmit={onSubmit} aria-busy={busy}>
            <label>
              Email address
              <input name="email" type="email" autoComplete="username" placeholder="you@company.com" required />
            </label>
            <div className={styles.passwordField}>
              <label htmlFor="sign-in-password">Password</label>
              <div className={styles.passwordInput}>
                <input
                  id="sign-in-password"
                  name="password"
                  type={passwordVisible ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  required
                />
                <button
                  className={styles.passwordToggle}
                  type="button"
                  aria-label={passwordVisible ? "Hide password" : "Show password"}
                  aria-controls="sign-in-password"
                  onClick={() => setPasswordVisible((visible) => !visible)}
                >
                  <Icon name={passwordVisible ? "eyeOff" : "eye"} />
                </button>
              </div>
            </div>
            <button className={`primary ${styles.submit}`} type="submit" disabled={busy}>
              {busy && <span className={styles.spinner} aria-hidden="true" />}
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>
          <p className={styles.notice}>This prototype uses EasyPost test mode. No real postage is purchased.</p>
        </div>
      </section>
    </main>
  );
}
