'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useAuth } from '@/lib/AuthContext';
import AdminLayout from '@/components/AdminLayout';
import toast, { Toaster } from 'react-hot-toast';
import { uploadProductImage } from '@/lib/api/uploadImage';
import { CatalogService, type CatalogProductImage } from '@/lib/services/catalog';
import Image from 'next/image';


export default function EditProductPage() {
  const router = useRouter();
  const params = useParams();
  const productId = params.id as string;
  const { user, session } = useAuth();

  const [categories, setCategories] = useState<Array<{ id: number; name: string }>>([]);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    price: '',
    stock_quantity: '',
    category_id: '',
  });
  const [productImages, setProductImages] = useState<CatalogProductImage[]>([]);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageAltText, setImageAltText] = useState('');
  const [isMainImage, setIsMainImage] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  useEffect(() => {
    if (!user) return;

    async function checkAdmin() {
       if (!user) return; 
      const isAdmin = await CatalogService.isUserAdmin(user.id);

      if (!isAdmin) {
        toast.error('Admin access required');
        router.push('/');
      }
    }

    checkAdmin();
  }, [user, router]);

  useEffect(() => {
    async function fetchData() {
      try {
        const { categories: categoriesData, product: productData, images } =
          await CatalogService.getProductForAdminEdit(productId);

        setCategories(categoriesData);
        setFormData({
          name: String(productData.name || ''),
          description: String(productData.description || ''),
          price: productData.price?.toString() || '',
          stock_quantity: productData.stock_quantity?.toString() || '',
          category_id: productData.category_id?.toString() || '',
        });
        setProductImages(images);
        setIsLoading(false);
      } catch (error) {
        console.error('Error loading product:', error);
        toast.error('Failed to load product');
        setIsLoading(false);
      }
    }

    fetchData();
  }, [productId]);

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  }

  function handleImageSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error('Image size must be less than 10MB');
      return;
    }

    setImageFile(file);
  }

  async function handleImageUpload() {
    if (!imageFile || !session) {
      toast.error('Please select an image');
      return;
    }

    setUploadingImage(true);

    try {
      const uploadResult = await uploadProductImage(
        imageFile,
        parseInt(productId),
        imageAltText || `Product image for product ${productId}`,
        isMainImage,
        session
      );

      if (!uploadResult.success) {
        toast.error('Failed to upload image: ' + uploadResult.error);
        setUploadingImage(false);
        return;
      }

      const images = await CatalogService.getProductImages(parseInt(productId));
      setProductImages(images);

      setImageFile(null);
      setImageAltText('');
      setIsMainImage(false);

      toast.success('Image uploaded successfully!');
      setUploadingImage(false);
    } catch (error) {
      console.error('Error uploading image:', error);
      toast.error('Failed to upload image');
      setUploadingImage(false);
    }
  }

  async function handleDeleteImage(imageId: number) {
    if (!confirm('Are you sure you want to delete this image?')) {
      return;
    }

    try {
      await CatalogService.deleteProductImage(imageId);

      const images = await CatalogService.getProductImages(parseInt(productId));
      setProductImages(images);

      toast.success('Image deleted successfully');
    } catch (error) {
      console.error('Error deleting image:', error);
      toast.error('Failed to delete image');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      await CatalogService.updateProduct(productId, {
        name: formData.name,
        description: formData.description,
        price: parseFloat(formData.price),
        stock_quantity: parseInt(formData.stock_quantity),
        category_id: parseInt(formData.category_id),
        updated_at: new Date().toISOString(),
      });

      toast.success('Product updated successfully!');
      setTimeout(() => {
        router.push('/admin/products');
      }, 1000);
    } catch (err) {
      console.error('Error:', err);
      toast.error('An unexpected error occurred');
      setIsSubmitting(false);
    }
  }

  if (isLoading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center min-h-screen">
          <p className="text-xl text-gray-600">Loading product...</p>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <Toaster position="top-right" />
      <div className="max-w-4xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Edit Product</h1>
          <p className="text-gray-600 mt-2">Update product information</p>
        </div>

        <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow-md p-8">
          <div className="space-y-6">
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-2">
                Product Name *
              </label>
              <input
                type="text"
                id="name"
                name="name"
                value={formData.name}
                onChange={handleChange}
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-700 "
                placeholder="Enter product name"
              />
            </div>

            <div>
              <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-2">
                Description *
              </label>
              <textarea
                id="description"
                name="description"
                value={formData.description}
                onChange={handleChange}
                required
                rows={4}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none text-gray-700"
                placeholder="Enter product description"
              />
            </div>

            <div>
              <label htmlFor="price" className="block text-sm font-medium text-gray-700 mb-2">
                Price (€) *
              </label>
              <input
                type="number"
                id="price"
                name="price"
                value={formData.price}
                onChange={handleChange}
                required
                min="0"
                step="0.01"
                className="w-full px-4 py-2 border border-gray-300 text-gray-700 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="0.00"
              />
            </div>

            <div>
              <label htmlFor="stock_quantity" className="block text-sm font-medium text-gray-700 mb-2">
                Stock Quantity *
              </label>
              <input
                type="number"
                id="stock_quantity"
                name="stock_quantity"
                value={formData.stock_quantity}
                onChange={handleChange}
                required
                min="0"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-700"
                placeholder="0"
              />
            </div>

            <div>
              <label htmlFor="category_id" className="block text-sm font-medium text-gray-700 mb-2">
                Category *
              </label>
              <select
                id="category_id"
                name="category_id"
                value={formData.category_id}
                onChange={(e) => {
                  setFormData({
                    ...formData,
                    category_id: e.target.value,
                  });
                }}
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-700"
              >
                <option value="">Select a category</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>

            {productImages.length > 0 && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-4">
                  Current Images ({productImages.length})
                </label>
                <div className="grid grid-cols-2 gap-4">
                  {productImages.map((image) => (
                    <div key={image.id} className="relative border border-gray-300 rounded-lg overflow-hidden">
                      <Image
                        src={image.image_url}
                        alt={image.alt_text || 'Product image'}
                        width={200}
                        height={200}
                        className="w-full h-48 object-cover"
                        
                      />
                      <div className="absolute top-2 right-2 space-y-2">
                        {image.is_main && (
                          <span className="inline-block bg-green-500 text-white px-2 py-1 rounded text-xs">
                            Main
                          </span>
                         )}
                        <button
                          type="button"
                          onClick={() => handleDeleteImage(image.id)}
                          className="block bg-red-500 text-white px-2 py-1 rounded text-xs hover:bg-red-600"
                        >
                          Delete
                        </button>
                      </div>
                      <div className="p-2 bg-gray-50">
                        <p className="text-xs text-gray-600 truncate">{image.alt_text || 'Product image'}</p>
                        {typeof image.file_size === 'number' && (
                          <p className="text-xs text-gray-500">
                            {(image.file_size / 1024 / 1024).toFixed(2)} MB
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="border-t pt-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Add New Image
              </label>

              <div className="mb-4">
                <label
                  htmlFor="image-upload"
                  className="flex items-center justify-center w-full px-4 py-3 border-2 border-dashed border-gray-300 rounded-lg cursor-pointer hover:border-blue-500 transition-colors"
                >
                  <div className="text-center">
                    <svg
                      className="w-8 h-8 mx-auto text-gray-400 mb-2"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                      />
                    </svg>
                    <p className="text-sm text-gray-600">
                      {imageFile ? `Selected: ${imageFile.name}` : 'Click to select image'}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">PNG, JPG, WebP up to 10MB</p>
                  </div>
                  <input
                    id="image-upload"
                    type="file"
                    accept="image/*"
                    onChange={handleImageSelect}
                    className="hidden"
                  />
                </label>
              </div>

              {imageFile && (
                <div className="mb-4">
                  <label htmlFor="alt-text" className="block text-sm font-medium text-gray-700 mb-2">
                    Image Alt Text (for accessibility)
                  </label>
                  <input
                    type="text"
                    id="alt-text"
                    value={imageAltText}
                    onChange={(e) => setImageAltText(e.target.value)}
                    placeholder="Describe the image for screen readers"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg text-gray-700 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
              )}

              {imageFile && (
                <div className="mb-4">
                  <label className="flex items-center">
                    <input
                      type="checkbox"
                      checked={isMainImage}
                      onChange={(e) => setIsMainImage(e.target.checked)}
                      className="w-4 h-4 text-blue-600 rounded focus:ring-2 focus:ring-blue-500"
                    />
                    <span className="ml-2 text-sm text-gray-700">Set as main product image</span>
                  </label>
                </div>
              )}

              {imageFile && (
                <button
                  type="button"
                  onClick={handleImageUpload}
                  disabled={uploadingImage}
                  className="w-full bg-green-600 text-white py-2 px-4 rounded-lg font-semibold hover:bg-green-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
                >
                  {uploadingImage ? 'Uploading...' : 'Upload Image'}
                </button>
              )}
            </div>
          </div>

          <div className="flex gap-4 mt-8">
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 bg-blue-600 text-white py-3 px-6 rounded-lg font-semibold hover:bg-blue-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
            >
              {isSubmitting ? 'Updating...' : 'Update Product'}
            </button>
            <button
              type="button"
              onClick={() => router.push('/admin/products')}
              className="flex-1 bg-gray-200 text-gray-700 py-3 px-6 rounded-lg font-semibold hover:bg-gray-300 transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </AdminLayout>
  );
}
