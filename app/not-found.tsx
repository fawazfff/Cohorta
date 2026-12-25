import Link from "next/link";
export default function NotFound() {
  return <main className="page-shell"><section className="form-page-intro"><span className="eyebrow">404</span><h1>That page is not here.</h1><p>The link may be old, or the group may be private.</p><p><Link href="/explore">Explore open groups</Link>{" · "}<Link href="/">Back to Cohorta</Link></p></section></main>;
}
