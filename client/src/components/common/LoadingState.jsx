export default function LoadingState({ message = 'Chargement en cours…' }) {
  return (
    <section className="loading-state" role="status" aria-live="polite">
      <span className="loading-spinner" aria-hidden="true" />
      <p>{message}</p>
    </section>
  );
}
