/** A park's safety warning. Most warnings that say "do not go" open with those words themselves, so they are not said twice. */
export default function AlertNote({ alert, stop }: { alert: string; stop?: boolean }) {
  const own = stop ? /^Do not [^.]*\./.exec(alert)?.[0] : undefined;
  return <p className="alert"><strong>{own ?? (stop ? "Do not go for now." : "Check before you go.")}</strong> {own ? alert.slice(own.length).trim() : alert}</p>;
}
