import { Activity, ExternalLink, RefreshCw } from 'lucide-react';
import { useEffect } from 'react';
import EmptyState from '../../components/common/EmptyState.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import PageIntro from '../../components/common/PageIntro.jsx';
import useApiData from '../../hooks/useApiData.js';
import { fetchPlatformHealth } from '../../services/adminService.js';
import { apiBaseUrl } from '../../services/apiClient.js';

const REFRESH_INTERVAL_MS = 15000;

const STATUS_LABELS = { up: 'Opérationnel', degraded: 'Dégradé', down: 'Hors service' };
const STATUS_TONES = { up: 'is-active', degraded: 'is-unknown', down: 'is-inactive' };
const REASON_LABELS = { timeout: 'délai dépassé', unreachable: 'injoignable' };

const tools = [
  { label: 'Grafana', description: 'Tableaux de bord des métriques', url: import.meta.env.VITE_GRAFANA_URL || 'http://localhost:3000' },
  { label: 'Prometheus', description: 'Cibles, requêtes et règles', url: import.meta.env.VITE_PROMETHEUS_URL || 'http://localhost:9090/targets' },
  { label: 'Documentation API', description: 'Contrat OpenAPI de la Gateway', url: `${apiBaseUrl}/docs` },
];

export default function AdminObservabilityPage() {
  const { data, isLoading, error, retry } = useApiData(fetchPlatformHealth);

  // Rafraîchissement automatique : l'état des services est relu toutes les 15 secondes.
  useEffect(() => {
    const timer = setInterval(retry, REFRESH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [retry]);

  const checkedAt = data?.checked_at
    ? new Date(data.checked_at).toLocaleTimeString('fr-FR')
    : null;

  return (
    <>
      <PageIntro
        eyebrow="Observabilité"
        title="Santé de la plateforme"
        description="État de chaque microservice, mesuré en direct par l’API Gateway (GET /v1/platform/health)."
      >
        <button className="button button-outline" type="button" onClick={retry} disabled={isLoading}>
          <RefreshCw size={18} aria-hidden="true" /> Actualiser
        </button>
      </PageIntro>

      {isLoading && !data ? (
        <LoadingState message="Interrogation des services…" />
      ) : error ? (
        <EmptyState
          className="error-state"
          title="API Gateway injoignable"
          description={`${error.message} Sans la Gateway, l’état des autres services ne peut pas être mesuré.`}
        >
          <button className="button button-primary" type="button" onClick={retry}>Réessayer</button>
        </EmptyState>
      ) : (
        <section className="dashboard-panel" aria-live="polite">
          <div className="health-head">
            <div><p className="eyebrow">Microservices</p><h2>{data.status === 'ok' ? 'Tous les services répondent' : 'Plateforme dégradée'}</h2></div>
            {checkedAt && <small>Dernière mesure : {checkedAt}</small>}
          </div>
          <ul className="health-list">
            {data.services.map((check) => (
              <li key={check.service}>
                <Activity size={18} aria-hidden="true" />
                <strong>{check.service}</strong>
                <span className={`admin-status-badge ${STATUS_TONES[check.status] || 'is-unknown'}`}>
                  {STATUS_LABELS[check.status] || check.status}
                </span>
                <small>
                  {check.status === 'down'
                    ? REASON_LABELS[check.reason] || 'erreur'
                    : `${check.latency_ms} ms`}
                </small>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="dashboard-panel">
        <div><p className="eyebrow">Outils</p><h2>Métriques détaillées</h2></div>
        <ul className="tool-links">
          {tools.map((tool) => (
            <li key={tool.label}>
              <a href={tool.url} target="_blank" rel="noreferrer">
                <strong>{tool.label}</strong>
                <span>{tool.description}</span>
                <ExternalLink size={16} aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
        <p className="admin-field-muted">
          Le lag Kafka et les règles d’alerte Prometheus seront ajoutés à l’étape suivante ; ils ne sont pas affichés tant qu’ils ne sont pas mesurés.
        </p>
      </section>
    </>
  );
}
