export default function Caption({ text = 'this is ur flower of the day', note = null, delay = null }) {
  const style = delay == null ? undefined : { '--caption-delay': `${delay}s` };
  return (
    <p className="caption" style={style}>
      <span className="caption-dots" aria-hidden="true" />
      <span className="caption-text">{text}</span>
      {note && <span className="caption-note">{note}</span>}
    </p>
  );
}
