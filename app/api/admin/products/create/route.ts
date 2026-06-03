import { NextRequest, NextResponse } from 'next/server';
import { CatalogServerService } from '@/lib/services/catalog/catalog.server';

export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const token = authHeader.substring(7);
    const { productData, images } = await request.json();

    const result = await CatalogServerService.createAdminProductWithImages({
      token,
      productData,
      images,
    });

    return NextResponse.json(result.body, { status: result.status });
  } catch (error) {
    console.error('Product creation error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
