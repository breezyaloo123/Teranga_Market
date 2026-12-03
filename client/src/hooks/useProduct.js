import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchProductByCustomId } from '../services/productService.js';

export default function useProduct(productId) {
  const numericProductId = useMemo(() => Number(productId), [productId]);
  const isValidProductId = Number.isInteger(numericProductId) && numericProductId > 0;
  const [product, setProduct] = useState(null);
  const [isLoading, setIsLoading] = useState(isValidProductId);
  const [error, setError] = useState(null);
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    if (!isValidProductId) {
      setProduct(null);
      setError(null);
      setIsLoading(false);
      return undefined;
    }

    const controller = new AbortController();

    setProduct(null);
    setIsLoading(true);
    setError(null);

    fetchProductByCustomId(numericProductId, { signal: controller.signal })
      .then((result) => setProduct(result))
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') {
          setError(requestError);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [isValidProductId, numericProductId, requestVersion]);

  const retry = useCallback(() => {
    setRequestVersion((currentVersion) => currentVersion + 1);
  }, []);

  return { product, isLoading, error, retry, isValidProductId };
}
