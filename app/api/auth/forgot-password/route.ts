import { NextRequest, NextResponse } from 'next/server';
import { NotificationService } from '@/lib/services/notifications';
import { IdentityService } from '@/lib/services/identity';

export async function POST(request: NextRequest) {
  try {
    const { email } = await request.json();

    if (!email) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    // Generate password reset link using Supabase
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
    const resetPreparation = await IdentityService.preparePasswordReset(
      email,
      `${siteUrl}/auth/reset-password`
    );

    if (resetPreparation.ok && resetPreparation.code === 'user_lookup_failed') {
      console.error('[Forgot Password] Error listing users');
      // Don't reveal if user exists 
      return NextResponse.json({ 
        message: 'If an account exists with this email, you will receive a password reset link.' 
      });
    }

    if (resetPreparation.ok && resetPreparation.code === 'account_not_found') {
      // Don't reveal that user doesn't exist 
      return NextResponse.json({ 
        message: 'If an account exists with this email, you will receive a password reset link.' 
      });
    }

    if (!resetPreparation.ok && resetPreparation.code === 'generate_failed') {
      console.error('[Forgot Password] Generate link error:', resetPreparation.error);
      return NextResponse.json({ error: 'Failed to generate reset link' }, { status: 500 });
    }

    if (!resetPreparation.ok && resetPreparation.code === 'missing_link') {
      console.error('[Forgot Password] No reset link generated');
      return NextResponse.json({ error: 'Failed to generate reset link' }, { status: 500 });
    }

    if (!resetPreparation.ok || resetPreparation.code !== 'link_generated') {
      return NextResponse.json({ error: 'Failed to generate reset link' }, { status: 500 });
    }

    const resetLink = resetPreparation.resetLink;

    // Send email via Mailgun
    const emailResult = await NotificationService.sendEmail({
      to: email,
      subject: 'Reset Your Password - BAARN',
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: linear-gradient(to right, #3b82f6, #8b5cf6); padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
            .header h1 { color: white; margin: 0; font-size: 24px; }
            .content { background: #f9fafb; padding: 30px; border-radius: 0 0 10px 10px; }
            .button { display: inline-block; background: #3b82f6; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; margin: 20px 0; }
            .warning { background: #fef3c7; border: 1px solid #f59e0b; padding: 15px; border-radius: 8px; margin: 20px 0; }
            .footer { text-align: center; color: #6b7280; font-size: 12px; margin-top: 20px; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>Password Reset Request</h1>
            </div>
            <div class="content">
              <p>Hello,</p>
              <p>We received a request to reset the password for your BAARN account.</p>
              <p>Click the button below to reset your password:</p>
              
              <div style="text-align: center;">
                <a href="${resetLink}" class="button" style="color: white;">Reset My Password</a>
              </div>
              
              <div class="warning">
                <strong>⚠️ Important:</strong>
                <ul style="margin: 10px 0; padding-left: 20px;">
                  <li>This link expires in 1 hour</li>
                  <li>If you didn't request this reset, ignore this email</li>
                  <li>Your password will NOT be changed until you create a new one</li>
                </ul>
              </div>
              
              <p>If the button doesn't work, copy and paste this link into your browser:</p>
              <p style="word-break: break-all; color: #3b82f6; font-size: 14px;">${resetLink}</p>
            </div>
            <div class="footer">
              <p>© BAARN - This is an automated message</p>
            </div>
          </div>
        </body>
        </html>
      `
    });

    if (!emailResult.success) {
      console.error('[Forgot Password] Email error:', emailResult.error);
      return NextResponse.json({ error: 'Failed to send reset email' }, { status: 500 });
    }

    return NextResponse.json({ 
      message: 'If an account exists with this email, you will receive a password reset link.' 
    });

  } catch (error) {
    console.error('[Forgot Password] Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
