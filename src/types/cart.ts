export interface CartItem {
  lineId: string;
  productId: string;
  name: string;
  shortName: string;
  packId: string;
  packLabel: string;
  unitPrice: number;
  originalUnitPrice: number;
  quantity: number;
  image?: string;
  customVisual?: 'monthly-box';
  customMixSummary?: string;
}

export type PaymentMethod = 'upi-card' | 'cod';

export interface ShippingDetails {
  fullName: string;
  phone: string;
  address: string;
  city: string;
  pinCode: string;
}

export interface OrderRecord {
  orderId: string;
  createdAt: string;
  status: 'Confirmed — Preparing Shipment';
  paymentMethod: PaymentMethod;
  items: CartItem[];
  subtotal: number;
  discount: number;
  promoCode: string | null;
  shippingFee: number;
  total: number;
  shipping: ShippingDetails;
}
