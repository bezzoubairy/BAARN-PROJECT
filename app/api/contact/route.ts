import { NextRequest, NextResponse } from 'next/server';
import { SupportService } from '@/lib/services/support';
import { NotificationService } from '@/lib/services/notifications';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, email, subject, message } = body;

    console.log('[Contact API] New contact form submission:', { name, email, subject });

    // Validation
    if (!name || !email || !subject || !message) {
      return NextResponse.json(
        { error: 'All fields are required' },
        { status: 400 }
      );
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        { error: 'Invalid email address' },
        { status: 400 }
      );
    }

    // Store in database
    const { data: contactSubmission, error: dbError } = await SupportService.createContactSubmission({
      name,
      email,
      subject,
      message,
    });

    if (dbError) {
      console.error('[Contact API] Database error:', dbError);
      return NextResponse.json(
        { error: 'Failed to save your message. Please try again.' },
        { status: 500 }
      );
    }

    console.log('[Contact API] Submission saved to database:', contactSubmission.id);

    // Send confirmation email to customer
    try {
      await NotificationService.sendEmail({
        to: email,
        subject: 'We received your message - BAARN',
        html: `
          <!DOCTYPE html>
          <html>
          <head>
            <style>
              body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
              .container { max-width: 600px; margin: 0 auto; padding: 20px; }
              .header { background-color: #4F46E5; color: #fff; padding: 30px; text-align: center; border-radius: 8px 8px 0 0; }
              .content { background-color: #f9f9f9; padding: 30px; }
              .message-box { background-color: #fff; padding: 20px; margin: 20px 0; border-radius: 8px; border-left: 4px solid #4F46E5; }
              .footer { text-align: center; padding: 20px; color: #666; font-size: 14px; }
            </style>
          </head>
          <body>
            <div class="container">
              <div class="header">
                <h1 style="margin: 0;">BAARN</h1>
                <p style="margin: 10px 0 0 0;">Thank you for contacting us</p>
              </div>
              <div class="content">
                <p>Hi <strong>${name}</strong>,</p>
                <p>We have received your message and will get back to you as soon as possible.</p>

                <div class="message-box">
                  <p style="margin: 0 0 10px 0;"><strong>Subject:</strong> ${subject}</p>
                  <p style="margin: 0;"><strong>Your message:</strong></p>
                  <p style="margin: 10px 0 0 0; color: #666;">${message}</p>
                </div>

                <p>Our team typically responds within 24-48 hours.</p>
                <p>Best regards,  
<strong>The BAARN Team</strong></p>
              </div>
              <div class="footer">
                <p>© 2025 BAARN. All rights reserved.</p>
              </div>
            </div>
          </body>
          </html>
        `
      });

      console.log('[Contact API] Confirmation email sent to customer');
    } catch (emailError) {
      console.error('[Contact API] Failed to send confirmation email:', emailError);
      // Don't fail the request if email fails
    }

    // Send notification email to admin
    try {
      await NotificationService.sendEmail({
        to: 'support@baarn.com', // ⚠️ CHANGE THIS TO YOUR ADMIN EMAIL
        subject: `New Contact Form: ${subject}`,
        html: `
          <!DOCTYPE html>
          <html>
          <head>
            <style>
              body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
              .container { max-width: 600px; margin: 0 auto; padding: 20px; }
              .header { background-color: #1F2937; color: #fff; padding: 20px; border-radius: 8px 8px 0 0; }
              .content { background-color: #f9f9f9; padding: 20px; }
              .field { background-color: #fff; padding: 15px; margin-bottom: 15px; border-radius: 6px; }
              .label { font-weight: bold; color: #1F2937; display: block; margin-bottom: 5px; }
              .value { color: #4B5563; }
            </style>
          </head>
          <body>
            <div class="container">
              <div class="header">
                <h2 style="margin: 0;">🔔 New Contact Form Submission</h2>
              </div>
              <div class="content">
                <div class="field">
                  <span class="label">From:</span>
                  <span class="value">${name}</span>
                </div>

                <div class="field">
                  <span class="label">Email:</span>
                  <span class="value">${email}</span>
                </div>

                <div class="field">
                  <span class="label">Subject:</span>
                  <span class="value">${subject}</span>
                </div>

                <div class="field">
                  <span class="label">Message:</span>
                  <p class="value" style="margin: 10px 0 0 0; white-space: pre-wrap;">${message}</p>
                </div>

                <div class="field">
                  <span class="label">Submission ID:</span>
                  <span class="value">#${contactSubmission.id}</span>
                </div>

                <div class="field">
                  <span class="label">Submitted At:</span>
                  <span class="value">${new Date().toLocaleString()}</span>
                </div>
              </div>
            </div>
          </body>
          </html>
        `
      });

      console.log('[Contact API] Notification email sent to admin');
    } catch (emailError) {
      console.error('[Contact API] Failed to send admin notification:', emailError);
    }

    return NextResponse.json({
      message: 'Message sent successfully',
      id: contactSubmission.id
    }, { status: 200 });

  } catch (error) {
    console.error('[Contact API] Unexpected error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
