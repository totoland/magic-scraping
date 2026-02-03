import Link from 'next/link';

export default function Home() {
  return (
    <main style={{ padding: '2rem' }}>
      <h1>Website Knowledge Builder</h1>
      <p>Admin application for managing website scraping operations.</p>
      <nav style={{ marginTop: '1rem' }}>
        <Link href="/admin/sources">Go to Admin Dashboard →</Link>
      </nav>
    </main>
  );
}
