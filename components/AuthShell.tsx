export default function AuthShell({ title, sub, err, children }: { title: string; sub?: string; err?: string; children: React.ReactNode }) {
  return (
    <div className="auth">
      <div className="authbox">
        <h1>{title}</h1>
        {sub && <p className="sub" style={{ marginBottom: 16 }}>{sub}</p>}
        {err && <div className="msg bad">{err}</div>}
        {children}
      </div>
    </div>
  );
}
