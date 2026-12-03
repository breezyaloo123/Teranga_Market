import { useCallback, useEffect, useState } from 'react';
import { fetchProducts } from '../services/productService.js';

export default function useProducts({ status = 'active' } = {}) {
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    setIsLoading(true);
    setError(null);

    fetchProducts({ status, signal: controller.signal })
      .then((result) => setProducts(result))
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') {
          setProducts([]);
          setError(requestError);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [requestVersion, status]);

  const retry = useCallback(() => {
    setRequestVersion((currentVersion) => currentVersion + 1);
  }, []);

  return { products, isLoading, error, retry };
}
