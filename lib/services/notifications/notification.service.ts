import 'server-only';

import formData from 'form-data';
import Mailgun from 'mailgun.js';
import { SupabaseService } from '@/lib/services/supabase.service';

export interface SendEmailParams {
  to: string;
  subject: string;
  html: string;
}

export type SendEmailResult =
  | { success: true; data: unknown }
  | { success: false; error: unknown };

export interface OrderConfirmationEmailProps {
  customerName: string;
  orderId: number;
  orderTotal: number;
  shippingCost: number;
  orderDate: string;
  shippingAddress: string;
}

export interface OrderStatusUpdateEmailProps {
  customerName: string;
  orderId: number;
  newStatus: string;
  orderTotal: number;
}

export interface NotificationOrderRecord {
  id: number | string;
  user_id: string;
  total_amount: number | string;
}

export interface NotificationCustomerProfile {
  email: string | null;
  first_name: string | null;
  last_name: string | null;
}

const mailgunApiKey = process.env.MAILGUN_API_KEY;
const mailgunDomain = process.env.MAILGUN_DOMAIN;

export async function sendEmail({ to, subject, html }: SendEmailParams): Promise<SendEmailResult> {
  // Check if Mailgun is configured
  if (!mailgunApiKey || !mailgunDomain) {
    console.warn('⚠️ Mailgun not configured. Email not sent to:', to);
    console.warn('Please set MAILGUN_API_KEY and MAILGUN_DOMAIN in .env.local');
    return { success: false, error: 'Email service not configured' };
  }

  try {
    console.log('📧 Sending email via Mailgun...');
    console.log('   To:', to);
    console.log('   Subject:', subject);

    // Initialize Mailgun
    const mailgun = new Mailgun(formData);
    const mg = mailgun.client({
      username: 'api',
      key: mailgunApiKey,
    });

    // Send email
    const result = await mg.messages.create(mailgunDomain, {
      from: `BAARN Shop <noreply@${mailgunDomain}>`,
      to: [to],
      subject,
      html,
    });

    const mailgunResult = result as { id?: string; status?: string | number };
    console.log('✅ Email sent successfully!');
    console.log('   Message ID:', mailgunResult.id);
    console.log('   Status:', mailgunResult.status);

    return { success: true, data: result };
  } catch (error: unknown) {
    console.error('❌ Error sending email:', error);

    const maybeMailgunError = error as {
      response?: {
        status?: number;
        statusText?: string;
        body?: unknown;
      };
    };

    // Detailed error logging
    if (maybeMailgunError.response) {
      console.error('   Status:', maybeMailgunError.response.status);
      console.error('   Message:', maybeMailgunError.response.statusText);
      console.error('   Body:', maybeMailgunError.response.body);
    }

    return { success: false, error };
  }
}

export function getOrderConfirmationEmail(props: OrderConfirmationEmailProps) {
  const { customerName, orderId, orderTotal, shippingCost, orderDate, shippingAddress } = props;
  const subtotal = orderTotal - shippingCost;
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Order Confirmation</title>
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background-color: #000; color: #fff; padding: 30px; text-align: center; border-radius: 8px 8px 0 0;">
    <h1 style="margin: 0; font-size: 28px;">BAARN</h1>
    <p style="margin: 10px 0 0 0; font-size: 16px;">Thank you for your order!</p>
  </div>
  <div style="background-color: #f9f9f9; padding: 30px; border-radius: 0 0 8px 8px;">
    <p style="font-size: 16px; margin-bottom: 20px;">Hi ${customerName},</p>
    <p style="font-size: 16px; margin-bottom: 30px;">We have received your order and it is being processed.</p>
    <div style="background-color: #fff; border: 2px solid #e0e0e0; border-radius: 8px; padding: 20px; margin-bottom: 30px;">
      <h2 style="margin-top: 0; color: #000; font-size: 20px; border-bottom: 2px solid #000; padding-bottom: 10px;">Order Details</h2>
      <table style="width: 100%; margin-bottom: 15px;">
        <tr>
          <td style="padding: 8px 0; font-weight: bold;">Order Number:</td>
          <td style="padding: 8px 0; text-align: right;">#${orderId}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; font-weight: bold;">Order Date:</td>
          <td style="padding: 8px 0; text-align: right;">${orderDate}</td>
        </tr>
      </table>
      <div style="border-top: 1px solid #e0e0e0; padding-top: 15px; margin-top: 15px;">
        <table style="width: 100%;">
          <tr>
            <td style="padding: 8px 0;">Subtotal:</td>
            <td style="padding: 8px 0; text-align: right;">€${subtotal.toFixed(2 )}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0;">Shipping:</td>
            <td style="padding: 8px 0; text-align: right;">€${shippingCost.toFixed(2)}</td>
          </tr>
          <tr style="border-top: 2px solid #000;">
            <td style="padding: 12px 0; font-weight: bold; font-size: 18px;">Total:</td>
            <td style="padding: 12px 0; text-align: right; font-weight: bold; font-size: 18px;">€${orderTotal.toFixed(2)}</td>
          </tr>
        </table>
      </div>
    </div>
    <div style="background-color: #fff; border: 1px solid #e0e0e0; border-radius: 8px; padding: 20px; margin-bottom: 30px;">
      <h3 style="margin-top: 0; color: #000; font-size: 16px;">Shipping Address</h3>
      <p style="margin: 0; color: #666; line-height: 1.8;">${shippingAddress}</p>
    </div>
    <div style="text-align: center; margin: 30px 0;">
      <a href="${baseUrl}/orders" style="display: inline-block; background-color: #000; color: #fff; padding: 15px 40px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">View Order Status</a>
    </div>
    <p style="font-size: 14px; color: #666; text-align: center; margin-top: 30px; padding-top: 20px; border-top: 1px solid #e0e0e0;">Thank you for shopping with BAARN!</p>
  </div>
</body>
</html>`;

  return {
    subject: `Order Confirmation #${orderId} - BAARN`,
    html,
  };
}

export function getOrderStatusUpdateEmail(props: OrderStatusUpdateEmailProps) {
  const { customerName, orderId, newStatus, orderTotal } = props;

  const statusMap: Record<string, { title: string; message: string; color: string }> = {
    processing: {
      title: 'Order is Being Processed',
      message: 'Your order is currently being prepared for shipment.',
      color: '#3B82F6',
    },
    shipped: {
      title: 'Order Has Been Shipped',
      message: 'Your order is on its way!',
      color: '#8B5CF6',
    },
    delivered: {
      title: 'Order Delivered',
      message: 'Your order has been successfully delivered.',
      color: '#10B981',
    },
    cancelled: {
      title: 'Order Cancelled',
      message: 'Your order has been cancelled.',
      color: '#EF4444',
    },
  };

  const statusInfo = statusMap[newStatus] || {
    title: 'Order Status Updated',
    message: `Your order status has been updated to: ${newStatus}`,
    color: '#6B7280',
  };

  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Order Status Update</title>
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background-color: ${statusInfo.color}; color: #fff; padding: 30px; text-align: center; border-radius: 8px 8px 0 0;">
    <h1 style="margin: 0; font-size: 28px;">BAARN</h1>
    <p style="margin: 10px 0 0 0; font-size: 16px;">${statusInfo.title}</p>
  </div>
  <div style="background-color: #f9f9f9; padding: 30px; border-radius: 0 0 8px 8px;">
    <p style="font-size: 16px; margin-bottom: 20px;">Hi ${customerName},</p>
    <p style="font-size: 16px; margin-bottom: 30px;">${statusInfo.message}</p>
    <div style="background-color: #fff; border: 2px solid #e0e0e0; border-radius: 8px; padding: 20px; margin-bottom: 30px;">
      <table style="width: 100%;">
        <tr>
          <td style="padding: 8px 0; font-weight: bold;">Order Number:</td>
          <td style="padding: 8px 0; text-align: right;">#${orderId}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; font-weight: bold;">Order Total:</td>
          <td style="padding: 8px 0; text-align: right;">€${orderTotal.toFixed(2 )}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; font-weight: bold;">Status:</td>
          <td style="padding: 8px 0; text-align: right;">
            <span style="background-color: ${statusInfo.color}; color: #fff; padding: 4px 12px; border-radius: 12px; font-size: 14px; text-transform: capitalize;">${newStatus}</span>
          </td>
        </tr>
      </table>
    </div>
    <div style="text-align: center; margin: 30px 0;">
      <a href="${baseUrl}/orders" style="display: inline-block; background-color: #000; color: #fff; padding: 15px 40px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;">View Order Details</a>
    </div>
    <p style="font-size: 14px; color: #666; text-align: center; margin-top: 30px; padding-top: 20px; border-top: 1px solid #e0e0e0;">Thank you for shopping with BAARN!</p>
  </div>
</body>
</html>`;

  return {
    subject: `Order #${orderId} - ${statusInfo.title}`,
    html,
  };
}

async function getCustomerProfile(userId: string): Promise<NotificationCustomerProfile | null> {
  const supabase = SupabaseService.getAdminClient();
  const { data } = await supabase
    .from('profiles')
    .select('email, first_name, last_name')
    .eq('id', userId)
    .single();

  return (data as NotificationCustomerProfile | null) ?? null;
}

function getCustomerName(profile: NotificationCustomerProfile | null): string {
  return `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim() || 'Customer';
}

function getSimpleBrandedEmailHtml(title: string, customerName: string, body: string): string {
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${title}</title></head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background-color: #000; color: #fff; padding: 30px; text-align: center; border-radius: 8px 8px 0 0;">
    <h1 style="margin: 0; font-size: 28px;">BAARN</h1>
    <p style="margin: 10px 0 0 0; font-size: 16px;">${title}</p>
  </div>
  <div style="background-color: #f9f9f9; padding: 30px; border-radius: 0 0 8px 8px;">
    <p>Hi ${customerName},</p>
    ${body}
    <p>Best regards,<br>The BAARN Team</p>
  </div>
  <div style="text-align: center; padding: 20px; color: #666; font-size: 14px;">
    <p>© 2025 BAARN. All rights reserved.</p>
  </div>
</body>
</html>`;
}

export async function sendAdminOrderStatusUpdateEmail(order: NotificationOrderRecord, status: string): Promise<void> {
  const statusesThatTriggerEmail = ['processing', 'shipped', 'delivered'];
  if (!statusesThatTriggerEmail.includes(status)) {
    return;
  }

  const profile = await getCustomerProfile(order.user_id);
  if (!profile?.email) {
    return;
  }

  const message = getOrderStatusUpdateEmail({
    customerName: getCustomerName(profile),
    orderId: Number(order.id),
    newStatus: status,
    orderTotal: parseFloat(String(order.total_amount)),
  });

  await sendEmail({
    to: profile.email,
    subject: message.subject,
    html: message.html,
  });
}

export async function sendAdminStripeRefundEmail(order: NotificationOrderRecord, reason: string): Promise<void> {
  const profile = await getCustomerProfile(order.user_id);
  if (!profile?.email) {
    return;
  }

  const totalAmount = parseFloat(String(order.total_amount)).toFixed(2);
  const html = getSimpleBrandedEmailHtml(
    'Refund Confirmation',
    getCustomerName(profile),
    `<div style="background-color: #d4edda; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #28a745;">
      <h2 style="margin-top: 0; color: #155724;">Your Refund Has Been Processed</h2>
      <p style="margin-bottom: 0;">Your order has been cancelled and your refund has been automatically processed.</p>
    </div>
    <div style="background-color: #fff; padding: 20px; border-radius: 8px; margin: 20px 0; border: 1px solid #e0e0e0;">
      <p><strong>Order Number:</strong> #${order.id}</p>
      <p><strong>Refund Amount:</strong> €${totalAmount}</p>
      <p><strong>Refund Method:</strong> Original Payment Card</p>
      <p><strong>Processing Time:</strong> 5-7 business days</p>
      <p><strong>Cancellation Reason:</strong> ${reason}</p>
    </div>`
  );

  await sendEmail({
    to: profile.email,
    subject: `Refund Processed - Order #${order.id} - BAARN`,
    html,
  });
}

export async function sendAdminStoreCreditRefundEmail(
  order: NotificationOrderRecord,
  reason: string,
  creditAmount: number,
  newBalance: number
): Promise<void> {
  const profile = await getCustomerProfile(order.user_id);
  if (!profile?.email) {
    return;
  }

  const html = getSimpleBrandedEmailHtml(
    'Store Credit Restored',
    getCustomerName(profile),
    `<div style="background-color: #e8d5f9; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #7c3aed;">
      <h2 style="margin-top: 0; color: #5b21b6;">Your Store Credit Has Been Restored</h2>
      <p style="margin-bottom: 0;">Your order has been cancelled and your store credit has been automatically restored.</p>
    </div>
    <div style="background-color: #fff; padding: 20px; border-radius: 8px; margin: 20px 0; border: 1px solid #e0e0e0;">
      <p><strong>Order Number:</strong> #${order.id}</p>
      <p><strong>Credit Restored:</strong> €${creditAmount.toFixed(2)}</p>
      <p><strong>Your New Balance:</strong> €${newBalance.toFixed(2)}</p>
      <p><strong>Cancellation Reason:</strong> ${reason}</p>
    </div>`
  );

  await sendEmail({
    to: profile.email,
    subject: `Store Credit Restored - Order #${order.id} - BAARN`,
    html,
  });
}

export async function sendAdminRefundChoiceEmail(
  order: NotificationOrderRecord,
  reason: string,
  stripeAmount: number,
  storeCreditAmount: number,
  totalAmount: number
): Promise<void> {
  const profile = await getCustomerProfile(order.user_id);
  if (!profile?.email) {
    return;
  }

  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
  const refundChoiceUrl = `${baseUrl}/orders/${order.id}/refund-choice`;
  const html = getSimpleBrandedEmailHtml(
    'Order Cancellation - Action Required',
    getCustomerName(profile),
    `<div style="background-color: #fff3cd; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #ffc107;">
      <h2 style="margin-top: 0; color: #856404;">Your Order Has Been Cancelled</h2>
      <p style="margin-bottom: 0;">Because you paid with both card and store credit, you need to choose how you would like to receive your refund.</p>
    </div>
    <div style="background-color: #fff; padding: 20px; border-radius: 8px; margin: 20px 0; border: 1px solid #e0e0e0;">
      <p><strong>Order Number:</strong> #${order.id}</p>
      <p><strong>Total Amount:</strong> €${totalAmount.toFixed(2)}</p>
      <p><strong>Card Payment:</strong> €${stripeAmount.toFixed(2)}</p>
      <p><strong>Store Credit Used:</strong> €${storeCreditAmount.toFixed(2)}</p>
      <p><strong>Cancellation Reason:</strong> ${reason}</p>
      <p><a href="${refundChoiceUrl}" style="display: inline-block; background-color: #007bff; color: #fff; padding: 15px 40px; text-decoration: none; border-radius: 6px; font-weight: bold;">Choose Your Refund Method</a></p>
      <p style="color: #dc3545; font-weight: bold;">Important: You have 7 days to make your choice. If you do not choose within this time, the full amount will be automatically refunded as store credit.</p>
    </div>`
  );

  await sendEmail({
    to: profile.email,
    subject: `Action Required: Choose Your Refund Method - Order #${order.id} - BAARN`,
    html,
  });
}

export const NotificationService = {
  sendEmail,
  getOrderConfirmationEmail,
  getOrderStatusUpdateEmail,
  sendAdminOrderStatusUpdateEmail,
  sendAdminStripeRefundEmail,
  sendAdminStoreCreditRefundEmail,
  sendAdminRefundChoiceEmail,
};
