'use client';

import Link from 'next/link';

export default function AboutPage() {
  return (
    <main className="min-h-screen bg-white">
      {/* Hero Section */}
      <section className="bg-black text-white py-32">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-4xl">
            <h1 className="text-7xl md:text-8xl font-bold mb-8 leading-tight">
              About BAARN
            </h1>
            <p className="text-2xl md:text-3xl text-gray-300 leading-relaxed">
              Your trusted partner in online shopping, delivering quality and excellence since day one.
            </p>
          </div>
        </div>
      </section>

      {/* Our Story Section  */}
      <section className="py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-20 items-center">
            <div>
              <h2 className="text-5xl md:text-6xl font-bold text-black mb-8">
                Our Story
              </h2>
              <div className="space-y-6 text-xl text-gray-700 leading-relaxed">
                <p>
                  BAARN was founded with a simple mission: to provide customers with access to premium quality products at competitive prices.
                </p>
                <p>
                  What started as a small venture has grown into a thriving e-commerce platform, serving thousands of satisfied customers worldwide.
                </p>
                <p>
                  Today, we continue to expand our product range and improve our services, always keeping our customers at the heart of everything we do.
                </p>
              </div>
            </div>

            {/* Image Placeholder */}
            <div className="relative">
              <div className="aspect-square bg-gray-100 rounded-none overflow-hidden">
                <div className="absolute inset-0 flex items-center justify-center border-4 border-black">
                  <div className="text-center">
                    <div className="text-9xl font-bold text-black">B</div>
                    <p className="text-2xl font-bold text-black mt-4">BAARN</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Our Values Section  */}
      <section className="py-24 bg-black text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-5xl md:text-6xl font-bold mb-20">
            Our Core Values
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-16">
          
            <div className="border-l-4 border-white pl-8">
              <h3 className="text-4xl font-bold mb-4">Quality First</h3>
              <p className="text-xl text-gray-300 leading-relaxed">
                We never compromise on quality. Every product in our catalog is carefully selected and vetted to meet our high standards.
              </p>
            </div>

            <div className="border-l-4 border-white pl-8">
              <h3 className="text-4xl font-bold mb-4">Customer Focused</h3>
              <p className="text-xl text-gray-300 leading-relaxed">
                Our customers are at the center of everything we do. We listen, adapt, and continuously improve to serve you better.
              </p>
            </div>

           
            <div className="border-l-4 border-white pl-8">
              <h3 className="text-4xl font-bold mb-4">Innovation</h3>
              <p className="text-xl text-gray-300 leading-relaxed">
                We embrace technology and innovation to provide you with the best shopping experience possible.
              </p>
            </div>

            
            <div className="border-l-4 border-white pl-8">
              <h3 className="text-4xl font-bold mb-4">Sustainability</h3>
              <p className="text-xl text-gray-300 leading-relaxed">
                We are committed to sustainable practices and reducing our environmental impact in every aspect of our business.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Mission & Vision - Side by Side  */}
      <section className="py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-16">
            <div>
              <h3 className="text-5xl font-bold text-black mb-8">Mission</h3>
              <p className="text-xl text-gray-700 leading-relaxed">
                To revolutionize online shopping by providing an unparalleled customer experience through quality products, exceptional service, and innovative technology.
              </p>
            </div>

            <div>
              <h3 className="text-5xl font-bold text-black mb-8">Vision</h3>
              <p className="text-xl text-gray-700 leading-relaxed">
                To become the most trusted and customer-centric e-commerce platform in the world , setting new standards for quality, sustainability, and innovation.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Our Commitment Section -  Grid */}
      <section className="py-24 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-5xl md:text-6xl font-bold text-black mb-20">
            Our Commitment
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
            {/* Commitment 1 */}
            <div className="bg-white p-10 border-l-8 border-black">
              <h3 className="text-3xl font-bold text-black mb-4">
                Fast & Reliable Shipping
              </h3>
              <p className="text-lg text-gray-700 leading-relaxed">
                We partner with trusted shipping providers to ensure your orders arrive quickly and safely. Most orders are processed within 24 hours.
              </p>
            </div>

            {/* Commitment 2 */}
            <div className="bg-white p-10 border-l-8 border-black">
              <h3 className="text-3xl font-bold text-black mb-4">
                Secure Shopping
              </h3>
              <p className="text-lg text-gray-700 leading-relaxed">
                Your security is our priority. We use industry-standard encryption and secure payment processing to protect your information.
              </p>
            </div>

            {/* Commitment 3 */}
            <div className="bg-white p-10 border-l-8 border-black">
              <h3 className="text-3xl font-bold text-black mb-4">
                Easy Returns
              </h3>
              <p className="text-lg text-gray-700 leading-relaxed mb-6">
                Not satisfied? We offer hassle-free refunds within 30 days. Your satisfaction is our guarantee.
              </p>
              <Link
                href="/profile"
                className="inline-block bg-black text-white px-8 py-3 font-semibold hover:bg-gray-800 transition"
              >
                Request a Refund
              </Link>
            </div>

            {/* Commitment 4 */}
            <div className="bg-white p-10 border-l-8 border-black">
              <h3 className="text-3xl font-bold text-black mb-4">
                24/7 Support
              </h3>
              <p className="text-lg text-gray-700 leading-relaxed">
                Our customer support team is always here to help. Whether you have a question or need assistance, we are just a message away.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Call to Action */}
      <section className="py-32 bg-black text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-4xl">
            <h2 className="text-6xl md:text-7xl font-bold mb-8 leading-tight">
              Join the BAARN Family
            </h2>
            <p className="text-2xl text-gray-300 mb-12 leading-relaxed">
              Experience the difference that quality, service, and dedication can make.
            </p>
            <div className="flex flex-col sm:flex-row gap-6">
              <Link
                href="/shop"
                className="inline-block bg-white text-black px-12 py-5 text-xl font-bold hover:bg-gray-200 transition text-center"
              >
                Start Shopping
              </Link>
              <Link
                href="/contact"
                className="inline-block border-4 border-white text-white px-12 py-5 text-xl font-bold hover:bg-white hover:text-black transition text-center"
              >
                Contact Us
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

