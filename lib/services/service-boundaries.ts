export type ServiceBoundaryStatus = 'planned' | 'existing' | 'active';

export type ServiceBoundaryName =
  | 'identity'
  | 'catalog'
  | 'cart'
  | 'orders'
  | 'payments'
  | 'refunds'
  | 'support'
  | 'notifications'
  | 'admin'
  | 'shared';

export interface ServiceBoundaryDefinition {
  readonly name: ServiceBoundaryName;
  readonly displayName: string;
  readonly status: ServiceBoundaryStatus;
  readonly owns: readonly string[];
  readonly mustNotOwn: readonly string[];
  readonly currentNotes: string;
}

export const SERVICE_BOUNDARIES: readonly ServiceBoundaryDefinition[] = [
  {
    name: 'identity',
    displayName: 'Identity/Auth Service',
    status: 'active',
    owns: [
      'profiles',
      'password-change flows',
      'user authorization lookups',
      'admin profile authorization lookups',
      'profile API behavior',
      'admin user profile management',
      'signup profile persistence',
      'password reset link preparation',
    ],
    mustNotOwn: [
      'orders',
      'refunds',
      'cart state',
      'product data',
      'email template rendering',
      'route-level HTTP validation and responses',
    ],
    currentNotes:
      'Phase 9 introduced lib/services/identity/identity.service.ts as the active server-only Identity/Profile Service boundary. Profile lookup/update, signup profile upsert, admin user profile listing/status/delete mutations, password-change request persistence, password-change confirmation execution, and password reset link preparation now delegate to this boundary while UI state, email sending, and HTTP response formatting remain in routes/components.',
  },
  {
    name: 'catalog',
    displayName: 'Catalog Service',
    status: 'active',
    owns: [
      'products',
      'product_images',
      'categories',
      'reviews',
      'product image storage coordination',
    ],
    mustNotOwn: ['cart state', 'order records', 'payment processing', 'refund decisions'],
    currentNotes:
      'Phase 3 introduced lib/services/catalog/catalog.service.ts for storefront catalog read paths. The broader Catalog Service phase now extends the active boundary to admin product/category reads, product image mutations, admin product create/upload routes, and review listing/submission/mutation behavior while preserving existing Supabase query semantics and UI output.',
  },
  {
    name: 'cart',
    displayName: 'Cart Service',
    status: 'active',
    owns: [
      'cart',
      'cart_items',
      'add-to-cart behavior',
      'quantity updates',
      'remove and clear cart behavior',
    ],
    mustNotOwn: ['product ownership', 'order creation', 'payment processing'],
    currentNotes:
      'Phase 5 introduced lib/services/cart/cart.service.ts as the active browser-safe cart persistence boundary. CartContext still owns UI state and the public useCart hook, while cart lookup/creation, item loading, add, remove, quantity update, and clear persistence now route through Cart Service. Stripe webhook cart reads/clears remain a documented server-side checkout/order follow-up target.',
  },
  {
    name: 'orders',
    displayName: 'Order Service',
    status: 'active',
    owns: [
      'orders',
      'order_items',
      'order creation use cases',
      'order status transitions',
      'order history and detail access rules',
    ],
    mustNotOwn: ['Stripe-specific logic', 'refund processing', 'product image ownership'],
    currentNotes:
      'Phase 6 introduced lib/services/orders/order.service.ts as the active server-side order boundary. Customer order list/detail/session lookups, direct order creation persistence, cancellation-route order lookup/status updates, admin order list/status updates, selected admin cancellation order-row mutations, and webhook checkout-created order/order-item persistence now route through Order Service while Stripe, refund, store-credit, cart, stock, and email orchestration remains in existing routes/services for later phases.',
  },
  {
    name: 'payments',
    displayName: 'Payment Service',
    status: 'active',
    owns: [
      'Stripe checkout session coordination',
      'Stripe session verification',
      'checkout payment status normalization',
      'Stripe checkout-completion settlement helpers',
    ],
    mustNotOwn: [
      'webhook raw-body signature verification',
      'direct order creation as a permanent owner',
      'refund processing and refund decisions',
      'email template ownership',
    ],
    currentNotes:
      'Phase 7 introduced lib/services/payments/payment.service.ts as the active server-only Payment Service boundary. Stripe checkout-session creation and payment-session verification now route through Payment Service, and Stripe checkout-completion cart lookup, stock update, store-credit deduction, and cart clearing are delegated to narrow settlement helpers while webhook signature verification, order persistence, notifications, and refund orchestration remain outside this boundary.',
  },
  {
    name: 'refunds',
    displayName: 'Refund/Credit Service',
    status: 'active',
    owns: [
      'refunds',
      'refund_requests',
      'store_credits',
      'store_credit_transactions',
      'Stripe refund execution from known payment intents',
      'refund image upload coordination',
    ],
    mustNotOwn: [
      'original order ownership',
      'product ownership',
      'Stripe webhook ownership',
      'route authentication and admin authorization',
      'email template ownership',
    ],
    currentNotes:
      'Phase 8 introduced lib/services/refunds/refund.service.ts as the active server-only Refund/Credit Service boundary. Store-credit balance lookup, store-credit restoration/addition, Stripe refund execution, immediate cancellation refund side effects, and mixed-payment refund-choice processing now delegate to this boundary while auth, order ownership, HTTP response formatting, and notification rendering remain in routes or their existing boundaries.',
  },
  {
    name: 'support',
    displayName: 'Support/Chat Service',
    status: 'active',
    owns: [
      'chat conversations',
      'chat messages',
      'chat ratings',
      'chat suggestions',
      'automated chat response matching',
      'support tickets',
      'contact submissions',
      'chat image upload persistence',
      'admin chat and support-ticket reads/mutations',
    ],
    mustNotOwn: [
      'product ownership',
      'order ownership',
      'payment processing',
      'email template rendering',
      'route-level HTTP validation and responses',
    ],
    currentNotes:
      'Phase 10 introduced lib/services/support/support.service.ts as the active server-only Support/Chat Service boundary. Customer chat, conversation history/title/delete flows, ratings, automated response lookup, suggested prompts, support-ticket creation and administration, chat image upload persistence, admin chat inspection, and contact-submission persistence now delegate to this boundary while chatbot response generation, email sending, and HTTP response formatting remain in existing route/application layers.',
  },
  {
    name: 'notifications',
    displayName: 'Notification Service',
    status: 'active',
    owns: [
      'email sending coordination',
      'Mailgun provider integration',
      'shared order confirmation email templates',
      'shared order status email templates',
      'future outbox/event delivery coordination',
    ],
    mustNotOwn: [
      'business decisions about orders',
      'business decisions about refunds',
      'business decisions about payments',
      'authentication and authorization',
      'route-level HTTP validation and responses',
    ],
    currentNotes:
      'Phase 11 introduced lib/services/notifications/notification.service.ts as the active server-only Notification Service boundary. Email delivery coordination now delegates through NotificationService, shared order confirmation/status templates moved behind this boundary, and legacy send-email/email-template modules remain as compatibility shims while route-specific inline templates can be migrated in later cleanup phases after behavior equivalence is proven.',
  },
  {
    name: 'admin',
    displayName: 'Admin Service',
    status: 'active',
    owns: [
      'admin dashboard aggregate read models',
      'admin revenue and order-count projections',
      'admin refund status projections',
      'admin recent-order customer summaries',
    ],
    mustNotOwn: [
      'product mutations',
      'order lifecycle decisions',
      'refund decisions',
      'payment processing',
      'notification delivery',
      'identity authorization',
      'route-level HTTP validation and responses',
    ],
    currentNotes:
      'Phase 12 introduced lib/services/admin/admin.service.ts as the active server-only Admin Service boundary for admin dashboard read-model aggregation. The admin dashboard route now delegates dashboard overview assembly through AdminService while authorization remains with the existing auth middleware/service layer, and lib/services/dashboard.service.ts remains as a compatibility shim for older imports.',
  },
  {
    name: 'shared',
    displayName: 'Shared Service Utilities',
    status: 'planned',
    owns: [
      'cross-service types',
      'shared service errors',
      'small pure utilities that do not own business workflows',
    ],
    mustNotOwn: ['domain tables', 'domain workflow decisions', 'payment side effects'],
    currentNotes:
      'Boundary folder exists for shared contracts and utilities that are intentionally domain-neutral.',
  },
] as const;

export function getServiceBoundary(name: ServiceBoundaryName): ServiceBoundaryDefinition {
  const boundary = SERVICE_BOUNDARIES.find((item) => item.name === name);

  if (!boundary) {
    throw new Error(`Unknown service boundary: ${name}`);
  }

  return boundary;
}
