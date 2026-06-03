'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

import { useAuth } from '@/lib/AuthContext';
import AdminLayout from '@/components/AdminLayout';
import toast, { Toaster } from 'react-hot-toast';
import Image from 'next/image';
import { CatalogService, type CatalogCategory } from '@/lib/services/catalog';
import { uploadStagedProductImage } from '@/lib/api/uploadImage';

interface ImagePreview {
  id: string;  // ✅ Add unique ID
  file: File;
  preview: string;
  isMain: boolean;
}


export default function NewProductPage() {
  const router = useRouter();
  const { user, session } = useAuth();
    const [categories, setCategories] = useState<CatalogCategory[]>([]);

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    price: '',
    stock_quantity: '',
    category_id: '',
  });
  const [images, setImages] = useState<ImagePreview[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
const [isDraggingOver, setIsDraggingOver] = useState(false);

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
        async function fetchCategories() {
      try {
        const data = await CatalogService.getCategories('id');
        setCategories(data);
      } catch (error) {
        console.error('Error loading categories:', error);
      }
    }

    fetchCategories();
  }, []);

  // Cleanup preview URLs on unmount
  useEffect(() => {
    return () => {
      images.forEach(img => URL.revokeObjectURL(img.preview));
    };
  }, [images]);

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  }

 function handleImageSelect(e: React.ChangeEvent<HTMLInputElement>) {
  const files = Array.from(e.target.files || []);
  
  if (files.length === 0) return;

  const validFiles: ImagePreview[] = [];
  
  for (const file of files) {
    if (!file.type.startsWith('image/')) {
      toast.error(`${file.name} is not an image file`);
      continue;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error(`${file.name} is too large (max 10MB)`);
      continue;
    }

    validFiles.push({
      id: `${Date.now()}-${Math.random()}`,  // ✅ Generate unique ID
      file,
      preview: URL.createObjectURL(file),
      isMain: false,
    });
  }

  if (validFiles.length > 0) {
    setImages(prev => {
      const newImages = [...prev, ...validFiles];
      if (!newImages.some(img => img.isMain) && newImages.length > 0) {
        newImages[0].isMain = true;
      }
      return newImages;
    });
    toast.success(`${validFiles.length} image(s) added`);
  }

  e.target.value = '';
}



  function removeImage(id: string) {
  setImages(prev => {
    const index = prev.findIndex(img => img.id === id);
    if (index === -1) return prev;
    
    const newImages = [...prev];
    URL.revokeObjectURL(newImages[index].preview);
    newImages.splice(index, 1);
    
    if (newImages.length > 0 && !newImages.some(img => img.isMain)) {
      newImages[0].isMain = true;
    }
    
    return newImages;
  });
}


  function setMainImage(index: number) {
    setImages(prev => prev.map((img, i) => ({
      ...img,
      isMain: i === index,
    })));
  }
function handleDragStart(index: number) {
  setDraggedIndex(index);
}

function handleDragOver(e: React.DragEvent, index: number) {
  e.preventDefault();
  
  if (draggedIndex === null || draggedIndex === index) return;
  
  setImages(prev => {
    const newImages = [...prev];
    const draggedImage = newImages[draggedIndex];
    newImages.splice(draggedIndex, 1);
    newImages.splice(index, 0, draggedImage);
    return newImages;
  });
  
  setDraggedIndex(index);
}

function handleDragEnd() {
  setDraggedIndex(null);
}
function handleUploadDragEnter(e: React.DragEvent) {
  e.preventDefault();
  e.stopPropagation();
  setIsDraggingOver(true);
}

function handleUploadDragLeave(e: React.DragEvent) {
  e.preventDefault();
  e.stopPropagation();
  setIsDraggingOver(false);
}

function handleUploadDragOver(e: React.DragEvent) {
  e.preventDefault();
  e.stopPropagation();
}

function handleUploadDrop(e: React.DragEvent) {
  e.preventDefault();
  e.stopPropagation();
  setIsDraggingOver(false);
  
  const files = Array.from(e.dataTransfer.files);
  
  if (files.length === 0) return;

  const validFiles: ImagePreview[] = [];
  
  for (const file of files) {
    if (!file.type.startsWith('image/')) {
      toast.error(`${file.name} is not an image file`);
      continue;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error(`${file.name} is too large (max 10MB)`);
      continue;
    }

    validFiles.push({
      id: `${Date.now()}-${Math.random()}`,  // ✅ Generate unique ID
      file,
      preview: URL.createObjectURL(file),
      isMain: false,
    });
  }

  if (validFiles.length > 0) {
    setImages(prev => {
      const newImages = [...prev, ...validFiles];
      if (!newImages.some(img => img.isMain) && newImages.length > 0) {
        newImages[0].isMain = true;
      }
      return newImages;
    });
    toast.success(`${validFiles.length} image(s) added`);
  }
}


  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!formData.name.trim()) {
      toast.error('Product name is required');
      return;
    }

    if (formData.name.trim().length < 3) {
      toast.error('Product name must be at least 3 characters');
      return;
    }

    if (!formData.price || parseFloat(formData.price) <= 0) {
      toast.error('Valid price is required and must be greater than 0');
      return;
    }

    if (!formData.category_id) {
      toast.error('Please select a category');
      return;
    }

    if (!formData.stock_quantity || parseInt(formData.stock_quantity) < 0) {
      toast.error('Valid stock quantity is required');
      return;
    }

    if (images.length === 0) {
      toast.error('Please select at least one product image');
      return;
    }

    setLoading(true);

    try {
      const categoryId = parseInt(formData.category_id);

      if (isNaN(categoryId)) {
        toast.error('Invalid category selected');
        setLoading(false);
        return;
      }

            const categoryExists = await CatalogService.categoryExists(categoryId);

      if (!categoryExists) {

        toast.error('Selected category does not exist');
        setLoading(false);
        return;
      }

      if (!session?.access_token) {
        toast.error('User not authenticated');
        setLoading(false);
        return;
      }

      // Upload all images through the server-side catalog boundary.
      const uploadedImages: Array<{ url: string; isMain: boolean }> = [];
      
      for (const image of images) {
        const uploadResult = await uploadStagedProductImage(image.file, session);

        if (!uploadResult.success || !uploadResult.image?.url) {
          toast.error(uploadResult.error || `Failed to upload ${image.file.name}`);
          setLoading(false);
          return;
        }

        uploadedImages.push({ url: uploadResult.image.url, isMain: image.isMain });
      }

      // Call API
      const response = await fetch('/api/admin/products/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session?.access_token}`,
        },
        body: JSON.stringify({
          productData: {
            name: formData.name.trim(),
            description: formData.description.trim(),
            price: parseFloat(formData.price),
            stock_quantity: parseInt(formData.stock_quantity),
            category_id: categoryId,
          },
          images: uploadedImages,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        toast.error(result.error || 'Failed to create product');
        setLoading(false);
        return;
      }

      toast.success('Product and images created successfully!');
      router.push('/admin/products');
    } catch (error) {
      console.error('Error:', error);
      toast.error('An error occurred while creating the product');
      setLoading(false);
    }
  };

  return (
    <AdminLayout>
      <Toaster position="top-right" />
      <div className="max-w-4xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Add New Product</h1>
          <p className="text-gray-600 mt-2">Create a new product in your catalog</p>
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
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-900"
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
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none text-gray-900"
                placeholder="Enter product description"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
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
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-900"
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
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="0"
                />
              </div>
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
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-900"
              >
                <option value="">Select a category</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Product Images * (Click on an image to set as main)
              </label>

              <div className="mb-4">
  <label
    htmlFor="image-upload"
    onDragEnter={handleUploadDragEnter}
    onDragOver={handleUploadDragOver}
    onDragLeave={handleUploadDragLeave}
    onDrop={handleUploadDrop}
    className={`flex items-center justify-center w-full px-4 py-8 border-2 border-dashed rounded-lg cursor-pointer transition-all ${
      isDraggingOver
        ? 'border-blue-500 bg-blue-50 scale-105'
        : 'border-gray-300 bg-white hover:border-blue-400'
    }`}
  >
    <div className="text-center">
      <svg
        className={`w-12 h-12 mx-auto mb-3 transition-colors ${
          isDraggingOver ? 'text-blue-500' : 'text-gray-400'
        }`}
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
      <p className={`text-sm font-medium mb-1 ${
        isDraggingOver ? 'text-blue-600' : 'text-gray-900'
      }`}>
        {isDraggingOver ? 'Drop images here' : 'Drag & drop images here'}
      </p>
      <p className="text-xs text-gray-500">
        or click to browse (multiple images allowed)
      </p>
    </div>
    <input
      type="file"
      id="image-upload"
      accept="image/*"
      multiple
      onChange={handleImageSelect}
      className="hidden"
    />
  </label>
</div>


              {images.length > 0 && (
  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
    {images.map((image, index) => (
      <div
        key={image.id}
        draggable
        onDragStart={() => handleDragStart(index)}
        onDragOver={(e) => handleDragOver(e, index)}
        onDragEnd={handleDragEnd}
        className={`relative group cursor-move border-4 rounded-lg overflow-hidden transition-all ${
          image.isMain ? 'border-blue-500' : 'border-gray-200'
        } ${draggedIndex === index ? 'opacity-50 scale-95' : 'opacity-100 scale-100'}`}
        onClick={() => setMainImage(index)}
      >
        <div className="relative aspect-square">
          <Image
            src={image.preview}
            alt={`Preview ${index + 1}`}
            fill
            className="object-cover"
          />
        </div>
        
        {/* Drag indicator */}
        <div className="absolute top-2 left-2 bg-gray-800 bg-opacity-75 text-white text-xs font-bold px-2 py-1 rounded flex items-center gap-1">
          <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
            <path d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z" />
          </svg>
          {index + 1}
        </div>
        
        {/* Main Badge */}
        {image.isMain && (
          <div className="absolute top-2 right-12 bg-blue-500 text-white text-xs font-bold px-2 py-1 rounded">
            MAIN
          </div>
        )}
        
        {/* Remove Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            removeImage(image.id);
          }}
          className="absolute top-2 right-2 bg-red-500 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    ))}
  </div>
)}

            {images.length > 0 && (
  <p className="text-sm text-gray-500 mt-2">
    {images.length} image(s) selected. Drag to reorder, click to set as main.
  </p>
)}

            </div>

            <div className="flex gap-4">
              <button
                type="submit"
                disabled={loading}
                className="flex-1 bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 disabled:bg-gray-400 transition font-semibold"
              >
                {loading ? 'Creating Product...' : 'Create Product'}
              </button>
              
              <button
                type="button"
                onClick={() => router.push('/admin/products')}
                disabled={loading}
                className="px-6 py-3 border-2 border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 disabled:opacity-50 transition font-semibold"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      </div>
    </AdminLayout>
  );
}
