import { NextRequest, NextResponse } from 'next/server';
import { IdentityService } from '@/lib/services/identity';

export async function GET(request: NextRequest) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  
  try {
    const { searchParams } = new URL(request.url);
    const token = searchParams.get('token');

    if (!token) {
      return NextResponse.redirect(`${siteUrl}/?auth_error=invalid_token`);
    }

    const confirmationResult = await IdentityService.confirmPasswordChange(token);

    if (!confirmationResult.ok) {
      if (confirmationResult.code === 'invalid_or_expired') {
        return NextResponse.redirect(`${siteUrl}/?auth_error=invalid_or_expired`);
      }

      if (confirmationResult.code === 'link_expired') {
        return NextResponse.redirect(`${siteUrl}/?auth_error=link_expired`);
      }

      console.error('[Confirm Password] Update error:', confirmationResult.error);
      return NextResponse.redirect(`${siteUrl}/?auth_error=update_failed`);
    }

    // Redirect to home with success message - user must sign in again
    return NextResponse.redirect(`${siteUrl}/?password_changed=true`);

  } catch (error) {
    console.error('[Confirm Password] Error:', error);
    return NextResponse.redirect(`${siteUrl}/?auth_error=server_error`);
  }
}
