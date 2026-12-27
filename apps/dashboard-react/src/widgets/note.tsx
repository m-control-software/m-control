export default function Note({ text }: { text: string }) {
  return <p className="note-widget">Note: {text}</p>;
}
