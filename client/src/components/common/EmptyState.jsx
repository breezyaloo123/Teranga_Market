export default function EmptyState({ title, description, children }) {
  return (
    <section className="empty-state">
      <div className="empty-state-icon" aria-hidden="true">TM</div>
      <h2>{title}</h2>
      <p>{description}</p>
      {children}
    </section>
  );
}
