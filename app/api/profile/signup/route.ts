import { NextRequest, NextResponse } from 'next/server';
import { IdentityService } from '@/lib/services/identity';

export async function POST(request: NextRequest) {
  try {
    const { id, email, firstName, lastName } = await request.json();

    if (!id || !email) {
      return NextResponse.json({ error: 'User id and email are required' }, { status: 400 });
    }

    const { error } = await IdentityService.upsertSignupProfile({
      id,
      email,
      firstName: firstName ?? '',
      lastName: lastName ?? '',
    });

    if (error) {
      return NextResponse.json({ error: 'Failed to upsert profile' }, { status: 500 });
    }

    return NextResponse.json({ message: 'Profile upserted successfully' });
  } catch (error) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
