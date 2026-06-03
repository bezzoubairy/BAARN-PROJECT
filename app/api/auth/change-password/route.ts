import { NextRequest, NextResponse } from 'next/server';
import { NotificationService } from '@/lib/services/notifications';
import { IdentityService } from '@/lib/services/identity';

export async function POST(request: NextRequest) {
  try {
    const { newPassword } = await request.json();

    if (!newPassword || newPassword.length < 6) {
      return NextResponse.json({ error: 'Password must be at least 6 characters' }, { status: 400 });
    }

    const passwordChangeRequest = await IdentityService.createPasswordChangeRequest(
      request.headers.get('authorization'),
      newPassword
    );

    if (!passwordChangeRequest.ok) {
      if (passwordChangeRequest.code === 'invalid_session') {
        return NextResponse.json({ error: 'Invalid session' }, { status: 401 });
      }

      console.error('[Password Change] Insert error:', passwordChangeRequest.error);
      return NextResponse.json({ error: 'Failed to create password change request' }, { status: 500 });
    }

    // Send confirmation email using Mailgun
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
    const confirmUrl = `${siteUrl}/api/auth/confirm-password-change?token=${passwordChangeRequest.confirmationToken}`;
    
    const emailResult = await NotificationService.sendEmail({
      to: passwordChangeRequest.userEmail,
      subject: 'Confirm Your Password Change - BAARN',
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: linear-gradient(to right, #3b82f6, #8b5cf6 ); padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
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
              <h1>Password Change Request</h1>
            </div>
            <div class="content">
              <p>Hello,</p>
              <p>You have requested to change your password for your BAARN account.</p>
              <p>Click the button below to confirm this change:</p>
              
              <div style="text-align: center;">
                <a href="${confirmUrl}" class="button" style="color: white;">Confirm Password Change</a>
              </div>
              
              <div class="warning">
                <strong>⚠️ Important:</strong>
                <ul style="margin: 10px 0; padding-left: 20px;">
                  <li>This link expires in 30 minutes</li>
                  <li>If you didn't request this change, ignore this email</li>
                  <li>Your password will NOT be changed until you click the link</li>
                </ul>
              </div>
              
              <p>If the button doesn't work, copy and paste this link:</p>
              <p style="word-break: break-all; color: #3b82f6; font-size: 14px;">${confirmUrl}</p>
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
      console.error('[Password Change] Email error:', emailResult.error);
      return NextResponse.json({ error: 'Failed to send confirmation email' }, { status: 500 });
    }

    return NextResponse.json({ 
      message: 'Confirmation email sent. Please check your inbox to complete the password change.' 
    });

  } catch (error) {
    console.error('[Password Change] Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
