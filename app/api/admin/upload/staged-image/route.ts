import { NextRequest, NextResponse } from 'next/server';
import { CatalogServerService } from '@/lib/services/catalog/catalog.server';

export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');

    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    const result = await CatalogServerService.uploadStagedProductImage({
      token,
      file,
    });

    return NextResponse.json(result.body, { status: result.status });
  } catch (error) {
    console.error('Staged image upload route error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
