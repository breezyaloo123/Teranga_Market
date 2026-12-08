import { useCallback, useEffect, useRef, useState } from 'react';
import useAuth from './useAuth.js';

/**
 * Charge des données protégées depuis l'API et gère les trois états d'un écran :
 * chargement, erreur (avec « Réessayer ») et succès.
 *
 * - `loader({ token, signal })` est la fonction qui appelle l'API (voir services/adminService.js).
 * - `deps` : quand une de ces valeurs change (filtre, page…), la requête est relancée.
 * - La requête précédente est annulée (AbortController) pour qu'une réponse lente
 *   n'écrase jamais un résultat plus récent.
 * - Un 401 signifie que le jeton a expiré : on ferme la session, et RequireAuth
 *   renvoie automatiquement vers la page de connexion.
 */
export default function useApiData(loader, deps = []) {
  const { accessToken, logout } = useAuth();
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [requestVersion, setRequestVersion] = useState(0);

  // On garde la dernière version du loader sans en faire une dépendance de l'effet :
  // sinon une fonction recréée à chaque rendu relancerait la requête en boucle.
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError(null);

    loaderRef.current({ token: accessToken, signal: controller.signal })
      .then((result) => setData(result))
      .catch((requestError) => {
        if (requestError.name === 'AbortError') return;
        if (requestError.status === 401) {
          logout();
          return;
        }
        setData(null);
        setError(requestError);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken, logout, requestVersion, ...deps]);

  const retry = useCallback(() => setRequestVersion((version) => version + 1), []);

  return { data, isLoading, error, retry };
}
