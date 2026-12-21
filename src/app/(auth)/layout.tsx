import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import "./auth.css";

export default function AuthLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="lb-auth-page">
      <header className="lb-auth-header">
        <Link href="/" className="lb-auth-brand" aria-label="Lockbridge Capital, inicio">
          <Image
            src="/brand/logos/lockbridge-horizontal-bicolor-oscuro.svg"
            alt="Lockbridge Capital"
            width={91}
            height={40}
            priority
            className="lb-auth-header-logo"
          />
        </Link>
        <Link href="/" className="lb-auth-header-link">
          Volver al inicio
        </Link>
      </header>

      <main className="lb-auth-main">{children}</main>
    </div>
  );
}
