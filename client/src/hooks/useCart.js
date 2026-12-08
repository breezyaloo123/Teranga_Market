import { useContext } from 'react';
import { CartContext } from '../contexts/CartContext.jsx';

export default function useCart() {
  const cart = useContext(CartContext);

  if (!cart) {
    throw new Error('useCart doit être utilisé à l’intérieur de CartProvider.');
  }

  return cart;
}
