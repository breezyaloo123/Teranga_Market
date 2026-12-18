export default function EmptyState({ title, description, children, className = '' }) {
  return (
    <section className={'empty-state ' + className}>
      <div className="empty-state-icon" aria-hidden="true">TM</div>
      <h2>{title}</h2>
      <p>{description}</p>
      {children}
    </section>
  );
}
