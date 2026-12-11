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
export type PaymentGatewayProvider = 'sandbox' | 'razorpay';
export type OrderPaymentGateway = PaymentGatewayProvider | 'cod';
export type PaymentMode = 'test' | 'live';
export type PaymentStatus = 'paid' | 'cod_pending';

export interface PaymentGatewayConfig {
  provider: PaymentGatewayProvider;
  onlineEnabled: boolean;
  codEnabled: boolean;
  upiEnabled: boolean;
  cardEnabled: boolean;
  netbankingEnabled: boolean;
  walletEnabled: boolean;
}

export interface PaymentVerificationResult {
  paymentStatus: PaymentStatus;
  paymentGateway: OrderPaymentGateway;
  paymentMode: PaymentMode;
  paymentTransactionId: string;
  paymentInstrument: string;
}

export interface ShippingDetails {
  fullName: string;
  phone: string;
  address: string;
  city: string;
  pinCode: string;
}

export type OrderStatus =
  | 'Confirmed — Preparing Shipment'
  | 'Packed & Dispatched'
  | 'Delivered';

export interface OrderShipment {
  shipmentId: string;
  warehouseId: string;
  warehouseName: string;
  warehouseCity: string;
  warehousePinCode: string;
  etaLabel: string;
  expectedDateLabel: string;
  status: OrderStatus;
  itemLineIds: string[];
  itemsSummary: string[];
}

export interface OrderRecord {
  orderId: string;
  userId?: string;
  customerEmail?: string;
  createdAt: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus?: PaymentStatus;
  paymentGateway?: OrderPaymentGateway;
  paymentMode?: PaymentMode;
  paymentTransactionId?: string;
  paymentInstrument?: string;
  items: CartItem[];
  shipments?: OrderShipment[];
  subtotal: number;
  discount: number;
  promoCode: string | null;
  shippingFee: number;
  total: number;
  shipping: ShippingDetails;
}
