export default function Flash({ sp }: { sp: { msg?: string; err?: string } }) {
  if (sp.err) return <div className="msg bad" role="alert">{sp.err}</div>;
  if (sp.msg) return <div className="msg ok" role="status">{sp.msg}</div>;
  return null;
}
