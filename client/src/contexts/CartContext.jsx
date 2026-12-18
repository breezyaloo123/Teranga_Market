import { createContext, useCallback, useEffect, useMemo, useState } from 'react';

const CART_STORAGE_KEY = 'teranga-market-cart';
const MAX_QUANTITY = 99;

export const CartContext = createContext(null);

function normalizeQuantity(quantity) {
  const parsedQuantity = Number(quantity);

  if (!Number.isInteger(parsedQuantity)) return 1;
  return Math.min(Math.max(parsedQuantity, 1), MAX_QUANTITY);
}

function readStoredCart() {
  try {
    const storedCart = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!storedCart) return [];

    const parsedCart = JSON.parse(storedCart);
    if (!Array.isArray(parsedCart)) return [];

    return parsedCart
      .filter((item) => item && Number.isInteger(item.product_id) && item.product_id > 0)
      .map((item) => ({ ...item, quantity: normalizeQuantity(item.quantity) }));
  } catch {
    return [];
  }
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(readStoredCart);
  const [promoCode, setPromoCode] = useState('');

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Le panier reste utilisable en mémoire si le navigateur bloque localStorage.
    }
  }, [items]);

  const addProduct = useCallback((product, quantity = 1) => {
    if (!product || !Number.isInteger(product.product_id)) return;
    if (product.in_stock === false || product.stock_available === 0) return;

    const quantityToAdd = normalizeQuantity(quantity);

    setItems((currentItems) => {
      const existingItem = currentItems.find((item) => item.product_id === product.product_id);

      if (existingItem) {
        return currentItems.map((item) => (
          item.product_id === product.product_id
            ? { ...item, quantity: normalizeQuantity(item.quantity + quantityToAdd) }
            : item
        ));
      }

      return [
        ...currentItems,
        {
          product_id: product.product_id,
          name: product.name,
          category: product.category,
          price_cents: product.price_cents,
          image_url: product.image_url || '',
          quantity: quantityToAdd,
        },
      ];
    });
  }, []);

  const updateQuantity = useCallback((productId, quantity) => {
    const nextQuantity = Number(quantity);

    if (nextQuantity <= 0) {
      setItems((currentItems) => currentItems.filter((item) => item.product_id !== productId));
      return;
    }

    setItems((currentItems) => currentItems.map((item) => (
      item.product_id === productId
        ? { ...item, quantity: normalizeQuantity(nextQuantity) }
        : item
    )));
  }, []);

  const removeProduct = useCallback((productId) => {
    setItems((currentItems) => currentItems.filter((item) => item.product_id !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
    setPromoCode('');
  }, []);

  const value = useMemo(() => ({
    items,
    promoCode,
    setPromoCode,
    itemCount: items.reduce((total, item) => total + item.quantity, 0),
    subtotalCents: items.reduce((total, item) => total + (item.price_cents * item.quantity), 0),
    addProduct,
    updateQuantity,
    removeProduct,
    clearCart,
  }), [addProduct, clearCart, items, promoCode, removeProduct, updateQuantity]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
